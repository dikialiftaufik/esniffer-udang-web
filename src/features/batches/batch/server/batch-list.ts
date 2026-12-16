/**
 * Daftar Kelompok berhalaman. Progress dan status dihitung di SQL ini (satu-
 * satunya sumber aturan) supaya pencarian, urutan, dan paginasi benar atas
 * seluruh data, bukan hanya satu halaman.
 */

import { Prisma } from "@prisma/client";
import { prisma } from "../../../../server/db/client.ts";
import { validationError } from "../../../../server/http/errors.ts";
import { jsonResponse } from "../../../../server/http/response.ts";
import {
  DEFAULT_LIST_PAGE_SIZE,
  LIST_PAGE_SIZES,
  LIST_SORTS,
  LIST_STATUSES,
  MAX_SEARCH_LENGTH,
  SOURCE_PREFIX,
  TARGET_STAGES,
  type BatchListItem,
  type ListSort,
  type SourceType,
  type StageProgress,
} from "../../../../shared/dataset/batch-list.ts";

const DAY_MS = 86_400_000;
const WIB_OFFSET_MS = 7 * 3_600_000;
const ORDERS = ["asc", "desc"] as const;

/** Daftar tetap: hanya ekspresi di sini yang boleh masuk ORDER BY. */
const SORT_SQL: Record<ListSort, string> = {
  location: "lower(location_name)",
  procuredAt: "procured_at_utc",
  roomProgress: "room_percent",
  coldProgress: "cold_percent",
  status: "batch_done",
};

interface Row {
  batch_id: string;
  market_source: string;
  source_type: string;
  procured_at_utc: Date;
  batch_done: boolean;
  room_done: number; room_total: number; room_percent: number; room_open: number | null; room_complete: boolean;
  cold_done: number; cold_total: number; cold_percent: number; cold_open: number | null; cold_complete: boolean;
}

function parseChoice<T extends string>(value: string | null, name: string, allowed: readonly T[]): T | null {
  if (value === null) return null;
  const match = allowed.find((item) => item === value);
  if (!match) throw validationError(`Parameter "${name}" harus salah satu dari: ${allowed.join(", ")}`);
  return match;
}

