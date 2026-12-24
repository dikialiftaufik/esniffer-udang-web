import { serializeSession } from "../../server/dataset.ts";
import { applySessionCorrection } from "./correction.ts";
import { lockBatchRow } from "../../server/groups.ts";
import { conflict, notFound, validationError } from "../../../../server/http/errors.ts";
import { jsonResponse } from "../../../../server/http/response.ts";
import { parseFiniteNumber, parseIsoDate } from "../../../../server/http/validation.ts";
import { prisma } from "../../../../server/db/client.ts";
import type { ServiceEnv } from "../../../../server/http/handler.ts";
import { backfillSessionReadings } from "../../server/backfill.ts";
import { inBaseline, sessionReadingsWhere } from "../../server/session-readings.ts";
import { recordRevision } from "../../server/revisions.ts";
import { qualityStage } from "../../group/server/quality.ts";
import { deliveryQuality } from "../../../../shared/telemetry/delivery-quality.ts";
import {
  assertEndNotInFuture,
  assertSessionWindow,
  FUTURE_END_TOLERANCE_MS,
  plannedEnd,
} from "../../server/session-window.ts";
import { assertTestingOpen } from "../../server/ended.ts";
import { resolveAttribution } from "../../../../server/auth/attribution.ts";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function updateSession({ request, context }: ServiceEnv<{ sessionId: string }>): Promise<Response> {
  const { sessionId } = await context.params;
  const body = await request.json().catch(() => ({}));
  const { session, revisionId } = await applySessionCorrection(sessionId, body ?? {}, resolveAttribution(request));
  return jsonResponse({ ...serializeSession(session), revisionId });
}

