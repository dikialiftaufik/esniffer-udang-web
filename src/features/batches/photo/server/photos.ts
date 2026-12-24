import { randomUUID } from "node:crypto";
import { mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { parsePhotoCaption } from "../../server/dataset.ts";
import { lockBatchRow } from "../../server/groups.ts";
import { notFound, payloadTooLarge, validationError } from "../../../../server/http/errors.ts";
import { jsonResponse } from "../../../../server/http/response.ts";
import { prisma } from "../../../../server/db/client.ts";
import { logger } from "../../../../server/logging/logger.ts";
import {
  hasStorageSuffix,
  JOURNEY_SUFFIX_MESSAGE,
  PHOTO_MAX_BYTES,
  PHOTO_MAX_FILES_PER_REQUEST,
} from "../../../../shared/dataset/dataset.ts";
import type { ServiceEnv } from "../../../../server/http/handler.ts";

/** Ekstensi dari isi berkas; MIME dan nama kiriman klien tidak dipercaya. */
export function sniffImageType(bytes: Uint8Array): ".jpg" | ".png" | null {
  const startsWith = (...magic: number[]) => magic.every((byte, i) => bytes[i] === byte);
  if (startsWith(0xff, 0xd8, 0xff)) return ".jpg";
  if (startsWith(0x89, 0x50, 0x4e, 0x47)) return ".png";
  return null;
}

function buildFileName(
  batchId: string,
  index: number,
  extension: string,
): string {
  return `${batchId}_${randomUUID()}_${index}${extension}`;
}

export interface BatchPhotoItem {
  url: string;
  caption: string;
  groupId: string | null;
  sessionId: string | null;
}

async function listPhotos(batchId: string): Promise<BatchPhotoItem[]> {
  const rows = await prisma.batchPhoto.findMany({
    where: { batchId },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    select: { url: true, caption: true, groupId: true, sessionId: true },
  });
  return rows.map((r) => ({
    url: r.url,
    caption: r.caption,
    groupId: r.groupId,
    sessionId: r.sessionId,
  }));
}

function assertOwnedUrl(url: unknown, prefix: string, batchId: string): string {
  if (
    typeof url !== "string" ||
    !url.startsWith(prefix) ||
    url.includes("..")
  ) {
    throw validationError(
      `Path foto tidak valid atau bukan milik batch "${batchId}": ${String(url).slice(0, 80)}`,
    );
  }
  return url;
}

export async function addBatchPhotos({ request, context }: ServiceEnv<{ batchId: string }>): Promise<Response> {
  const { batchId } = await context.params;

  const batch = await prisma.collectionBatch.findUnique({
    where: { batchId },
  });
  if (!batch) {
    throw notFound(`Batch "${batchId}" not found`);
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    throw validationError(
      'Body harus multipart/form-data dengan field "photos"',
    );
  }
  const files = form
    .getAll("photos")
    .filter((v): v is File => v instanceof File);
  if (files.length === 0) {
    throw validationError(
      'Field "photos" wajib berisi minimal 1 file jpg/png',
    );
  }
  if (files.length > PHOTO_MAX_FILES_PER_REQUEST) {
    throw validationError(`Satu unggahan paling banyak ${PHOTO_MAX_FILES_PER_REQUEST} foto.`);
  }
  const captionsRaw = form.get("captions");
  let captions: unknown = [];
  if (typeof captionsRaw === "string" && captionsRaw !== "") {
    try {
      captions = JSON.parse(captionsRaw);
    } catch {
      throw validationError(
        'Field "captions" harus array JSON string sejajar file "photos"',
      );
    }
  }
  if (!Array.isArray(captions) || captions.length !== files.length) {
    throw validationError(
      'Field "captions" wajib array sejumlah file foto (satu keterangan per foto)',
    );
  }
  const parsedCaptions = captions.map((c, i) => parsePhotoCaption(c, i));

  // Revisi putaran 2 butir 2: foto boleh dipasangkan ke satu grup tertentu
  // (foto pengelompokan di step wizard) lewat field "groupId" opsional.
  const groupIdRaw = form.get("groupId");
  let groupId: string | null = null;
  if (typeof groupIdRaw === "string" && groupIdRaw.trim() !== "") {
    const group = await prisma.sampleGroup.findFirst({
      where: { groupId: groupIdRaw.trim(), batchId },
      select: { groupId: true },
    });
    if (!group) {
      throw notFound(
        `Grup "${groupIdRaw.trim()}" tidak ada di batch "${batchId}"`,
      );
    }
    groupId = group.groupId;
  }

  // Revisi tabel riwayat dinamis: foto per tahap menempel ke satu sesi
  // lewat field "sessionId" opsional. Sesi wajib milik batch ini.
  const sessionIdRaw = form.get("sessionId");
  let sessionId: string | null = null;
  if (typeof sessionIdRaw === "string" && sessionIdRaw.trim() !== "") {
    const session = await prisma.measurementSession.findFirst({
      where: { sessionId: sessionIdRaw.trim(), batchId },
      select: { sessionId: true, groupId: true },
    });
    if (!session) {
      throw notFound(
        `Sesi "${sessionIdRaw.trim()}" tidak ada di batch "${batchId}"`,
      );
    }
    if (groupId !== null && groupId !== session.groupId) {
      throw validationError(`Sesi "${session.sessionId}" bukan milik grup "${groupId}".`);
    }
    sessionId = session.sessionId;
    groupId = session.groupId;
  }

  if (groupId === null && sessionId === null && parsedCaptions.some(hasStorageSuffix)) {
    throw validationError(JOURNEY_SUFFIX_MESSAGE);
  }

  // Offset penomoran file agar tidak tabrakan dengan foto yang sudah ada.
  const existing = await prisma.batchPhoto.count({ where: { batchId } });
  const extensions: string[] = [];
  for (const file of files) {
    if (file.size === 0) {
      throw validationError(`File "${file.name}" kosong`);
    }
    if (file.size > PHOTO_MAX_BYTES) {
      const limitMb = Math.round(PHOTO_MAX_BYTES / (1024 * 1024));
      throw payloadTooLarge(
        `File "${file.name}" melebihi batas pengaman ${limitMb} MB. Perkecil foto atau naikkan PHOTO_MAX_BYTES di shared/dataset/dataset.ts.`,
      );
    }
    const extension = sniffImageType(new Uint8Array(await file.slice(0, 4).arrayBuffer()));
    if (!extension) {
      throw validationError(`File "${file.name}" harus jpg, jpeg, atau png`);
    }
    extensions.push(extension);
  }

  const dir = path.join(process.cwd(), "public", "uploads", batchId);
  const rows: Array<{
    batchId: string;
    url: string;
    caption: string;
    sortOrder: number;
    groupId: string | null;
    sessionId: string | null;
  }> = [];
  // Tulis berkas dan baris dalam satu `try`: gagal di mana pun, tidak ada yang tertinggal.
  try {
    await mkdir(dir, { recursive: true });
    for (let i = 0; i < files.length; i += 1) {
      const fileName = buildFileName(batchId, existing + i, extensions[i]);
      // Didaftarkan sebelum ditulis supaya berkas yang terpotong ikut dihapus.
      rows.push({
        batchId,
        url: `uploads/${batchId}/${fileName}`,
        caption: parsedCaptions[i],
        sortOrder: existing + i,
        groupId,
        sessionId,
      });
      await writeFile(path.join(dir, fileName), Buffer.from(await files[i].arrayBuffer()));
    }
    await prisma.$transaction(async (tx) => {
      await lockBatchRow(tx, batchId);
      await tx.batchPhoto.createMany({ data: rows });
    });
  } catch (err) {
    await Promise.all(
      rows.map((row) =>
        // Gagal bersih-bersih tidak boleh menutupi galat aslinya.
        rm(path.join(process.cwd(), "public", row.url), { force: true }).catch(() => {}),
      ),
    );
    throw err;
  }

  return jsonResponse(
    { batchId, photos: await listPhotos(batchId) },
    undefined,
    201,
  );
}

export async function updateBatchPhoto({ request, context }: ServiceEnv<{ batchId: string }>): Promise<Response> {
  const { batchId } = await context.params;

  const batch = await prisma.collectionBatch.findUnique({
    where: { batchId },
  });
  if (!batch) {
    throw notFound(`Batch "${batchId}" not found`);
  }

  const body = await request.json().catch(() => ({}));
  const items = body?.photos;
  if (!Array.isArray(items) || items.length === 0) {
    throw validationError(
      'Field "photos" harus array berisi minimal 1 { url, caption }',
    );
  }
  const prefix = `uploads/${batchId}/`;
  const owned = await prisma.batchPhoto.findMany({
    where: { batchId },
    select: { url: true, caption: true, groupId: true, sessionId: true },
  });
  const ownedByUrl = new Map(owned.map((r) => [r.url, r]));
  const updates = items.map((item: unknown, i: number) => {
    const record = (item ?? {}) as { url?: unknown; caption?: unknown };
    const url = assertOwnedUrl(record.url, prefix, batchId);
    const photo = ownedByUrl.get(url);
    if (!photo) {
      throw notFound(`Foto tidak terdaftar di batch "${batchId}": ${url}`);
    }
    const caption = parsePhotoCaption(record.caption, i);
    // Foto lama yang sudah berakhiran -sr/-sd (pengujian tanpa grup) tetap bisa disunting.
    const journey = !photo.groupId && !photo.sessionId && !hasStorageSuffix(photo.caption ?? "");
    if (journey && hasStorageSuffix(caption)) throw validationError(JOURNEY_SUFFIX_MESSAGE);
    return { url, caption };
  });

  await prisma.$transaction(async (tx) => {
    await lockBatchRow(tx, batchId);
    for (const update of updates)
      await tx.batchPhoto.update({
        where: { batchId_url: { batchId, url: update.url } },
        data: { caption: update.caption },
      });
  });

  return jsonResponse({ batchId, photos: await listPhotos(batchId) });
}

export async function deleteBatchPhoto({ request, context }: ServiceEnv<{ batchId: string }>): Promise<Response> {
  const { batchId } = await context.params;

  const batch = await prisma.collectionBatch.findUnique({
    where: { batchId },
  });
  if (!batch) {
    throw notFound(`Batch "${batchId}" not found`);
  }

  const body = await request.json().catch(() => ({}));
  const urls = body?.photoUrls;
  if (!Array.isArray(urls) || urls.length === 0) {
    throw validationError(
      'Field "photoUrls" harus array berisi minimal 1 path foto',
    );
  }
  const prefix = `uploads/${batchId}/`;
  const targets = [
    ...new Set(urls.map((u) => assertOwnedUrl(u, prefix, batchId))),
  ];
  const owned = await prisma.batchPhoto.findMany({
    where: { batchId, url: { in: targets } },
    select: { url: true },
  });
  const ownedUrls = new Set(owned.map((r) => r.url));
  const missing = targets.filter((u) => !ownedUrls.has(u));
  if (missing.length > 0) {
    throw notFound(
      `Foto tidak terdaftar di batch "${batchId}": ${missing[0]}`,
    );
  }

  await prisma.$transaction(async (tx) => {
    await lockBatchRow(tx, batchId);
    await tx.batchPhoto.deleteMany({
      where: { batchId, url: { in: targets } },
    });
  });
  for (const u of targets) {
    try {
      await rm(path.join(process.cwd(), "public", u), { force: true });
    } catch (err) {
      logger.warn({
        service: "web",
        operation: "batch_photo_delete",
        outcome: "warning",
        message: err instanceof Error ? err.message : String(err),
      });
    }
  }

  return jsonResponse({ batchId, photos: await listPhotos(batchId) });
}
