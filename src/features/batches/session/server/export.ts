import { CSV_UTF8_BOM, SESSION_READINGS_CSV_HEADERS, buildCsvRow, latencyMs, toWibIso, toWibParts } from "../../../../server/export/csv.ts";
import { notFound } from "../../../../server/http/errors.ts";
import { prisma } from "../../../../server/db/client.ts";
import type { ServiceEnv } from "../../../../server/http/handler.ts";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function exportSession({ context, requestId }: ServiceEnv<{ sessionId: string }>): Promise<Response> {
  const { sessionId } = await context.params;

  const session = await prisma.measurementSession.findFirst({
    where: UUID_REGEX.test(sessionId) ? { id: sessionId } : { sessionId },
    include: {
      batch: true,
      chamber: { select: { id: true, code: true, name: true } },
      device: { select: { id: true, mqttDeviceId: true, name: true } },
    },
  });

  if (!session) {
    throw notFound(`Session "${sessionId}" not found`);
  }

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
      messageId: true,
      sampleUptimeMs: true,
      isBaseline: true,
      temperatureC: true,
      humidityPercent: true,
      mq137Raw: true,
      mq136Raw: true,
      mq4Raw: true,
    },
  });

  const startTimeMs = session.startedAtUtc.getTime();
  const rows: unknown[][] = [];

  for (const r of readings) {
    const measuredAt = r.measuredAt ?? r.receivedAt;
    const secondsFromStart = Math.max(
      0,
      Math.round((measuredAt.getTime() - startTimeMs) / 1000),
    );
    const wib = toWibParts(measuredAt);
    const wibStr = `${wib.date} ${wib.time}`;

    const row: Record<(typeof SESSION_READINGS_CSV_HEADERS)[number], unknown> = {
      waktu_wib: wibStr,
      detik_ke: secondsFromStart,
      mq137_raw: r.mq137Raw !== null ? Number(r.mq137Raw) : "",
      mq136_raw: r.mq136Raw !== null ? Number(r.mq136Raw) : "",
      mq4_raw: r.mq4Raw !== null ? Number(r.mq4Raw) : "",
      temp_chamber_c: r.temperatureC !== null ? Number(r.temperatureC) : "",
      rh_chamber_pct:
        r.humidityPercent !== null ? Number(r.humidityPercent) : "",
      received_at_wib: toWibIso(r.receivedAt),
      // Waktu ukur asli, bukan `measuredAt` di atas yang jatuh ke receivedAt.
      latency_ms: latencyMs(r.measuredAt, r.receivedAt),
      sample_uptime_ms: r.sampleUptimeMs,
      message_id: r.messageId,
      is_baseline: r.isBaseline ? "true" : "false",
      shrimp_temp_c:
        session.shrimpTempC !== null ? Number(session.shrimpTempC) : "",
      shrimp_weight_g:
        session.shrimpWeightG !== null ? Number(session.shrimpWeightG) : "",
      timepoint_code: session.timepointCode,
      elapsed_hours: session.elapsedHours,
      batch_id: session.batchId,
      session_id: session.sessionId,
      timestamp_wib: toWibIso(measuredAt),
    };
    rows.push(SESSION_READINGS_CSV_HEADERS.map((name) => row[name]));
  }

  const csvContent =
    CSV_UTF8_BOM +
    buildCsvRow([...SESSION_READINGS_CSV_HEADERS]) +
    rows.map((r) => buildCsvRow(r)).join("");

  return new Response(csvContent, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="hasil-${session.sessionId}.csv"`,
      "Cache-Control": "no-store, private",
      "x-request-id": requestId,
    },
  });
}
