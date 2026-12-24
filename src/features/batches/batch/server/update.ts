/**
 * Koreksi data pencatatan satu batch. Hanya nilai yang benar-benar berubah yang
 * ditulis, sehingga data lama tidak tersentuh, dan setiap perubahan dicatat di
 * `batch_revisions`, beserta alasan koreksi bila dikirim.
 */

import type { Prisma } from "@prisma/client";
import type { Attribution } from "../../../../server/auth/attribution.ts";
import { prisma } from "../../../../server/db/client.ts";
import { conflict, validationError } from "../../../../server/http/errors.ts";
import { parseIntMinimum, parseOptionalString } from "../../../../server/http/validation.ts";
import { purchaseAfterStage } from "../../../../shared/dataset/stage-order.ts";
import { parseBuyerFields } from "../../server/buyer-fields.ts";
import { parseBatchFields, serializeBatch } from "../../server/dataset.ts";
import { assertGroupsFitPurchase, lockBatchRow, parseGroupingPatch } from "../../server/groups.ts";
import { latestRevisionId, recordRevision } from "../../server/revisions.ts";
import { assertSampleCountCoversSessions, derivedFromRows, parseShrimpRows, serializeShrimpRows, toShrimpCreate } from "../../server/shrimp-measurements.ts";

/** Bentuk JSON yang bisa dibandingkan untuk Date dan Decimal. */
function plain(value: unknown): Prisma.InputJsonValue | null {
  if (value === null || value === undefined) return null;
  if (value instanceof Date) return value.toISOString();
  const decimal = value as { toNumber?: () => number };
  return typeof decimal.toNumber === "function" ? decimal.toNumber() : (value as Prisma.InputJsonValue);
}

export async function applyBatchUpdate(
  batchId: string,
  incoming: Record<string, unknown>,
  attribution: Attribution,
) {
  const reason = parseOptionalString(incoming.correctionReason, "correctionReason", 300);

  return prisma.$transaction(async (tx) => {
    await lockBatchRow(tx, batchId);
    if ("baseRevisionId" in incoming && incoming.baseRevisionId !== (await latestRevisionId(tx, batchId)))
      throw conflict("Data kelompok sudah diubah pengguna lain; muat ulang halaman");

    const existing = await tx.collectionBatch.findUniqueOrThrow({
      where: { batchId },
      include: { sampleGroups: true, shrimpMeasurements: { orderBy: { shrimpNo: "asc" } } },
    });
    // Nilai lama jadi dasar supaya field yang tidak dikirim tidak berubah. Alias
    // lama (coolerTempMinC/MaxC) dibuang agar tidak menimpa nilai baru.
    const base = serializeBatch(existing) as Record<string, unknown>;
    delete base.id;
    delete base.sizeGrade;
    delete base.coolerTempMinC;
    delete base.coolerTempMaxC;
    delete base.lockedAt;
    delete base.createdAt;
    const merged: Record<string, unknown> = { ...base, ...incoming };

    const oldRows = serializeShrimpRows(existing.shrimpMeasurements);
    const count = parseIntMinimum(merged.shrimpCount, "shrimpCount", 1);
    const rows =
      incoming.shrimpMeasurements === undefined
        ? null
        : parseShrimpRows(incoming.shrimpMeasurements, count);
    if (!rows && oldRows.length && count !== existing.shrimpCount)
      throw validationError('Field "shrimpMeasurements" wajib dikirim bila jumlah udang berubah');
    const derived = rows ? derivedFromRows(rows) : null;

    const fields = {
      ...parseBatchFields(
        { ...merged, ...derived?.fields },
        existing.shrimpType !== null || incoming.shrimpType !== undefined,
        existing,
      ),
      ...parseBuyerFields(incoming, existing),
    };

    const before: Record<string, Prisma.InputJsonValue | null> = {};
    const after: Record<string, Prisma.InputJsonValue | null> = {};
    const data: Record<string, unknown> = {};
    const sizeInputsChanged =
      fields.shrimpCount !== existing.shrimpCount ||
      fields.totalWeightG !== plain(existing.totalWeightG);
    for (const [key, value] of Object.entries(fields)) {
      if (key === "sizeGrade" && !sizeInputsChanged) continue;
      const old = plain(existing[key as keyof typeof existing]);
      if (old === plain(value)) continue;
      before[key] = old;
      after[key] = plain(value);
      data[key] = value;
    }

    if (after.procuredAtUtc) {
      const early = await tx.measurementSession.findFirst({
        where: { batchId, startedAtUtc: { lt: new Date(after.procuredAtUtc as string) } },
        orderBy: { startedAtUtc: "asc" },
        select: { timepointCode: true },
      });
      if (early) throw validationError(purchaseAfterStage(early.timepointCode));
    }

    if (rows && JSON.stringify(rows) !== JSON.stringify(oldRows)) {
      before.shrimpMeasurements = oldRows as unknown as Prisma.InputJsonArray;
      after.shrimpMeasurements = rows as unknown as Prisma.InputJsonArray;
      await tx.batchShrimpMeasurement.deleteMany({ where: { batchId } });
      await tx.batchShrimpMeasurement.createMany({ data: toShrimpCreate(batchId, rows) });
    }

    const grouping = incoming.grouping === undefined ? undefined : parseGroupingPatch(incoming.grouping);
    if (grouping && !existing.sampleGroups.length)
      throw conflict("Batch belum memiliki grup; buat grup sebelum mengubah pengelompokan");
    const summary = derived ? toShrimpCreate(batchId, [{ no: 1, tempC: null, lengthCm: null, visualCheck: derived.visualCheck }])[0].visualCheck : grouping?.visualCheck;
    // Hanya saat jumlah berubah, supaya data lama yang sudah melebihi tetap bisa dikoreksi.
    const counts = existing.sampleGroups.map((g) => grouping?.[g.storageCondition] ?? g.sampleShrimpCount);
    if (
      fields.shrimpCount !== existing.shrimpCount ||
      existing.sampleGroups.some((g, i) => counts[i] !== g.sampleShrimpCount)
    )
      assertGroupsFitPurchase(fields.shrimpCount, counts);
    for (const group of existing.sampleGroups) {
      const next = {
        visualCheck: summary ?? group.visualCheck,
        sampleShrimpCount: grouping?.[group.storageCondition] ?? group.sampleShrimpCount,
      };
      if (next.visualCheck === group.visualCheck && next.sampleShrimpCount === group.sampleShrimpCount) continue;
      if (next.sampleShrimpCount < group.sampleShrimpCount)
        await assertSampleCountCoversSessions(tx, group.groupId, next.sampleShrimpCount);
      before[`group_${group.storageCondition}`] = {
        visualCheck: group.visualCheck,
        sampleShrimpCount: group.sampleShrimpCount,
      };
      after[`group_${group.storageCondition}`] = next;
      await tx.sampleGroup.update({ where: { groupId: group.groupId }, data: next });
    }

    if (Object.keys(after).length) {
      await recordRevision(tx, {
        batchId,
        entity: "batch",
        entityId: batchId,
        before: before as Prisma.InputJsonObject,
        after: after as Prisma.InputJsonObject,
        reason,
        attribution,
      });
    }
    return tx.collectionBatch.update({ where: { batchId }, data });
  });
}
