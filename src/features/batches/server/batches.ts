import { rm } from "node:fs/promises";
import path from "node:path";
import { validationError } from "../../../server/http/errors.ts";
import { prisma } from "../../../server/db/client.ts";
import { logger } from "../../../server/logging/logger.ts";
import { lockBatchRow } from "./groups.ts";

export interface BatchDeleteResult {
  batchId: string;
  deleted: boolean;
  unlinkedReadings: number;
  error?: string;
}

/**
 * Hapus satu batch beserta grup, sesi, dan fotonya.
 * Aman secara default: batch yang masih punya reading
 * tertaut (error + jumlahnya) tidak ikut terhapus kecuali force=true,
 * yang memutus tautan reading (kembali menjadi telemetri biasa).
 * Riwayat revisi ikut terhapus bersama batch, jadi jejaknya ditulis ke log.
 */
export async function deleteBatch(
  batchId: string,
  force: boolean,
  operator: string | null,
): Promise<BatchDeleteResult> {
  const batch = await prisma.collectionBatch.findUnique({ where: { batchId } });
  if (!batch) {
    return {
      batchId,
      deleted: false,
      unlinkedReadings: 0,
      error: `Batch "${batchId}" not found`,
    };
  }

  // Dihitung di bawah kunci baris: tautan bisa bertambah sampai saat dihapus.
  const counts = await prisma.$transaction(async (tx) => {
    await lockBatchRow(tx, batchId);
    const readings = await tx.sensorReading.count({ where: { batchId } });
    if (readings > 0 && !force) return { refused: true as const, readings };
    const photos = await tx.batchPhoto.count({ where: { batchId } });
    await tx.sensorReading.updateMany({
      where: { batchId },
      data: {
        sessionId: null,
        batchId: null,
        timepointCode: null,
        isBaseline: null,
      },
    });
    const sessions = await tx.measurementSession.deleteMany({ where: { batchId } });
    await tx.sampleGroup.deleteMany({ where: { batchId } });
    await tx.collectionBatch.delete({ where: { batchId } });
    return { refused: false as const, readings, photos, sessions: sessions.count };
  });
  if (counts.refused) {
    return {
      batchId,
      deleted: false,
      unlinkedReadings: counts.readings,
      error: `Batch "${batchId}" memiliki ${counts.readings} data tertaut; hanya bisa dihapus paksa satu per satu`,
    };
  }
  logger.info({
    service: "web",
    operation: "batch_delete",
    outcome: "success",
    batchId,
    operator,
    sessions: counts.sessions,
    photos: counts.photos,
    unlinkedReadings: counts.readings,
  });

  try {
    await rm(path.join(process.cwd(), "public", "uploads", batchId), {
      recursive: true,
      force: true,
    });
  } catch (err) {
    logger.warn({
      service: "web",
      operation: "batch_photo_cleanup",
      outcome: "warning",
      message: err instanceof Error ? err.message : String(err),
    });
  }

  return { batchId, deleted: true, unlinkedReadings: counts.readings };
}

export function parseBatchIds(val: unknown): string[] {
  if (!Array.isArray(val) || val.length === 0 || val.length > 50) {
    throw validationError('Field "batchIds" harus array 1–50 batch_id');
  }
  const ids = val.map((v) => (typeof v === "string" ? v.trim() : ""));
  if (ids.some((id) => id.length === 0)) {
    throw validationError(
      'Field "batchIds" hanya boleh berisi string tak kosong',
    );
  }
  return [...new Set(ids)];
}
