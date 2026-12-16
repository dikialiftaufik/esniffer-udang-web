import { Prisma } from "@prisma/client";
import { CSV_UTF8_BOM, READING_CSV_HEADERS, buildCsvRow, getMaxExportRows, latencyMs, toWibIso, toWibParts } from "../../../../server/export/csv.ts";
import { notFound, payloadTooLarge, validationError } from "../../../../server/http/errors.ts";
import { parseIsoDate, parseSnapshotWatermark, validateTimeRangeCalendar } from "../../../../server/http/validation.ts";
import { getCurrentWatermark, prisma } from "../../../../server/db/client.ts";
import { logger } from "../../../../server/logging/logger.ts";
import type { ServiceEnv } from "../../../../server/http/handler.ts";
import { historyWhere } from "./history-rows.ts";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const BATCH_SIZE = 5000;

export async function exportChamberHistory({ request, context, requestId }: ServiceEnv<{ chamberId: string }>): Promise<Response> {
  const { chamberId } = await context.params;

  const chamber = await prisma.chamber.findFirst({
    where: UUID_REGEX.test(chamberId)
      ? { id: chamberId }
      : { code: chamberId },
  });

  if (!chamber) {
    throw notFound(`Chamber "${chamberId}" not found`);
  }

  const url = new URL(request.url);
  const rawFrom = url.searchParams.get("from");
  const rawTo = url.searchParams.get("to");
  if (!rawFrom || !rawTo) {
    throw validationError(
      'Parameters "from" and "to" are required for export',
    );
  }

  const fromDate = parseIsoDate(rawFrom, "from", true)!;
  const toDate = parseIsoDate(rawTo, "to", true)!;
  validateTimeRangeCalendar(fromDate, toDate, 1);

  // Unduhan dari web memakai WIB; klien API lama tetap mendapat UTC secara default.
  const timeZone = url.searchParams.get("timeZone") ?? "UTC";
  if (timeZone !== "UTC" && timeZone !== "Asia/Jakarta") {
    throw validationError("timeZone harus UTC atau Asia/Jakarta");
  }
  const timestamp = (date: Date): string =>
    timeZone === "Asia/Jakarta" ? toWibIso(date) : date.toISOString();

  const filterDeviceId = url.searchParams.get("deviceId");

  // Freeze snapshot watermark from singleton table.
  // This is the ONLY authoritative source — no MAX(history_sequence) fallback.
  // Late-committed readings that got a sequence above the watermark will be
  // excluded, which is the correct and safe behaviour.
  const snapshotWatermark = parseSnapshotWatermark(
    url.searchParams.get("snapshotWatermark"),
    await getCurrentWatermark(),
  );

  const baseWhere = historyWhere(
    chamber.id,
    fromDate,
    toDate,
    filterDeviceId || undefined,
    { lte: snapshotWatermark },
  );

  // Safeguard: Check total rows before streaming using the frozen snapshot
  const maxExportRows = getMaxExportRows();
  const totalCount = await prisma.sensorReading.count({ where: baseWhere });
  if (totalCount > maxExportRows) {
    throw payloadTooLarge(
      `Rentang waktu ekspor menghasilkan ${totalCount.toLocaleString("id-ID")} baris, melebihi batas maksimum ${maxExportRows.toLocaleString("id-ID")} baris (PAYLOAD_TOO_LARGE). Silakan persempit rentang waktu ekspor.`,
    );
  }

  // Pre-cache devices for instant lookup, eliminating secondary DB queries per chunk
  const devices = await prisma.device.findMany({
    select: { id: true, mqttDeviceId: true },
  });
  const deviceMap = new Map<string, string>(
    devices.map((d) => [d.id, d.mqttDeviceId]),
  );

  // Set up safe streaming with pull-based backpressure and keyset traversal
  const encoder = new TextEncoder();
  const abortSignal = request.signal;

  let lastTuple: {
    measuredAt: Date;
    receivedAt: Date;
    historySequence: bigint;
  } | null = null;
  let exportedCount = 0;
  let headerSent = false;
  let done = false;
  let loggedFailure = false;

  const stream = new ReadableStream({
    async pull(controller) {
      if (done || abortSignal.aborted) {
        try {
          controller.close();
        } catch {}
        return;
      }

      try {
        if (!headerSent) {
          controller.enqueue(
            encoder.encode(CSV_UTF8_BOM + buildCsvRow([...READING_CSV_HEADERS])),
          );
          headerSent = true;
        }

        if (totalCount === 0) {
          done = true;
          controller.close();
          return;
        }

        // Build keyset query condition: (measuredAt ASC, receivedAt ASC, historySequence ASC)
        const queryWhere: Prisma.SensorReadingWhereInput = { ...baseWhere };
        if (lastTuple) {
          queryWhere.AND = [
            {
              OR: [
                { measuredAt: { gt: lastTuple.measuredAt } },
                {
                  measuredAt: lastTuple.measuredAt,
                  receivedAt: { gt: lastTuple.receivedAt },
                },
                {
                  measuredAt: lastTuple.measuredAt,
                  receivedAt: lastTuple.receivedAt,
                  historySequence: { gt: lastTuple.historySequence },
                },
              ],
            },
          ];
        }

        const chunk = await prisma.sensorReading.findMany({
          where: queryWhere,
          take: BATCH_SIZE,
          orderBy: [
            { measuredAt: "asc" },
            { receivedAt: "asc" },
            { historySequence: "asc" },
          ],
          select: {
            deviceId: true,
            messageId: true,
            measuredAt: true,
            receivedAt: true,
            measurementTimeQuality: true,
            temperatureC: true,
            temperatureQuality: true,
            humidityPercent: true,
            humidityQuality: true,
            mq137Raw: true,
            mq137Quality: true,
            mq136Raw: true,
            mq136Quality: true,
            mq4Raw: true,
            mq4Quality: true,
            ingestionSource: true,
            historySequence: true,
            sampleUptimeMs: true,
          },
        });

        if (chunk.length === 0) {
          done = true;
          controller.close();
          return;
        }

        let buffer = "";
        for (const r of chunk) {
          const row: Record<(typeof READING_CSV_HEADERS)[number], unknown> = {
            measured_at_wib: r.measuredAt ? toWibIso(r.measuredAt) : "",
            received_at_wib: toWibIso(r.receivedAt),
            latency_ms: latencyMs(r.measuredAt, r.receivedAt),
            sample_uptime_ms: r.sampleUptimeMs,
            mq137_raw_value: r.mq137Raw !== null ? Number(r.mq137Raw) : "",
            mq136_raw_value: r.mq136Raw !== null ? Number(r.mq136Raw) : "",
            mq4_raw_value: r.mq4Raw !== null ? Number(r.mq4Raw) : "",
            temperature_c_value:
              r.temperatureC !== null ? Number(r.temperatureC) : "",
            humidity_percent_value:
              r.humidityPercent !== null ? Number(r.humidityPercent) : "",
            message_id: r.messageId,
            mq137_raw_quality: r.mq137Quality,
            mq136_raw_quality: r.mq136Quality,
            mq4_raw_quality: r.mq4Quality,
            temperature_c_quality: r.temperatureQuality,
            humidity_percent_quality: r.humidityQuality,
            measurement_time_quality: r.measurementTimeQuality,
            chamber_code: chamber.code,
            device_id: deviceMap.get(r.deviceId) || "",
            ingestion_source: r.ingestionSource,
            mq137_raw_unit: "raw",
            mq136_raw_unit: "raw",
            mq4_raw_unit: "raw",
            temperature_c_unit: "°C",
            humidity_percent_unit: "%RH",
            measured_at: r.measuredAt ? timestamp(r.measuredAt) : "",
            received_at: timestamp(r.receivedAt),
          };
          buffer += buildCsvRow(READING_CSV_HEADERS.map((name) => row[name]));
        }

        const last = chunk[chunk.length - 1];
        lastTuple = {
          measuredAt: last.measuredAt!,
          receivedAt: last.receivedAt,
          historySequence: last.historySequence ?? 0n,
        };

        exportedCount += chunk.length;
        controller.enqueue(encoder.encode(buffer));

        if (chunk.length < BATCH_SIZE || exportedCount >= totalCount) {
          done = true;
          controller.close();
        }
      } catch (streamErr) {
        done = true;
        if (!loggedFailure) {
          loggedFailure = true;
          logger.error({
            service: "web",
            operation: "csv_export_stream",
            outcome: "error",
            correlation_id: requestId,
            message:
              streamErr instanceof Error
                ? streamErr.message
                : String(streamErr),
          });
        }
        controller.error(streamErr);
      }
    },

    cancel(reason) {
      done = true;
      if (!loggedFailure) {
        loggedFailure = true;
        logger.warn({
          service: "web",
          operation: "csv_export_stream",
          outcome: "canceled",
          correlation_id: requestId,
          message: reason instanceof Error ? reason.message : String(reason),
        });
      }
    },
  });

  const safeFilename = `chamber-${chamber.code}-${toWibParts(fromDate).date}-${toWibParts(toDate).date}.csv`;

  return new Response(stream, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "X-Time-Zone": timeZone,
      "Content-Disposition": `attachment; filename="${safeFilename}"`,
      "Cache-Control": "no-store, private",
      "x-request-id": requestId,
      "x-total-count": totalCount.toString(),
    },
  });
}
