/**
 * Mode halaman bernomor riwayat (`?page=`): bisa disortir dan menyertakan
 * jumlah total. Filter, batas rentang, dan snapshot sama dengan ekspor CSV,
 * sehingga `total` sama dengan jumlah baris unduhan pada watermark yang sama.
 */

import { validationError } from "../../../../server/http/errors.ts";
import { jsonResponse } from "../../../../server/http/response.ts";
import { parseIsoDate, parseLimit, parseSnapshotWatermark, validateTimeRangeCalendar } from "../../../../server/http/validation.ts";
import { getCurrentWatermark } from "../../../../server/db/client.ts";
import { withQueryTimeout } from "../../../../server/db/query-timeout.ts";
import { HISTORY_INCLUDE, historyWhere, toHistoryItem } from "./history-rows.ts";

/** Daftar tetap: hanya nama di sini yang boleh menjadi kolom ORDER BY. */
const SORT_FIELDS = [
  "measuredAt",
  "mq137Raw",
  "mq136Raw",
  "mq4Raw",
  "temperatureC",
  "humidityPercent",
] as const;
const ORDERS = ["asc", "desc"] as const;

function parseChoice<T extends string>(
  value: string | null,
  name: string,
  allowed: readonly T[],
  fallback: T,
): T {
  if (value === null) return fallback;
  const match = allowed.find((item) => item === value);
  if (!match) {
    throw validationError(
      `Invalid ${name} "${value}". Allowed values: ${allowed.join(", ")}`,
    );
  }
  return match;
}

export async function getHistoryPage(
  chamberId: string,
  params: URLSearchParams,
): Promise<Response> {
  if (params.has("cursor")) {
    throw validationError('Parameters "page" and "cursor" cannot be combined');
  }
  // Maksimal 9 digit agar OFFSET tetap bilangan yang aman.
  const rawPage = params.get("page")!;
  if (!/^[1-9]\d{0,8}$/.test(rawPage)) {
    throw validationError(
      `Page parameter must be a positive integer, received: "${rawPage}"`,
    );
  }
  const page = Number(rawPage);
  const limit = parseLimit(params.get("limit"), 25, 500);
  const sort = parseChoice(params.get("sort"), "sort", SORT_FIELDS, "measuredAt");
  const order = parseChoice(params.get("order"), "order", ORDERS, "desc");

  const from = parseIsoDate(params.get("from"), "from", true)!;
  const to = parseIsoDate(params.get("to"), "to", true)!;
  validateTimeRangeCalendar(from, to, 1);

  const deviceId = params.get("deviceId") || undefined;

  // Rentang panjang bisa lambat: dibatalkan Postgres setelah 15 dtk (503).
  const { snapshotWatermark, readings, total, aboveWatermarkCount } =
    await withQueryTimeout(async (tx) => {
      const snapshotWatermark = parseSnapshotWatermark(
        params.get("snapshotWatermark"),
        await getCurrentWatermark(tx),
      );
      const where = historyWhere(chamberId, from, to, deviceId, {
        lte: snapshotWatermark,
      });
      const readings = await tx.sensorReading.findMany({
        where,
        // measuredAt tidak pernah null di sini; tanpa klausa NULLS, urutannya
        // tetap bisa memakai indeks waktu.
        orderBy: [
          sort === "measuredAt"
            ? { measuredAt: order }
            : { [sort]: { sort: order, nulls: "last" } },
          { historySequence: order },
        ],
        skip: (page - 1) * limit,
        take: limit,
        include: HISTORY_INCLUDE,
      });
      const total = await tx.sensorReading.count({ where });
      const aboveWatermarkCount = await tx.sensorReading.count({
        where: historyWhere(chamberId, from, to, deviceId, {
          gt: snapshotWatermark,
        }),
      });
      return { snapshotWatermark, readings, total, aboveWatermarkCount };
    });

  return jsonResponse(readings.map(toHistoryItem), {
    page,
    limit,
    total,
    snapshotWatermark: snapshotWatermark.toString(),
    aboveWatermarkCount,
  });
}
