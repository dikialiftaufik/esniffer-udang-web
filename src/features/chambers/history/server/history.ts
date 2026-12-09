import { notFound, validationError } from "../../../../server/http/errors.ts";
import { computeFilterHash, decodeCursor, encodeCursor, getCursorSigningSecret, type PaginationFilter } from "../../../../server/http/pagination.ts";
import { jsonResponse } from "../../../../server/http/response.ts";
import { parseIsoDate, parseLimit, parseSnapshotWatermark, validateTimeRangeCalendar } from "../../../../server/http/validation.ts";
import { getCurrentWatermark, prisma } from "../../../../server/db/client.ts";
import type { ServiceEnv } from "../../../../server/http/handler.ts";
import { getHistoryPage } from "./history-page.ts";
import { HISTORY_INCLUDE, historyWhere, toHistoryItem } from "./history-rows.ts";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function getChamberHistory({ request, context }: ServiceEnv<{ chamberId: string }>): Promise<Response> {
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
  // Mode halaman bernomor; tanpa `page` tetap paginasi kursor di bawah.
  if (url.searchParams.has("page")) {
    return getHistoryPage(chamber.id, url.searchParams);
  }
  const cursor = url.searchParams.get("cursor");
  const limit = parseLimit(url.searchParams.get("limit"), 100, 500);
  const filterDeviceId = url.searchParams.get("deviceId") || undefined;

  let fromDate: Date;
  let toDate: Date;
  let snapshotWatermark: bigint;
  let cursorTuple: {
    measuredAt: Date;
    receivedAt: Date;
    historySequence: bigint;
  } | null = null;
  const cursorSecret = getCursorSigningSecret();

  if (cursor) {
    // Continuation page: validate cursor token
    const rawFrom = url.searchParams.get("from");
    const rawTo = url.searchParams.get("to");
    if (!rawFrom || !rawTo) {
      throw validationError(
        'Parameters "from" and "to" must be identical across paginated cursor requests',
      );
    }
    fromDate = parseIsoDate(rawFrom, "from", true)!;
    toDate = parseIsoDate(rawTo, "to", true)!;

    const paginationFilter: PaginationFilter = {
      chamberId: chamber.id,
      deviceId: filterDeviceId,
      from: fromDate.toISOString(),
      to: toDate.toISOString(),
      order: "DESC",
    };

    try {
      const decoded = decodeCursor(cursor, paginationFilter, cursorSecret);
      snapshotWatermark = BigInt(decoded.wm);
      const requestedSnapshot = url.searchParams.get("snapshotWatermark");
      if (
        requestedSnapshot !== null &&
        requestedSnapshot !== snapshotWatermark.toString()
      ) {
        throw new Error(
          "snapshotWatermark harus sama dengan snapshot pada cursor",
        );
      }
      cursorTuple = {
        measuredAt: new Date(decoded.ma),
        receivedAt: new Date(decoded.ra),
        historySequence: BigInt(decoded.hs),
      };
    } catch (cursorErr) {
      throw validationError(
        cursorErr instanceof Error
          ? cursorErr.message
          : "Invalid or tampered cursor token",
      );
    }
  } else {
    // First page
    const rawFrom = url.searchParams.get("from");
    const rawTo = url.searchParams.get("to");
    if (!rawFrom || !rawTo) {
      throw validationError(
        'Parameters "from" and "to" are required for history queries',
      );
    }
    fromDate = parseIsoDate(rawFrom, "from", true)!;
    toDate = parseIsoDate(rawTo, "to", true)!;
    // Revisi putaran 2 butir 10: tabel riwayat mem-filter rentang sampai
    // satu tahun kalender (dulu 31 hari) — dihitung dinamis dari parameter
    // `to` dengan aritmetika kalender (tahun kabisat otomatis aman), bukan
    // konstanta kaku 365/366 hari; paginasi kursor yang sudah ada menahan
    // ukuran tiap halaman.
    validateTimeRangeCalendar(fromDate, toDate, 1);

    // Capture snapshot watermark from singleton table — strict, no MAX fallback.
    snapshotWatermark = parseSnapshotWatermark(
      url.searchParams.get("snapshotWatermark"),
      await getCurrentWatermark(),
    );
  }

  const where = historyWhere(chamber.id, fromDate, toDate, filterDeviceId, {
    lte: snapshotWatermark,
  });

  if (cursorTuple) {
    where.OR = [
      { measuredAt: { lt: cursorTuple.measuredAt } },
      {
        measuredAt: cursorTuple.measuredAt,
        receivedAt: { lt: cursorTuple.receivedAt },
      },
      {
        measuredAt: cursorTuple.measuredAt,
        receivedAt: cursorTuple.receivedAt,
        historySequence: { lt: cursorTuple.historySequence },
      },
    ];
  }

  const readings = await prisma.sensorReading.findMany({
    where,
    take: limit + 1,
    orderBy: [
      { measuredAt: "desc" },
      { receivedAt: "desc" },
      { historySequence: "desc" },
    ],
    include: HISTORY_INCLUDE,
  });

  const hasMore = readings.length > limit;
  const items = hasMore ? readings.slice(0, limit) : readings;

  // Baris eligible yang lebih baru dari snapshot (di atas watermark):
  // sudah tersimpan dan tampil di grafik, tapi ikut tabel/unduhan berikutnya.
  const aboveWatermarkCount = await prisma.sensorReading.count({
    where: historyWhere(chamber.id, fromDate, toDate, filterDeviceId, {
      gt: snapshotWatermark,
    }),
  });

  let nextCursor: string | null = null;
  if (hasMore && items.length > 0) {
    const last = items[items.length - 1];
    const filter: PaginationFilter = {
      chamberId: chamber.id,
      deviceId: filterDeviceId,
      from: fromDate.toISOString(),
      to: toDate.toISOString(),
      order: "DESC",
    };
    nextCursor = encodeCursor(
      {
        v: 1,
        fh: computeFilterHash(filter),
        wm: snapshotWatermark.toString(),
        ma: last.measuredAt!.toISOString(),
        ra: last.receivedAt.toISOString(),
        hs: (last.historySequence || 0n).toString(),
      },
      cursorSecret,
    );
  }

  const data = items.map(toHistoryItem);

  return jsonResponse(data, {
    nextCursor,
    limit,
    snapshotWatermark: snapshotWatermark.toString(),
    aboveWatermarkCount,
  });
}