/** Awal hari WIB dari `YYYY-MM-DD` (epoch ms). */
function parseDay(value: string | null, name: string): number | null {
  if (value === null) return null;
  const ms = Date.parse(`${value}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(ms) || new Date(ms).toISOString().slice(0, 10) !== value) {
    throw validationError(`Parameter "${name}" harus tanggal YYYY-MM-DD`);
  }
  return ms - WIB_OFFSET_MS;
}

function parseParams(params: URLSearchParams) {
  const page = params.get("page") ?? "1";
  if (!/^[1-9]\d{0,6}$/.test(page)) throw validationError('Parameter "page" harus bilangan bulat positif');
  const pageSize = Number(params.get("pageSize") ?? DEFAULT_LIST_PAGE_SIZE);
  if (!LIST_PAGE_SIZES.some((size) => size === pageSize)) {
    throw validationError(`Parameter "pageSize" harus salah satu dari: ${LIST_PAGE_SIZES.join(", ")}`);
  }
  const q = (params.get("q") ?? "").trim();
  if (q.length > MAX_SEARCH_LENGTH) throw validationError(`Parameter "q" maksimal ${MAX_SEARCH_LENGTH} karakter`);
  const from = parseDay(params.get("from"), "from");
  const to = parseDay(params.get("to"), "to");
  if (from !== null && to !== null && to < from) throw validationError('Parameter "to" tidak boleh sebelum "from"');
  return {
    page: Number(page),
    pageSize,
    q,
    from,
    to,
    status: parseChoice(params.get("status"), "status", LIST_STATUSES) ?? "all",
    sort: parseChoice(params.get("sort"), "sort", LIST_SORTS),
    order: parseChoice(params.get("order"), "order", ORDERS) ?? "desc",
  };
}

/** "Pasar Ciroyom": teks yang dicari dan diurutkan sama dengan yang tampil. */
const LOCATION_NAME = Prisma.sql`CASE ${Prisma.join(
  Object.entries(SOURCE_PREFIX).map(
    ([type, { word, has }]) => Prisma.sql`
      WHEN b.source_type::text = ${type.toUpperCase()} AND b.market_source !~* ${`^(${has})\\y`}
      THEN ${`${word} `}::text || b.market_source`,
  ),
  " ",
)} ELSE b.market_source END`;

/** Satu baris per batch dengan progress kedua grup; sudah tersaring `q` dan tanggal. */
function listCte(f: ReturnType<typeof parseParams>): Prisma.Sql {
  const where: Prisma.Sql[] = [Prisma.sql`TRUE`];
  // `\`, `%`, dan `_` dicari sebagai teks biasa.
  if (f.q) where.push(Prisma.sql`${LOCATION_NAME} ILIKE ${`%${f.q.replace(/[\\%_]/g, "\\$&")}%`}`);
  if (f.from !== null) where.push(Prisma.sql`b.procured_at_utc >= ${new Date(f.from)}`);
  if (f.to !== null) where.push(Prisma.sql`b.procured_at_utc < ${new Date(f.to + DAY_MS)}`);

  return Prisma.sql`
    WITH filtered AS (
      SELECT b.batch_id, b.market_source, b.source_type::text AS source_type,
             ${LOCATION_NAME} AS location_name, b.procured_at_utc, b.created_at, b.locked_at
      FROM collection_batches b WHERE ${Prisma.join(where, " AND ")}),
    ranked AS (
      SELECT s.group_id, s.status::text AS status,
             row_number() OVER (PARTITION BY s.group_id ORDER BY s.elapsed_hours, s.started_at_utc) AS stage
      FROM measurement_sessions s JOIN filtered f ON f.batch_id = s.batch_id),
    tally AS (
      SELECT group_id,
             count(*) FILTER (WHERE status IN ('COMPLETE', 'LOCKED'))::int AS done,
             count(*) FILTER (WHERE status <> 'INCOMPLETE')::int AS live,
             min(stage) FILTER (WHERE status = 'OPEN')::int AS open_stage
      FROM ranked GROUP BY group_id),
    per_group AS (
      SELECT f.batch_id, c.name AS cond, COALESCE(t.done, 0) AS done, t.open_stage,
             GREATEST(c.target, COALESCE(t.live, 0)) AS denom,
             (g.testing_ended_at_utc IS NOT NULL OR f.locked_at IS NOT NULL) AS ended
      FROM filtered f
      CROSS JOIN (VALUES ('ROOM_TEMP', ${TARGET_STAGES.room_temp}::int), ('COLD', ${TARGET_STAGES.cold}::int)) AS c(name, target)
      LEFT JOIN sample_groups g ON g.batch_id = f.batch_id AND g.storage_condition::text = c.name
      LEFT JOIN tally t ON t.group_id = g.group_id),
    progress AS (
      SELECT batch_id, cond, done, open_stage,
             CASE WHEN ended AND done > 0 THEN done ELSE denom END AS total,
             CASE WHEN ended AND done > 0 THEN 100 ELSE floor(done * 100.0 / denom)::int END AS percent,
             (ended OR (done >= denom AND open_stage IS NULL)) AS complete
      FROM per_group),
    listed AS (
      SELECT f.batch_id, f.market_source, f.source_type, f.location_name, f.procured_at_utc, f.created_at,
             (r.complete AND c.complete) AS batch_done,
             r.done AS room_done, r.total AS room_total, r.percent AS room_percent, r.open_stage AS room_open, r.complete AS room_complete,
             c.done AS cold_done, c.total AS cold_total, c.percent AS cold_percent, c.open_stage AS cold_open, c.complete AS cold_complete
      FROM filtered f
      JOIN progress r ON r.batch_id = f.batch_id AND r.cond = 'ROOM_TEMP'
      JOIN progress c ON c.batch_id = f.batch_id AND c.cond = 'COLD')`;
}

const stage = (done: number, total: number, percent: number, openStage: number | null, complete: boolean): StageProgress =>
  ({ done, total, percent, openStage, complete });

function toItem(row: Row): BatchListItem {
  return {
    batchId: row.batch_id,
    marketSource: row.market_source,
    sourceType: row.source_type.toLowerCase() as SourceType,
    procuredAtUtc: row.procured_at_utc.toISOString(),
    status: row.batch_done ? "done" : "active",
    room: stage(row.room_done, row.room_total, row.room_percent, row.room_open, row.room_complete),
    cold: stage(row.cold_done, row.cold_total, row.cold_percent, row.cold_open, row.cold_complete),
  };
}

export async function getBatchList(params: URLSearchParams): Promise<Response> {
  const f = parseParams(params);
  const cte = listCte(f);
  const statusWhere =
    f.status === "all" ? Prisma.empty : Prisma.sql`WHERE batch_done = ${f.status === "done"}`;
  // Tanpa `sort`: aktif dulu, lalu tanggal pembelian terbaru.
  const primary = f.sort
    ? `${SORT_SQL[f.sort]} ${f.order === "asc" ? "ASC" : "DESC"}`
    : "batch_done ASC, procured_at_utc DESC";

  const [[counts], rows] = await Promise.all([
    prisma.$queryRaw<Array<{ all: number; done: number }>>(Prisma.sql`
      ${cte} SELECT count(*)::int AS "all", count(*) FILTER (WHERE batch_done)::int AS done FROM listed`),
    prisma.$queryRaw<Row[]>(Prisma.sql`
      ${cte} SELECT * FROM listed ${statusWhere}
      ORDER BY ${Prisma.raw(primary)}, created_at DESC, batch_id DESC
      LIMIT ${f.pageSize} OFFSET ${(f.page - 1) * f.pageSize}`),
  ]);

  const tabs = { all: counts.all, active: counts.all - counts.done, done: counts.done };
  return jsonResponse(rows.map(toItem), {
    page: f.page,
    pageSize: f.pageSize,
    total: tabs[f.status],
    counts: tabs,
  });
}
