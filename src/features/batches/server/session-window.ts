import type { Prisma } from "@prisma/client";
import { stageStartProblem } from "../../../shared/dataset/stage-order.ts";
import { SESSION_END_SQL } from "../../../server/db/session-end-sql.ts";
import {
  conflict,
  notFound,
  validationError,
} from "../../../server/http/errors.ts";

/** Selisih jam klien yang dimaafkan; sama dengan pemeriksaan di useSessionModal. */
export const FUTURE_END_TOLERANCE_MS = 60_000;

/** Sesi yang dicatat selesai tidak boleh berakhir setelah jam server. */
export function assertEndNotInFuture(endedAtUtc: Date) {
  if (endedAtUtc.getTime() > Date.now() + FUTURE_END_TOLERANCE_MS)
    throw validationError("Waktu selesai tahap tidak boleh di masa depan");
}

/** Tahap tidak boleh mulai sebelum udang dibeli atau mendahului urutan timepoint kelompoknya. */
export async function assertStageStart(
  tx: Prisma.TransactionClient,
  input: { groupId: string; timepointCode: string; startedAtUtc: Date; excludeId?: string },
) {
  const group = await tx.sampleGroup.findUniqueOrThrow({
    where: { groupId: input.groupId },
    select: {
      batch: { select: { procuredAtUtc: true } },
      sessions: { select: { id: true, timepointCode: true, startedAtUtc: true } },
    },
  });
  const problem = stageStartProblem(
    input.startedAtUtc,
    input.timepointCode,
    group.batch.procuredAtUtc,
    group.sessions.filter((s) => s.id !== input.excludeId),
  );
  if (problem) throw validationError(problem);
}

/** Akhir tahap menurut rencana: waktu mulai + durasinya. */
export function plannedEnd(startedAtUtc: Date, durationSeconds: number | null): Date {
  return new Date(startedAtUtc.getTime() + (durationSeconds ?? 900) * 1000);
}

export async function assertSessionWindow(
  tx: Prisma.TransactionClient,
  input: {
    chamberId: string;
    startedAtUtc: Date;
    endedAtUtc: Date;
    excludeId?: string;
  },
) {
  const chambers = await tx.$queryRaw<Array<{ is_active: boolean }>>`
    SELECT is_active FROM chambers WHERE id = ${input.chamberId}::uuid FOR UPDATE`;
  if (!chambers.length) throw notFound("Ruang deteksi tidak ditemukan");
  if (!chambers[0].is_active) throw validationError("Ruang deteksi harus aktif");
  const overlaps = await tx.$queryRaw<Array<{ session_id: string }>>`
    SELECT session_id FROM measurement_sessions
    WHERE chamber_id = ${input.chamberId}::uuid
      AND (${input.excludeId ?? null}::uuid IS NULL OR id <> ${input.excludeId ?? null}::uuid)
      AND started_at_utc < ${input.endedAtUtc}
      AND ${SESSION_END_SQL} > ${input.startedAtUtc}
    LIMIT 1`;
  if (overlaps.length)
    throw conflict(
      `Rentang waktu ruang deteksi bertumpang tindih dengan tahap ${overlaps[0].session_id}`,
    );
}