export async function deleteSession({ request, context }: ServiceEnv<{ sessionId: string }>): Promise<Response> {
  const { sessionId } = await context.params;

  const session = await prisma.measurementSession.findUnique({
    where: { sessionId },
  });
  if (!session) {
    throw notFound(`Session "${sessionId}" not found`);
  }

  const attribution = resolveAttribution(request);
  await prisma.$transaction(async (tx) => {
    await lockBatchRow(tx, session.batchId);
    // Dibaca di bawah kunci baris agar catatannya sama dengan yang dihapus.
    const current = await tx.measurementSession.findUnique({
      where: { sessionId },
      include: {
        shrimpMeasurements: { orderBy: { shrimpNo: "asc" } },
        photos: { orderBy: { sortOrder: "asc" }, select: { url: true, caption: true } },
      },
    });
    if (!current) throw notFound(`Session "${sessionId}" not found`);

    // Reading dan foto adalah dataset: hanya dilepas, tidak dihapus.
    // Foto tetap milik kelompok; FK-nya mengosongkan sessionId (SetNull).
    const released = await tx.sensorReading.updateMany({
      where: { sessionId: current.id },
      data: {
        sessionId: null,
        batchId: null,
        timepointCode: null,
        isBaseline: null,
      },
    });

    await recordRevision(tx, {
      batchId: current.batchId,
      entity: "session",
      entityId: current.sessionId,
      before: {
        ...serializeSession(current),
        shrimpTemps: current.shrimpMeasurements.map((r) => r.tempC.toNumber()),
        photos: current.photos,
        unlinkedReadings: released.count,
      },
      after: { deleted: true },
      reason: null,
      attribution,
    });

    await tx.measurementSession.delete({ where: { sessionId } });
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
  });
  if (!session) {
    throw notFound(`Session "${sessionId}" not found`);
  }
  if (session.status !== "OPEN") {
    throw conflict(
      `Session "${sessionId}" sudah ${session.status.toLowerCase()} dan tidak bisa diubah`,
    );
  }

  // Body bukan JSON diperlakukan seperti belum dikonfirmasi (422, bukan 500).
  const body = await request.json().catch(() => null);
  // `auto`: hitung mundur habis, belum ada yang mengonfirmasi pembersihan.
  const auto = body?.auto === true;
  if (!auto && body?.cleaningDone !== true) {
    throw validationError(
      "Bersihkan ruang deteksi dengan alkohol 70% dulu (cleaningDone harus true)",
    );
  }
  const requestedEnd =
    auto || body?.endedAtUtc === undefined
      ? undefined
      : parseIsoDate(body.endedAtUtc, "endedAtUtc", true)!;
  // Diperiksa sebelum dipotong ke akhir rencana, agar tidak diterima diam-diam.
  if (requestedEnd) assertEndNotInFuture(requestedEnd);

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
    await lockBatchRow(tx, session.batchId);
    // Dibaca ulang di bawah kunci baris: perangkat lain bisa menyelesaikan bersamaan.
    const current = await tx.measurementSession.findUnique({
      where: { sessionId },
    });
    if (!current) throw notFound(`Session "${sessionId}" not found`);
    if (current.status !== "OPEN") {
      throw conflict(
        `Session "${sessionId}" sudah ${current.status.toLowerCase()} dan tidak bisa diubah`,
      );
    }
    const planned = plannedEnd(current.startedAtUtc, current.durationSeconds);
    if (auto && Date.now() + FUTURE_END_TOLERANCE_MS < planned.getTime()) {
      throw validationError(
        "Durasi tahap belum habis; belum bisa diselesaikan otomatis",
      );
    }
    // Waktu selesai yang sudah tercatat tidak pernah diubah; yang baru paling
    // lambat mulai + durasi, kapan pun halamannya dibuka.
    const requested = auto ? planned : (requestedEnd ?? new Date());
    const endedAtUtc =
      current.endedAtUtc ?? (requested < planned ? requested : planned);
    if (endedAtUtc.getTime() <= current.startedAtUtc.getTime()) {
      throw validationError("Waktu selesai harus setelah waktu mulai tahap");
    }
    if (current.chamberId)
      await assertSessionWindow(tx, {
        chamberId: current.chamberId,
        startedAtUtc: current.startedAtUtc,
        endedAtUtc,
        excludeId: current.id,
      });
    const first = !current.endedAtUtc;
    return tx.measurementSession.update({
      where: { sessionId },
      data: {
        endedAtUtc,
        // Konfirmasi manual tidak boleh dibatalkan oleh panggilan otomatis.
        ...(auto ? (first ? { cleaningDone: false } : {}) : { cleaningDone: true }),
        // Siapa yang menyelesaikan tahap — akun dipakai bergantian per shift.
        ...(first || !(current.completedByOperator || current.completedByDevice)
          ? {
              completedByOperator: attribution.operator,
              completedByDevice: attribution.deviceLabel,
            }
          : {}),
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
    where: sessionReadingsWhere(session),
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
      sessionId: true,
      chamberId: true,
      deviceId: true,
      bootId: true,
      sequence: true,
      sampleUptimeMs: true,
      measurementTimeQuality: true,
    },
  });

  // Kualitas hanya menghitung reading tertaut (subset dari data grafik).
  const stage = qualityStage(session, readings);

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
      isBaseline: inBaseline(r.isBaseline, r.measuredAt ?? r.receivedAt, session.startedAtUtc),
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
    return valid.length > 0 ? valid.reduce((a, b) => Math.max(a, b)) : null;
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

  // Ringkasan fase sampel per sensor, untuk halaman Hasil.
  const summarize = (pick: (values: number[]) => number) => {
    const of = (key: "mq137" | "mq136" | "mq4" | "temperature" | "humidity") => {
      const values = samplePoints
        .map((p) => p[key])
        .filter((v): v is number => v !== null && Number.isFinite(v));
      return values.length > 0 ? Number(pick(values).toFixed(2)) : null;
    };
    return {
      mq137: of("mq137"),
      mq136: of("mq136"),
      mq4: of("mq4"),
      temperature: of("temperature"),
      humidity: of("humidity"),
    };
  };

  const metrics = {
    min: summarize((v) => v.reduce((a, b) => Math.min(a, b))),
    max: summarize((v) => v.reduce((a, b) => Math.max(a, b))),
    avg: summarize((v) => v.reduce((a, b) => a + b, 0) / v.length),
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
    quality: stage ? deliveryQuality([stage]) : null,
    readings: chartData,
  });
}

export async function reopenSession({ context }: ServiceEnv<{ sessionId: string }>): Promise<Response> {
  const { sessionId } = await context.params;

  const session = await prisma.measurementSession.findUnique({
    where: { sessionId },
  });
  if (!session) {
    throw notFound(`Session "${sessionId}" not found`);
  }
  if (session.status !== "INCOMPLETE") {
    throw conflict(
      `Hanya sesi INCOMPLETE yang bisa dibuka ulang (status saat ini: ${session.status.toLowerCase()})`,
    );
  }

  const reopened = await prisma.$transaction(async (tx) => {
    await lockBatchRow(tx, session.batchId);
    assertTestingOpen(
      await tx.sampleGroup.findUniqueOrThrow({ where: { groupId: session.groupId } }),
    );
    if (session.chamberId)
      await assertSessionWindow(tx, {
        chamberId: session.chamberId,
        startedAtUtc: session.startedAtUtc,
        endedAtUtc: plannedEnd(session.startedAtUtc, session.durationSeconds),
        excludeId: session.id,
      });
    return tx.measurementSession.update({
      where: { sessionId },
      data: { status: "OPEN", endedAtUtc: null, cleaningDone: false },
    });
  });
  return jsonResponse(serializeSession(reopened));
}
