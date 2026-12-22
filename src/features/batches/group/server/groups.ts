import { parseStorageCondition, serializeGroup } from "../../server/dataset.ts";
import { assertGroupsFitPurchase, groupData, lockEditableBatch, parseGrouping } from "../../server/groups.ts";
import { conflict, notFound, validationError } from "../../../../server/http/errors.ts";
import { jsonResponse } from "../../../../server/http/response.ts";
import { prisma } from "../../../../server/db/client.ts";
import type { ServiceEnv } from "../../../../server/http/handler.ts";

export async function createBatchGroup({ request, context }: ServiceEnv<{ batchId: string }>): Promise<Response> {
  const { batchId } = await context.params;

  const batch = await prisma.collectionBatch.findUnique({
    where: { batchId },
  });
  if (!batch) {
    throw notFound(`Batch "${batchId}" not found`);
  }
  if (batch.lockedAt) {
    throw conflict(`Batch "${batchId}" sudah terkunci dan tidak bisa diubah`);
  }

  const body = await request.json();
  const groupsInput = body?.groups;
  if (
    !Array.isArray(groupsInput) ||
    groupsInput.length < 1 ||
    groupsInput.length > 2
  ) {
    throw validationError(
      'Field "groups" harus array berisi 1–2 grup (SR dan SD)',
    );
  }

  const created = await prisma.$transaction(async (tx) => {
    await lockEditableBatch(tx, batchId);
    const results = [];
    for (const item of groupsInput) {
      const { api: storageApi, db: storageDb } = parseStorageCondition(
        item?.storageCondition,
      );
      const fields = parseGrouping(item);
      if (
        item?.coldStorageMode !== undefined &&
        item.coldStorageMode !== "chamber"
      ) {
        throw validationError("Grup baru wajib menggunakan chamber");
      }
      const existing = await tx.sampleGroup.findUnique({
        where: {
          batchId_storageCondition: { batchId, storageCondition: storageDb },
        },
      });
      if (existing) {
        throw conflict(
          `Grup ${storageApi} untuk batch "${batchId}" sudah ada (${existing.groupId})`,
        );
      }

      results.push(
        await tx.sampleGroup.create({
          data: {
            ...groupData(batchId, storageApi, fields),
          },
        }),
      );
    }
    const all = await tx.sampleGroup.findMany({ where: { batchId }, select: { sampleShrimpCount: true } });
    assertGroupsFitPurchase(batch.shrimpCount, all.map((g) => g.sampleShrimpCount));
    return results;
  });

  return jsonResponse(created.map(serializeGroup), undefined, 201);
}
