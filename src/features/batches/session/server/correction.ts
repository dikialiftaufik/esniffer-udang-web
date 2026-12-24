/**
 * Koreksi satu tahap: data observasi (suhu per udang, rata-rata, berat) serta
 * waktu mulai/selesai tahap yang sudah selesai. Mengubah waktu melepas data
 * sensor tahap lalu menautkannya ulang dalam transaksi yang sama (tidak ada
 * reading yang dihapus, tautan tahap lain tidak diambil). Tanpa perubahan waktu,
 * data sensor dan status tidak disentuh. Setiap perubahan dicatat, beserta
 * alasan bila dikirim.
 */

import type { MeasurementSession, Prisma } from "@prisma/client";
import type { Attribution } from "../../../../server/auth/attribution.ts";
import { prisma } from "../../../../server/db/client.ts";
import { conflict, notFound, validationError } from "../../../../server/http/errors.ts";
import { parseDecimalNumber, parseIsoDate, parseOptionalString, parsePositiveNumber } from "../../../../server/http/validation.ts";
import { linkSessionReadings } from "../../server/backfill.ts";
import { lockBatchRow } from "../../server/groups.ts";
import { assertEndNotInFuture, assertSessionWindow, assertStageStart } from "../../server/session-window.ts";
import { dec } from "../../server/dataset.ts";
import { latestRevisionId, recordRevision } from "../../server/revisions.ts";
import { sessionReadingsWhere } from "../../server/session-readings.ts";
import { mean, parseShrimpTemps, toSessionRows } from "../../server/shrimp-measurements.ts";

/** Waktu baru tahap, atau null bila tidak dikirim / sama dengan yang tersimpan. */
function parseRetime(
  body: Record<string, unknown>,
  current: { startedAtUtc: Date; endedAtUtc: Date | null; status: string },
): { startedAtUtc: Date; endedAtUtc: Date } | null {
  const read = (key: "startedAtUtc" | "endedAtUtc") =>
    body[key] === undefined ? null : parseIsoDate(body[key] as string, key, true);
  const start = read("startedAtUtc");
  const end = read("endedAtUtc");
  const changed =
    (start !== null && start.getTime() !== current.startedAtUtc.getTime()) ||
    (end !== null && end.getTime() !== current.endedAtUtc?.getTime());
  if (!changed) return null;
  if (current.status === "OPEN")
    throw conflict("Waktu tahap hanya bisa diubah setelah tahap selesai");

  const startedAtUtc = start ?? current.startedAtUtc;
  const endedAtUtc = end ?? current.endedAtUtc;
  if (!endedAtUtc) throw validationError('Field "endedAtUtc" wajib diisi');
  const durationMs = endedAtUtc.getTime() - startedAtUtc.getTime();
  if (durationMs <= 0) throw validationError("Waktu selesai harus setelah waktu mulai tahap");
  if (durationMs < 60_000 || durationMs > 7_200_000)
    throw validationError("Durasi pengujian harus antara 1 sampai 120 menit.");
  assertEndNotInFuture(endedAtUtc);
  return { startedAtUtc, endedAtUtc };
}

export async function applySessionCorrection(
  sessionId: string,
  body: Record<string, unknown>,
  attribution: Attribution,
) {
  const reason = parseOptionalString(body.correctionReason, "correctionReason", 300);

  return prisma.$transaction(async (tx) => {
    const owner = await tx.measurementSession.findUnique({ where: { sessionId }, select: { batchId: true } });
    if (!owner) throw notFound(`Session "${sessionId}" not found`);
    await lockBatchRow(tx, owner.batchId);
    if ("baseRevisionId" in body && body.baseRevisionId !== (await latestRevisionId(tx, owner.batchId)))
      throw conflict("Data kelompok sudah diubah pengguna lain; muat ulang halaman");
    const session = await tx.measurementSession.findUniqueOrThrow({
      where: { sessionId },
      include: {
        group: { select: { sampleShrimpCount: true } },
        shrimpMeasurements: { orderBy: { shrimpNo: "asc" } },
      },
    });
    const oldTemps = session.shrimpMeasurements.map((r) => r.tempC.toNumber());
    const temps =
      body.shrimpTemps === undefined
        ? null
        : parseShrimpTemps(body.shrimpTemps, session.group.sampleShrimpCount);
    const retime = parseRetime(body, session);
    const data: { shrimpTempC?: number | null; shrimpWeightG?: number | null } = {};
    if (temps) data.shrimpTempC = mean(temps);
    else if (body.shrimpTempC !== undefined)
      data.shrimpTempC =
        body.shrimpTempC === null ? null : parseDecimalNumber(body.shrimpTempC, "shrimpTempC");
    if (body.shrimpWeightG !== undefined)
      data.shrimpWeightG =
        body.shrimpWeightG === null
          ? null
          : parsePositiveNumber(body.shrimpWeightG, "shrimpWeightG", 2000);
    // Waktu yang dikirim tanpa berubah bukan galat: permintaannya tidak mengubah apa pun.
    if (!Object.keys(data).length && body.startedAtUtc === undefined && body.endedAtUtc === undefined)
      throw validationError(
        "Body harus memuat minimal satu field: shrimpTemps, shrimpTempC, shrimpWeightG, startedAtUtc, atau endedAtUtc",
      );

    const before: Record<string, Prisma.InputJsonValue | null> = {};
    const after: Record<string, Prisma.InputJsonValue | null> = {};
    for (const key of ["shrimpTempC", "shrimpWeightG"] as const) {
      const value = data[key];
      if (value === undefined || value === dec(session[key])) continue;
      before[key] = dec(session[key]);
      after[key] = value;
    }
    // Rata-rata baru tanpa rinciannya membuat baris lama tidak lagi benar.
    const nextTemps = temps ?? ("shrimpTempC" in after ? [] : oldTemps);
    if (JSON.stringify(nextTemps) !== JSON.stringify(oldTemps)) {
      before.shrimpTemps = oldTemps;
      after.shrimpTemps = nextTemps;
      await tx.sessionShrimpMeasurement.deleteMany({ where: { sessionId } });
      await tx.sessionShrimpMeasurement.createMany({ data: toSessionRows(sessionId, nextTemps) });
    }
    let updated = retime
      ? await retimeSession(tx, session, retime, data, before, after)
      : null;
    if (Object.keys(after).length) {
      await recordRevision(tx, {
        batchId: session.batchId,
        entity: "session",
        entityId: sessionId,
        before: before as Prisma.InputJsonObject,
        after: after as Prisma.InputJsonObject,
        reason,
        attribution,
      });
    }
    updated ??= await tx.measurementSession.update({ where: { sessionId }, data });
    return { session: updated, revisionId: await latestRevisionId(tx, session.batchId) };
  }, { timeout: 30000 });
}

