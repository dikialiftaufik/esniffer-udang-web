import { draftPayloadJson, labelForDraft, parseDraftPayload, parseDraftStep, serializeDraft, parseDraftVersion } from "../../server/batch-drafts.ts";
import { conflict, HttpError, notFound, validationError } from "../../../../server/http/errors.ts";
import { jsonResponse } from "../../../../server/http/response.ts";
import { removeDraftPhotos } from "./draft-photos.ts";
import { resolveAttribution } from "../../../../server/auth/attribution.ts";
import { prisma } from "../../../../server/db/client.ts";
import { DRAFT_MAX_AGE_MS, DRAFT_MAX_OPEN_PER_OWNER, isDraftPayloadEmpty } from "../../../../shared/dataset/batch-draft.ts";
import type { ServiceEnv } from "../../../../server/http/handler.ts";

export async function loadOwnDraft(draftId: string, ownerId: string) {
  const draft = await prisma.batchDraft.findUnique({ where: { id: draftId } });
  if (!draft || draft.ownerId !== ownerId)
    throw notFound(`Draft "${draftId}" not found`);
  return draft;
}

export async function listDrafts({ auth }: ServiceEnv<Record<string, never>>): Promise<Response> {
const { user } = auth;
  const rows = await prisma.batchDraft.findMany({
    where: {
      ownerId: user.id,
      status: "OPEN",
      updatedAt: { gte: new Date(Date.now() - DRAFT_MAX_AGE_MS) },
    },
    orderBy: { updatedAt: "desc" },
    take: DRAFT_MAX_OPEN_PER_OWNER,
  });
  return jsonResponse(rows.map(serializeDraft), {
    count: rows.length,
    maxAgeDays: Math.round(DRAFT_MAX_AGE_MS / (24 * 60 * 60 * 1000)),
  });
}

export async function createDraft({ request, auth }: ServiceEnv<Record<string, never>>): Promise<Response> {
const { user } = auth;
  const attribution = resolveAttribution(request);

  const body = await request.json().catch(() => undefined);
  const payload = parseDraftPayload(
    (body as { payload?: unknown } | undefined)?.payload,
  );
  if (isDraftPayloadEmpty(payload)) {
    throw conflict(
      "Draf masih kosong: isi minimal satu field sebelum menyimpan draf.",
    );
  }
  const step = parseDraftStep(
    (body as { step?: unknown } | undefined)?.step ?? 0,
  );

  const open = await prisma.batchDraft.count({
    where: { ownerId: user.id, status: "OPEN" },
  });
  if (open >= DRAFT_MAX_OPEN_PER_OWNER) {
    throw conflict(
      `Sudah ada ${open} draf terbuka. Selesaikan atau hapus salah satu draf sebelum membuat yang baru.`,
    );
  }

  const draft = await prisma.batchDraft.create({
    data: {
      ownerId: user.id,
      ownerOperator: attribution.operator,
      ownerDeviceId: attribution.deviceId,
      ownerDeviceLabel: attribution.deviceLabel,
      label: labelForDraft(payload),
      step,
      payload: draftPayloadJson(payload),
    },
  });

  return jsonResponse(serializeDraft(draft), undefined, 201);
}

export async function getDraft({ context, auth }: ServiceEnv<{ draftId: string }>): Promise<Response> {
const { user } = auth;
  const { draftId } = await context.params;
  return jsonResponse(serializeDraft(await loadOwnDraft(draftId, user.id)));
}

export async function saveDraft({ request, context, auth }: ServiceEnv<{ draftId: string }>): Promise<Response> {
const { user } = auth;
  const { draftId } = await context.params;
  const attribution = resolveAttribution(request);

  const body = await request.json().catch(() => undefined);
  const payload = parseDraftPayload(
    (body as { payload?: unknown } | undefined)?.payload,
  );
  if (isDraftPayloadEmpty(payload)) {
    throw conflict(
      "Draf masih kosong. Hapus draf bila memang tidak jadi dipakai.",
    );
  }
  const step = parseDraftStep((body as { step?: unknown } | undefined)?.step);
  const version = parseDraftVersion(
    (body as { version?: unknown } | undefined)?.version,
  );

  const result = await prisma.batchDraft.updateMany({
    where: { id: draftId, ownerId: user.id, status: "OPEN", version },
    data: {
      payload: draftPayloadJson(payload),
      step,
      label: labelForDraft(payload),
      version: { increment: 1 },
      ownerOperator: attribution.operator,
      ownerDeviceId: attribution.deviceId,
      ownerDeviceLabel: attribution.deviceLabel,
    },
  });

  if (result.count === 0) {
    const current = await loadOwnDraft(draftId, user.id);
    if (current.status !== "OPEN") {
      throw conflict(
        "Draf ini sudah dipakai atau dihapus, jadi tidak bisa diperbarui lagi.",
      );
    }
    throw new HttpError(
      409,
      "DRAFT_VERSION_CONFLICT",
      "Draf sudah diperbarui di perangkat lain. Muat versi terbaru sebelum menyimpan lagi.",
      [
        {
          version: current.version,
          updatedAt: current.updatedAt.toISOString(),
          ownerOperator: current.ownerOperator,
          ownerDevice: current.ownerDeviceLabel,
        },
      ],
    );
  }

  const fresh = await prisma.batchDraft.findUniqueOrThrow({
    where: { id: draftId },
  });
  return jsonResponse(serializeDraft(fresh));
}

export async function deleteDraft({ context, auth }: ServiceEnv<{ draftId: string }>): Promise<Response> {
const { user } = auth;
  const { draftId } = await context.params;

  const draft = await loadOwnDraft(draftId, user.id);
  if (draft.status === "OPEN") {
    await prisma.batchDraft.update({
      where: { id: draftId },
      data: { status: "DISCARDED", version: { increment: 1 } },
    });
    await removeDraftPhotos(draftId);
  }
  return jsonResponse({ discarded: true, draftId });
}

export async function consumeDraft({ request, context, auth }: ServiceEnv<{ draftId: string }>): Promise<Response> {
const { user } = auth;
  const { draftId } = await context.params;

  const body = await request.json().catch(() => undefined);
  const batchId = (body as { batchId?: unknown } | undefined)?.batchId;
  if (typeof batchId !== "string" || batchId.trim() === "") {
    throw validationError('Field "batchId" wajib diisi');
  }

  const draft = await prisma.batchDraft.findUnique({
    where: { id: draftId },
  });
  if (!draft || draft.ownerId !== user.id) {
    throw notFound(`Draft "${draftId}" not found`);
  }
  const batch = await prisma.collectionBatch.findUnique({
    where: { batchId },
    select: { batchId: true },
  });
  if (!batch) throw notFound(`Batch "${batchId}" not found`);

  if (draft.status === "OPEN") {
    const updated = await prisma.batchDraft.update({
      where: { id: draftId },
      data: {
        status: "CONSUMED",
        consumedBatchId: batchId,
        version: { increment: 1 },
      },
    });
    return jsonResponse(serializeDraft(updated));
  }

  return jsonResponse(serializeDraft(draft));
}
