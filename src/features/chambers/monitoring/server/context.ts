import { Prisma } from "@prisma/client";
import { notFound } from "../../../../server/http/errors.ts";
import { jsonResponse } from "../../../../server/http/response.ts";
import { parseIsoDate } from "../../../../server/http/validation.ts";
import { prisma } from "../../../../server/db/client.ts";
import { SESSION_END_SQL } from "../../../../server/db/session-end-sql.ts";
import type { ServiceEnv } from "../../../../server/http/handler.ts";
import type { StorageKind } from "../../../../shared/dataset/freshness-reference.ts";
import type { ChamberContext } from "../../../../shared/telemetry/context.ts";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Batch sesi terakhir chamber ini sampai `at`; bila belum ada sesi, batch dari
 * grup terbaru yang sudah ditempatkan di chamber ini pada `at`.
 */
async function findBatch(chamberId: string, at: Date) {
  const select = {
    batch: {
      select: { batchId: true, marketSource: true, lockedAt: true },
    },
  } as const;
  const latest =
    (await prisma.measurementSession.findFirst({
      where: { chamberId, startedAtUtc: { lte: at } },
      orderBy: { startedAtUtc: "desc" },
      select,
    })) ??
    (await prisma.sampleGroup.findFirst({
      where: { chamberId, createdAt: { lte: at } },
      orderBy: { createdAt: "desc" },
      select,
    }));
  return latest?.batch ?? null;
}

/** Urutan enum di database: ROOM_TEMP lalu COLD. */
async function findGroups(
  batchId: string,
  at: Date,
): Promise<ChamberContext["groups"]> {
  const startedByAt = { startedAtUtc: { lte: at } };
  const groups = await prisma.sampleGroup.findMany({
    where: { batchId, sessions: { some: startedByAt } },
    orderBy: { storageCondition: "asc" },
    select: {
      storageCondition: true,
      sessions: {
        where: startedByAt,
        orderBy: { startedAtUtc: "desc" },
        select: { timepointCode: true },
      },
    },
  });
  return groups.map((group) => ({
    storageCondition: group.storageCondition,
    stageNumber: group.sessions.length,
    timepointCode: group.sessions[0].timepointCode,
  }));
}

/**
 * Sesi yang berjalan di chamber ini pada `at` (akhir tidak termasuk). Status
 * sesi tidak disaring: status adalah keadaan sekarang, sedangkan `at` boleh di
 * masa lalu; sesi yang sudah diselesaikan dibatasi oleh `ended_at_utc`.
 */
async function findActiveSession(
  chamberId: string,
  at: Date,
): Promise<ChamberContext["activeSession"]> {
  const [session] = await prisma.$queryRaw<
    Array<{
      session_id: string;
      storage_condition: StorageKind;
      started_at_utc: Date;
      ends_at_utc: Date;
    }>
  >(Prisma.sql`
    SELECT s.session_id, g.storage_condition::text AS storage_condition,
      s.started_at_utc, ${SESSION_END_SQL} AS ends_at_utc
    FROM measurement_sessions s
    JOIN sample_groups g ON g.group_id = s.group_id
    WHERE s.chamber_id = ${chamberId}::uuid
      AND s.started_at_utc <= ${at}
      AND ${SESSION_END_SQL} > ${at}
    ORDER BY s.started_at_utc DESC
    LIMIT 1
  `);
  return session
    ? {
        sessionId: session.session_id,
        storageCondition: session.storage_condition,
        startedAtUtc: session.started_at_utc.toISOString(),
        endsAtUtc: session.ends_at_utc.toISOString(),
      }
    : null;
}

export async function getChamberContext({ request, context }: ServiceEnv<{ chamberId: string }>): Promise<Response> {
  const { chamberId } = await context.params;

  const chamber = await prisma.chamber.findFirst({
    where: UUID_REGEX.test(chamberId)
      ? { id: chamberId }
      : { code: chamberId },
    select: { id: true },
  });
  if (!chamber) {
    throw notFound(`Chamber "${chamberId}" not found`);
  }

  const url = new URL(request.url);
  const at = parseIsoDate(url.searchParams.get("at"), "at") ?? new Date();

  const batch = await findBatch(chamber.id, at);
  const result: ChamberContext = {
    batch: batch && {
      batchId: batch.batchId,
      marketSource: batch.marketSource,
      locked: batch.lockedAt !== null,
    },
    groups: batch ? await findGroups(batch.batchId, at) : [],
    activeSession: await findActiveSession(chamber.id, at),
  };

  return jsonResponse(result);
}
