import { serializeSession } from "../../server/dataset.ts";
import { lockEditableBatch } from "../../server/groups.ts";
import { conflict, notFound, validationError } from "../../../../server/http/errors.ts";
import { jsonResponse } from "../../../../server/http/response.ts";
import { parseDecimalNumber, parsePositiveNumber, parseFiniteNumber, parseIsoDate } from "../../../../server/http/validation.ts";
import { prisma } from "../../../../server/db/client.ts";
import type { ServiceEnv } from "../../../../server/http/handler.ts";
import { backfillSessionReadings } from "../../server/backfill.ts";
import { assertSessionWindow } from "../../server/session-window.ts";
import { assertTestingOpen } from "../../server/ended.ts";
import { resolveAttribution } from "../../../../server/auth/attribution.ts";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function updateSession({ request, context }: ServiceEnv<{ sessionId: string }>): Promise<Response> {
  const { sessionId } = await context.params;

  const session = await prisma.measurementSession.findUnique({
    where: { sessionId },
    include: { batch: { select: { lockedAt: true, batchId: true } } },
  });
  if (!session) {
    throw notFound(`Session "${sessionId}" not found`);
  }
  if (session.batch.lockedAt) {
    throw conflict(
      `Batch "${session.batch.batchId}" sudah terkunci dan tidak bisa diubah`,
    );
  }
  if (session.status === "LOCKED") {
    throw conflict(`Sesi "${sessionId}" sudah terkunci`);
  }

  const body = await request.json().catch(() => ({}));
  const data: {
    shrimpTempC?: number | null;
    shrimpWeightG?: number | null;
  } = {};

  if (body?.shrimpTempC !== undefined) {
    data.shrimpTempC =
      body.shrimpTempC === null
        ? null
        : parseDecimalNumber(body.shrimpTempC, "shrimpTempC");
  }
  if (body?.shrimpWeightG !== undefined) {
    data.shrimpWeightG =
      body.shrimpWeightG === null
        ? null
        : parsePositiveNumber(body.shrimpWeightG, "shrimpWeightG", 2000);
  }

  if (Object.keys(data).length === 0) {
    throw validationError(
      "Body harus memuat minimal satu field: shrimpTempC atau shrimpWeightG",
    );
  }

  const updated = await prisma.$transaction(async (tx) => {
    await lockEditableBatch(tx, session.batchId);
    return tx.measurementSession.update({ where: { sessionId }, data });
  });
  return jsonResponse(serializeSession(updated));
}

export async function deleteSession({ context }: ServiceEnv<{ sessionId: string }>): Promise<Response> {
  const { sessionId } = await context.params;

  const session = await prisma.measurementSession.findUnique({
    where: { sessionId },
    include: { batch: { select: { lockedAt: true, batchId: true } } },
  });
  if (!session) {
    throw notFound(`Session "${sessionId}" not found`);
  }
  if (session.batch.lockedAt) {
    throw conflict(
      `Batch "${session.batch.batchId}" sudah terkunci dan tidak bisa diubah`,
    );
  }
  if (session.status === "LOCKED") {
    throw conflict(`Sesi "${sessionId}" sudah terkunci`);
  }

  await prisma.$transaction(async (tx) => {
    await lockEditableBatch(tx, session.batchId);
    // 1. Lepas relasi sensor reading agar tidak tertahan oleh onDelete: Restrict
    await tx.sensorReading.updateMany({
      where: { sessionId: session.id },
      data: {
        sessionId: null,
        batchId: null,
        timepointCode: null,
        isBaseline: null,
      },
    });

    // 2. Hapus foto yang diunggah khusus untuk sesi ini
    await tx.batchPhoto.deleteMany({
      where: { sessionId: session.sessionId },
    });

    // 3. Hapus sesi pengukuran
    await tx.measurementSession.delete({
      where: { sessionId },
    });
  });

  return jsonResponse({
    deleted: true,
    sessionId: session.sessionId,
    timepointCode: session.timepointCode,
  });
}

