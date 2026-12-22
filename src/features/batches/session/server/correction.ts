/**
 * Koreksi data observasi satu tahap (suhu per udang, rata-rata, berat). Setiap
 * perubahan dicatat. Waktu dan data sensor tidak bisa diubah; pada batch
 * terkunci koreksi wajib beralasan dan status terkunci tetap.
 */

import type { Prisma } from "@prisma/client";
import type { Attribution } from "../../../../server/auth/attribution.ts";
import { prisma } from "../../../../server/db/client.ts";
import { conflict, notFound, validationError } from "../../../../server/http/errors.ts";
import { parseDecimalNumber, parseOptionalString, parsePositiveNumber } from "../../../../server/http/validation.ts";
import { dec } from "../../server/dataset.ts";
import { latestRevisionId, recordRevision } from "../../server/revisions.ts";
import { mean, parseShrimpTemps, toSessionRows } from "../../server/shrimp-measurements.ts";

export async function applySessionCorrection(
  sessionId: string,
  body: Record<string, unknown>,
  attribution: Attribution,
) {
  const reason = parseOptionalString(body.correctionReason, "correctionReason", 300);

  return prisma.$transaction(async (tx) => {
    const owner = await tx.measurementSession.findUnique({ where: { sessionId }, select: { batchId: true } });
    if (!owner) throw notFound(`Session "${sessionId}" not found`);
    const [batch] = await tx.$queryRaw<Array<{ locked_at: Date | null }>>`
      SELECT locked_at FROM collection_batches WHERE batch_id = ${owner.batchId} FOR UPDATE`;
    if ("baseRevisionId" in body && body.baseRevisionId !== (await latestRevisionId(tx, owner.batchId)))
      throw conflict("Data kelompok sudah diubah pengguna lain; muat ulang halaman");
    const session = await tx.measurementSession.findUniqueOrThrow({
      where: { sessionId },
      include: {
        group: { select: { sampleShrimpCount: true } },
        shrimpMeasurements: { orderBy: { shrimpNo: "asc" } },
      },
    });
    if (!reason) {
      if (batch.locked_at)
        throw conflict(`Batch "${session.batchId}" sudah terkunci dan tidak bisa diubah`);
      if (session.status === "LOCKED") throw conflict(`Sesi "${sessionId}" sudah terkunci`);
    }

    const oldTemps = session.shrimpMeasurements.map((r) => r.tempC.toNumber());
    const temps =
      body.shrimpTemps === undefined
        ? null
        : parseShrimpTemps(body.shrimpTemps, session.group.sampleShrimpCount);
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
    if (!Object.keys(data).length)
      throw validationError(
        "Body harus memuat minimal satu field: shrimpTemps, shrimpTempC, atau shrimpWeightG",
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
    const updated = await tx.measurementSession.update({ where: { sessionId }, data });
    return { session: updated, revisionId: await latestRevisionId(tx, session.batchId) };
  });
}