/**
 * Lepas tautan, simpan waktu baru, tautkan ulang. Dipanggil di bawah kunci batch;
 * galat di langkah mana pun membatalkan seluruh transaksi. Mengisi `before` dan
 * `after` untuk catatan revisi.
 */
async function retimeSession(
  tx: Prisma.TransactionClient,
  session: MeasurementSession,
  times: { startedAtUtc: Date; endedAtUtc: Date },
  data: Prisma.MeasurementSessionUncheckedUpdateInput,
  before: Record<string, Prisma.InputJsonValue | null>,
  after: Record<string, Prisma.InputJsonValue | null>,
) {
  if (times.startedAtUtc.getTime() !== session.startedAtUtc.getTime())
    await assertStageStart(tx, {
      groupId: session.groupId,
      timepointCode: session.timepointCode,
      startedAtUtc: times.startedAtUtc,
      excludeId: session.id,
    });
  if (session.chamberId)
    await assertSessionWindow(tx, {
      chamberId: session.chamberId,
      ...times,
      excludeId: session.id,
    });
  // Termasuk reading belum tertaut yang tampil di grafik/CSV tahap (data lama).
  const visible = await tx.sensorReading.count({ where: sessionReadingsWhere(session) });
  const released = await tx.sensorReading.updateMany({
    where: { sessionId: session.id },
    data: { sessionId: null, batchId: null, timepointCode: null, isBaseline: null },
  });
  const durationSeconds = Math.round(
    (times.endedAtUtc.getTime() - times.startedAtUtc.getTime()) / 1000,
  );
  await tx.measurementSession.update({
    where: { id: session.id },
    data: { ...data, ...times, durationSeconds },
  });
  const { linked } = await linkSessionReadings(tx, session.id);
  // Salah ketik tanggal tidak boleh mengosongkan data tahap.
  if (visible > 0 && linked === 0)
    throw validationError(
      "Tidak ada data sensor di rentang waktu baru; waktu tahap tidak diubah",
    );
  let updated = await tx.measurementSession.findUniqueOrThrow({ where: { id: session.id } });
  // Status LOCKED lama tetap tersimpan.
  if (session.status === "LOCKED")
    updated = await tx.measurementSession.update({
      where: { id: session.id },
      data: { status: session.status },
    });

  Object.assign(before, {
    startedAtUtc: session.startedAtUtc.toISOString(),
    endedAtUtc: session.endedAtUtc?.toISOString() ?? null,
    durationSeconds: session.durationSeconds,
    linkedReadings: released.count,
    status: session.status,
    baselineMq137: dec(session.baselineMq137),
    baselineMq136: dec(session.baselineMq136),
    baselineMq4: dec(session.baselineMq4),
  });
  Object.assign(after, {
    startedAtUtc: updated.startedAtUtc.toISOString(),
    endedAtUtc: times.endedAtUtc.toISOString(),
    durationSeconds,
    linkedReadings: linked,
    status: updated.status,
    baselineMq137: dec(updated.baselineMq137),
    baselineMq136: dec(updated.baselineMq136),
    baselineMq4: dec(updated.baselineMq4),
  });
  return updated;
}
