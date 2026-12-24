import { randomUUID } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { sniffImageType } from "../../photo/server/photos.ts";
import { conflict, notFound, payloadTooLarge, validationError } from "../../../../server/http/errors.ts";
import { jsonResponse } from "../../../../server/http/response.ts";
import { prisma } from "../../../../server/db/client.ts";
import { PHOTO_MAX_BYTES } from "../../../../shared/dataset/dataset.ts";
import { DRAFT_MAX_PHOTOS } from "../../../../shared/dataset/batch-draft.ts";
import type { ServiceEnv } from "../../../../server/http/handler.ts";

/**
 * Berkas foto draf. Disimpan di volume unggahan yang sama dengan foto batch,
 * di folder `drafts/` yang ditolak route `/uploads` — hanya pemilik draf yang
 * membacanya, lewat API ini.
 */

const absolute = (url: string) => path.join(process.cwd(), "public", url);

async function ownDraft(draftId: string, ownerId: string) {
  const draft = await prisma.batchDraft.findUnique({ where: { id: draftId } });
  if (!draft || draft.ownerId !== ownerId) throw notFound(`Draft "${draftId}" not found`);
  return draft;
}

async function ownPhoto(draftId: string, photoId: string, ownerId: string) {
  await ownDraft(draftId, ownerId);
  const photo = await prisma.batchDraftPhoto.findFirst({ where: { id: photoId, draftId } });
  if (!photo) throw notFound(`Foto draf "${photoId}" not found`);
  return photo;
}

/** Membuang semua berkas dan baris foto milik satu draf. */
export async function removeDraftPhotos(draftId: string): Promise<void> {
  await prisma.batchDraftPhoto.deleteMany({ where: { draftId } });
  await rm(absolute(`uploads/drafts/${draftId}`), { recursive: true, force: true });
}

export async function addDraftPhoto({ request, context, auth }: ServiceEnv<{ draftId: string }>): Promise<Response> {
  const { draftId } = await context.params;
  const draft = await ownDraft(draftId, auth.user.id);
  if (draft.status !== "OPEN") {
    throw conflict("Draf ini sudah dipakai atau dihapus, jadi tidak bisa diperbarui lagi.");
  }

  const file = (await request.formData().catch(() => null))?.get("photo");
  if (!(file instanceof File)) {
    throw validationError('Body harus multipart/form-data dengan field "photo"');
  }
  if (file.size === 0) throw validationError(`File "${file.name}" kosong`);
  if (file.size > PHOTO_MAX_BYTES) {
    throw payloadTooLarge(`File "${file.name}" melebihi batas pengaman server.`);
  }
  const extension = sniffImageType(new Uint8Array(await file.slice(0, 4).arrayBuffer()));
  if (!extension) throw validationError(`File "${file.name}" harus jpg, jpeg, atau png`);
  if ((await prisma.batchDraftPhoto.count({ where: { draftId } })) >= DRAFT_MAX_PHOTOS) {
    throw conflict(`Satu draf menyimpan paling banyak ${DRAFT_MAX_PHOTOS} foto.`);
  }

  const url = `uploads/drafts/${draftId}/${randomUUID()}${extension}`;
  try {
    await mkdir(path.dirname(absolute(url)), { recursive: true });
    await writeFile(absolute(url), Buffer.from(await file.arrayBuffer()));
    const photo = await prisma.batchDraftPhoto.create({
      data: { draftId, url, name: file.name.slice(-160) },
    });
    return jsonResponse({ id: photo.id, name: photo.name }, undefined, 201);
  } catch (err) {
    await rm(absolute(url), { force: true }).catch(() => {});
    throw err;
  }
}

export async function getDraftPhoto({ context, auth }: ServiceEnv<{ draftId: string; photoId: string }>): Promise<Response> {
  const { draftId, photoId } = await context.params;
  const photo = await ownPhoto(draftId, photoId, auth.user.id);
  const bytes = await readFile(absolute(photo.url)).catch(() => null);
  if (!bytes) throw notFound(`Foto draf "${photoId}" not found`);
  return new Response(bytes, {
    headers: {
      "Content-Type": photo.url.endsWith(".png") ? "image/png" : "image/jpeg",
      "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(photo.name)}`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

export async function deleteDraftPhoto({ context, auth }: ServiceEnv<{ draftId: string; photoId: string }>): Promise<Response> {
  const { draftId, photoId } = await context.params;
  const photo = await ownPhoto(draftId, photoId, auth.user.id);
  await prisma.batchDraftPhoto.delete({ where: { id: photo.id } });
  await rm(absolute(photo.url), { force: true });
  return jsonResponse({ deleted: true, photoId });
}