export async function completeSession({ request, context }: ServiceEnv<{ sessionId: string }>): Promise<Response> {
  const { sessionId } = await context.params;
  const attribution = resolveAttribution(request);

  const session = await prisma.measurementSession.findUnique({
    where: { sessionId },
    include: { batch: true },
  });
  if (!session) {
    throw notFound(`Session "${sessionId}" not found`);
  }
  if (session.batch.lockedAt) {
    throw conflict(
      `Batch "${session.batchId}" sudah terkunci dan tidak bisa diubah`,
    );
  }
  if (session.status !== "OPEN") {
    throw conflict(
      `Session "${sessionId}" sudah ${session.status.toLowerCase()} dan tidak bisa diubah`,
    );
  }

  const body = await request.json();
  if (body?.cleaningDone !== true) {
    throw validationError(
      "Bersihkan chamber alkohol 70% dulu (cleaningDone harus true)",
    );
  }
  const endedAtUtc =
    body?.endedAtUtc === undefined
      ? new Date()
      : parseIsoDate(body.endedAtUtc, "endedAtUtc", true)!;
  if (endedAtUtc.getTime() <= session.startedAtUtc.getTime()) {
    throw validationError("Waktu selesai harus setelah waktu mulai sesi");
  }

  const baselines: Record<string, number | undefined> = {};
  for (const [field, key] of [
    ["baselineMq137", "baselineMq137"],
    ["baselineMq136", "baselineMq136"],
    ["baselineMq4", "baselineMq4"],
  ] as const) {
    if (body?.[key] !== undefined && body?.[key] !== null) {
      baselines[field] = parseFiniteNumber(body[key], key);
    }
  }

  const updated = await prisma.$transaction(async (tx) => {
    await lockEditableBatch(tx, session.batchId);
    if (session.chamberId)
      await assertSessionWindow(tx, {
        chamberId: session.chamberId,
        startedAtUtc: session.startedAtUtc,
        endedAtUtc,
        excludeId: session.id,
      });
    return tx.measurementSession.update({
      where: { sessionId },
      data: {
        endedAtUtc,
        cleaningDone: true,
        // Siapa yang menyelesaikan tahap — akun dipakai bergantian per shift.
        completedByOperator: attribution.operator,
        completedByDevice: attribution.deviceLabel,
        ...baselines,
      },
    });
  });

  // Fase 6: tautkan reading live ke sesi (GATE D level row). Idempoten.
  const backfill = await backfillSessionReadings(updated.id);
  const finalSession = await prisma.measurementSession.findUniqueOrThrow({
    where: { sessionId },
  });

  return jsonResponse(serializeSession(finalSession), {
    linkedReadings: backfill.linked,
    baselineReadings: backfill.baseline,
  });
}

