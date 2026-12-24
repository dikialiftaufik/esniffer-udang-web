import { deleteBatch } from "../../server/batches.ts";
import { loadBatchCalibrations } from "../../server/calibration.ts";
import { serializeBatch, serializeGroup, serializeSession } from "../../server/dataset.ts";
import { latestRevisionId } from "../../server/revisions.ts";
import { serializeShrimpRows } from "../../server/shrimp-measurements.ts";
import { applyBatchUpdate } from "./update.ts";
import { resolveAttribution } from "../../../../server/auth/attribution.ts";
import { conflict, notFound, validationError } from "../../../../server/http/errors.ts";
import { jsonResponse } from "../../../../server/http/response.ts";
import { prisma } from "../../../../server/db/client.ts";
import type { ServiceEnv } from "../../../../server/http/handler.ts";

export async function getBatch({ context, auth }: ServiceEnv<{ batchId: string }>): Promise<Response> {
  const { batchId } = await context.params;

  const batch = await prisma.collectionBatch.findUnique({
    where: { batchId },
    include: {
      shrimpMeasurements: { orderBy: { shrimpNo: "asc" } },
      sampleGroups: {
        orderBy: { storageCondition: "asc" },
        include: {
          sessions: {
            orderBy: { elapsedHours: "asc" },
            include: { shrimpMeasurements: { orderBy: { shrimpNo: "asc" } } },
          },
        },
      },
    },
  });
  if (!batch) {
    throw notFound(`Batch "${batchId}" not found`);
  }

  const photos = await prisma.batchPhoto.findMany({
    where: { batchId },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    // Butir 2: groupId + sessionId ikut agar UI bisa menautkan foto ke
    // grupnya dan ke baris tahap di tabel riwayat dinamis.
    select: { url: true, caption: true, groupId: true, sessionId: true },
  });

  // Status kalibrasi ikut dalam satu respons: halaman detail tidak perlu
  // menembak endpoint per grup, dan semua perangkat melihat angka yang sama.
  const calibrations = await loadBatchCalibrations(batchId);

  return jsonResponse({
    ...serializeBatch(batch, { includeEmail: auth.user.role === "ADMIN" }),
    shrimpMeasurements: serializeShrimpRows(batch.shrimpMeasurements),
    revisionId: await latestRevisionId(prisma, batchId),
    photos: photos.map((p) => ({
      url: p.url,
      caption: p.caption,
      groupId: p.groupId,
      sessionId: p.sessionId,
    })),
    sampleGroups: batch.sampleGroups.map((g) => ({
      ...serializeGroup(g),
      calibration: calibrations.get(g.groupId) ?? null,
      sessions: g.sessions.map((s) => ({
        ...serializeSession(s),
        shrimpTemps: s.shrimpMeasurements.map((r) => r.tempC.toNumber()),
      })),
    })),
  });
}

export async function updateBatch({ request, context }: ServiceEnv<{ batchId: string }>): Promise<Response> {
  const { batchId } = await context.params;
  const incoming = await request.json().catch(() => undefined);
  const updated = await applyBatchUpdate(
    batchId,
    (incoming ?? {}) as Record<string, unknown>,
    resolveAttribution(request),
  );
  return jsonResponse(serializeBatch(updated, { includeEmail: true }));
}

export async function removeBatch({ request, context }: ServiceEnv<{ batchId: string }>): Promise<Response> {
  const { batchId } = await context.params;
  const query = new URL(request.url).searchParams;
  const force = query.get("force") === "true";
  // Hapus paksa memutus data sensor, jadi id kelompok harus disebut ulang.
  if (force && query.get("confirm") !== batchId)
    throw validationError(`Hapus paksa butuh confirm yang sama dengan id kelompok "${batchId}"`);

  const result = await deleteBatch(batchId, force, resolveAttribution(request).operator);
  if (result.error?.includes("not found")) {
    throw notFound(result.error);
  }
  if (result.error) {
    throw conflict(result.error);
  }
  return jsonResponse(result);
}
