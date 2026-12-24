import { Prisma } from "@prisma/client";
import { parseColdStorageMode, serializeGroup } from "../../server/dataset.ts";
import { assertGroupsFitPurchase, lockBatchRow, parseGrouping } from "../../server/groups.ts";
import { assertSampleCountCoversSessions } from "../../server/shrimp-measurements.ts";
import { notFound, validationError } from "../../../../server/http/errors.ts";
import { jsonResponse } from "../../../../server/http/response.ts";
import { parseBoundedNumber, parsePositiveNumber } from "../../../../server/http/validation.ts";
import { prisma } from "../../../../server/db/client.ts";
import type { ServiceEnv } from "../../../../server/http/handler.ts";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function updateGroup({ request, context }: ServiceEnv<{ groupId: string }>): Promise<Response> {
  const { groupId } = await context.params;

  const group = await prisma.sampleGroup.findUnique({
    where: { groupId },
  });
  if (!group) {
    throw notFound(`Group "${groupId}" not found`);
  }

  const body = await request.json().catch(() => ({}));
  // Mode dan chamber_id harus berubah dalam satu UPDATE agar CHECK DB tetap valid.
  const data: Prisma.SampleGroupUncheckedUpdateInput = {};
  if (
    body?.coldStorageMode !== undefined &&
    body.coldStorageMode !== "chamber"
  )
    throw validationError("Pengujian baru wajib menggunakan chamber");
  if (
    body?.visualCheck !== undefined ||
    body?.sampleShrimpCount !== undefined
  )
    Object.assign(
      data,
      parseGrouping({
        visualCheck: body.visualCheck ?? group.visualCheck.toLowerCase(),
        sampleShrimpCount: body.sampleShrimpCount ?? group.sampleShrimpCount,
      }),
    );
  const coldStorageMode =
    body?.coldStorageMode === undefined
      ? group.coldStorageMode
      : parseColdStorageMode(body.coldStorageMode);
  let chamberId = group.chamberId;
  if (body?.chamberId !== undefined) {
    if (
      body.chamberId !== null &&
      (typeof body.chamberId !== "string" || !UUID_REGEX.test(body.chamberId))
    ) {
      throw validationError('Field "chamberId" harus UUID valid atau null');
    }
    chamberId = body.chamberId;
    if (chamberId !== null) {
      const chamber = await prisma.chamber.findUnique({
        where: { id: chamberId },
      });
      if (!chamber) throw notFound(`Chamber "${chamberId}" not found`);
      if (!chamber.isActive)
        throw validationError("Ruang deteksi yang dipilih harus aktif");
    }
    data.chamberId = chamberId;
  }

  if (body?.labTempC !== undefined) {
    data.labTempC = parseBoundedNumber(body.labTempC, "labTempC", -2, 30);
  }
  if (body?.labWeightBeforeG !== undefined) {
    data.labWeightBeforeG = parsePositiveNumber(
      body.labWeightBeforeG,
      "labWeightBeforeG",
      2000,
    );
  }
  if (body?.labWeightAfterG !== undefined) {
    data.labWeightAfterG = parsePositiveNumber(
      body.labWeightAfterG,
      "labWeightAfterG",
      2000,
    );
  }
  if (body?.coldStorageMode !== undefined) {
    const mode = coldStorageMode;
    if (mode === "PLAIN_FRIDGE" && group.storageCondition !== "COLD") {
      throw validationError(
        'Field "coldStorageMode" plain_fridge hanya untuk kondisi cold',
      );
    }
    // Konsistensi mode dengan penugasan chamber; aturan terakhir dijaga
    // juga oleh CHECK DB sample_groups_plain_fridge_no_chamber.
    if (mode === "PLAIN_FRIDGE" && chamberId !== null) {
      throw validationError(
        "Grup plain_fridge harus tanpa chamber; lepaskan penugasan chamber dulu",
      );
    }
    data.coldStorageMode = mode;
  }

  if (coldStorageMode === "PLAIN_FRIDGE" && chamberId !== null) {
    throw validationError(
      "Pilih mode chamber untuk menautkan chamber ke grup dingin",
    );
  }

  if (Object.keys(data).length === 0) {
    throw validationError(
      "Body harus memuat minimal satu field: labTempC, labWeightBeforeG, labWeightAfterG, coldStorageMode, atau chamberId",
    );
  }

  const updated = await prisma.$transaction(async (tx) => {
    await lockBatchRow(tx, group.batchId);
    // Dibaca ulang di bawah kunci baris: grup bisa berubah sejak dibaca di atas.
    const current = await tx.sampleGroup.findUniqueOrThrow({
      where: { groupId },
      include: { batch: true },
    });
    // Nilai yang tidak dikirim tidak ditulis ulang dari salinan yang sudah basi.
    if (body?.visualCheck === undefined) delete data.visualCheck;
    if (body?.sampleShrimpCount === undefined) delete data.sampleShrimpCount;
    if (typeof data.sampleShrimpCount === "number" && data.sampleShrimpCount < current.sampleShrimpCount)
      await assertSampleCountCoversSessions(tx, groupId, data.sampleShrimpCount);
    if (typeof data.sampleShrimpCount === "number" && data.sampleShrimpCount > current.sampleShrimpCount) {
      const others = await tx.sampleGroup.findMany({
        where: { batchId: group.batchId, groupId: { not: groupId } },
        select: { sampleShrimpCount: true },
      });
      assertGroupsFitPurchase(current.batch.shrimpCount, [
        data.sampleShrimpCount,
        ...others.map((g) => g.sampleShrimpCount),
      ]);
    }
    // Kalibrasi melekat pada ruang tempat ia dijalankan.
    if (data.chamberId !== undefined && current.chamberId && data.chamberId !== current.chamberId)
      await tx.groupCalibration.deleteMany({ where: { groupId } });
    return tx.sampleGroup.update({ where: { groupId }, data });
  });
  return jsonResponse(serializeGroup(updated));
}