export async function listSessionReadings({ context }: ServiceEnv<{ sessionId: string }>): Promise<Response> {
  const { sessionId } = await context.params;

  const session = await prisma.measurementSession.findFirst({
    where: UUID_REGEX.test(sessionId) ? { id: sessionId } : { sessionId },
    include: {
      chamber: { select: { id: true, code: true, name: true } },
      device: { select: { id: true, mqttDeviceId: true, name: true } },
      photos: {
        orderBy: { sortOrder: "asc" },
        select: { id: true, url: true, caption: true },
      },
    },
  });

  if (!session) {
    throw notFound(`Session "${sessionId}" not found`);
  }

  // Ambil semua data telemetri yang terhubung dengan sesi ini
  const readings = await prisma.sensorReading.findMany({
    where: {
      OR: [
        { sessionId: session.id },
        ...(session.endedAtUtc && session.chamberId
          ? [
              {
                chamberId: session.chamberId,
                ...(session.deviceId ? { deviceId: session.deviceId } : {}),
                measuredAt: {
                  gte: session.startedAtUtc,
                  lte: session.endedAtUtc,
                },
              },
            ]
          : []),
      ],
    },
    orderBy: [{ measuredAt: "asc" }, { historySequence: "asc" }],
    select: {
      id: true,
      measuredAt: true,
      receivedAt: true,
      isBaseline: true,
      temperatureC: true,
      humidityPercent: true,
      mq137Raw: true,
      mq136Raw: true,
      mq4Raw: true,
    },
  });

  const startTimeMs = session.startedAtUtc.getTime();

  // Transformasi data untuk grafik Recharts
  const chartData = readings.map((r) => {
    const measuredMs = r.measuredAt ? r.measuredAt.getTime() : startTimeMs;
    const secondsFromStart = Math.max(
      0,
      Math.round((measuredMs - startTimeMs) / 1000),
    );
    return {
      id: r.id,
      measuredAt: r.measuredAt
        ? r.measuredAt.toISOString()
        : r.receivedAt.toISOString(),
      seconds: secondsFromStart,
      isBaseline: r.isBaseline ?? false,
      mq137: r.mq137Raw ? Number(r.mq137Raw) : null,
      mq136: r.mq136Raw ? Number(r.mq136Raw) : null,
      mq4: r.mq4Raw ? Number(r.mq4Raw) : null,
      temperature: r.temperatureC ? Number(r.temperatureC) : null,
      humidity: r.humidityPercent ? Number(r.humidityPercent) : null,
    };
  });

  // Kalkulasi ringkasan metrik (Baseline, Peak, Delta)
  const baselinePoints = chartData.filter((d) => d.isBaseline);
  const samplePoints = chartData.filter((d) => !d.isBaseline);

  const calcAvg = (arr: Array<number | null>) => {
    const valid = arr.filter(
      (v): v is number => v !== null && Number.isFinite(v),
    );
    return valid.length > 0
      ? valid.reduce((a, b) => a + b, 0) / valid.length
      : null;
  };

  const calcMax = (arr: Array<number | null>) => {
    const valid = arr.filter(
      (v): v is number => v !== null && Number.isFinite(v),
    );
    return valid.length > 0 ? Math.max(...valid) : null;
  };

  const baselineMq137 =
    session.baselineMq137 !== null
      ? Number(session.baselineMq137)
      : calcAvg(baselinePoints.map((p) => p.mq137));
  const baselineMq136 =
    session.baselineMq136 !== null
      ? Number(session.baselineMq136)
      : calcAvg(baselinePoints.map((p) => p.mq136));
  const baselineMq4 =
    session.baselineMq4 !== null
      ? Number(session.baselineMq4)
      : calcAvg(baselinePoints.map((p) => p.mq4));

  const peakMq137 = calcMax(
    samplePoints.length > 0
      ? samplePoints.map((p) => p.mq137)
      : chartData.map((p) => p.mq137),
  );
  const peakMq136 = calcMax(
    samplePoints.length > 0
      ? samplePoints.map((p) => p.mq136)
      : chartData.map((p) => p.mq136),
  );
  const peakMq4 = calcMax(
    samplePoints.length > 0
      ? samplePoints.map((p) => p.mq4)
      : chartData.map((p) => p.mq4),
  );

  const metrics = {
    totalReadings: chartData.length,
    baselineCount: baselinePoints.length,
    sampleCount: samplePoints.length,
    baseline: {
      mq137: baselineMq137 !== null ? Number(baselineMq137.toFixed(2)) : null,
      mq136: baselineMq136 !== null ? Number(baselineMq136.toFixed(2)) : null,
      mq4: baselineMq4 !== null ? Number(baselineMq4.toFixed(2)) : null,
    },
    peak: {
      mq137: peakMq137 !== null ? Number(peakMq137.toFixed(2)) : null,
      mq136: peakMq136 !== null ? Number(peakMq136.toFixed(2)) : null,
      mq4: peakMq4 !== null ? Number(peakMq4.toFixed(2)) : null,
    },
    delta: {
      mq137:
        peakMq137 !== null && baselineMq137 !== null
          ? Number((peakMq137 - baselineMq137).toFixed(2))
          : null,
      mq136:
        peakMq136 !== null && baselineMq136 !== null
          ? Number((peakMq136 - baselineMq136).toFixed(2))
          : null,
      mq4:
        peakMq4 !== null && baselineMq4 !== null
          ? Number((peakMq4 - baselineMq4).toFixed(2))
          : null,
    },
    avgTemperature: calcAvg(chartData.map((p) => p.temperature)),
    avgHumidity: calcAvg(chartData.map((p) => p.humidity)),
  };

  return jsonResponse({
    session: {
      ...serializeSession(session),
      chamber: session.chamber,
      device: session.device,
      photos: session.photos,
    },
    metrics,
    readings: chartData,
  });
}

export async function reopenSession({ context }: ServiceEnv<{ sessionId: string }>): Promise<Response> {
  const { sessionId } = await context.params;

  const session = await prisma.measurementSession.findUnique({
    where: { sessionId },
    include: { batch: true },
  });
  if (!session) {
    throw notFound(`Session "${sessionId}" not found`);
  }
  if (session.batch.lockedAt) {
    throw conflict(
      `Batch "${session.batchId}" sudah terkunci dan tidak bisa diubah`,
    );
  }
  if (session.status !== "INCOMPLETE") {
    throw conflict(
      `Hanya sesi INCOMPLETE yang bisa dibuka ulang (status saat ini: ${session.status.toLowerCase()})`,
    );
  }

  const reopened = await prisma.$transaction(async (tx) => {
    await lockEditableBatch(tx, session.batchId);
    assertTestingOpen(
      await tx.sampleGroup.findUniqueOrThrow({ where: { groupId: session.groupId } }),
    );
    if (session.chamberId)
      await assertSessionWindow(tx, {
        chamberId: session.chamberId,
        startedAtUtc: session.startedAtUtc,
        endedAtUtc: new Date(
          session.startedAtUtc.getTime() +
            (session.durationSeconds ?? 900) * 1000,
        ),
        excludeId: session.id,
      });
    return tx.measurementSession.update({
      where: { sessionId },
      data: { status: "OPEN", endedAtUtc: null, cleaningDone: false },
    });
  });
  return jsonResponse(serializeSession(reopened));
}
