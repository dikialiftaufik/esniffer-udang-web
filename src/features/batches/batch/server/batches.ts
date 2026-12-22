import { parseBuyerFields, type BuyerFields } from "../../server/buyer-fields.ts";
import { parseBatchFields, serializeBatch } from "../../server/dataset.ts";
import { derivedFromRows, parseShrimpRows, toShrimpCreate } from "../../server/shrimp-measurements.ts";
import { assertGroupsFitPurchase, createBatchGroups, parseBatchGrouping } from "../../server/groups.ts";
import { conflict, validationError } from "../../../../server/http/errors.ts";
import { jsonResponse } from "../../../../server/http/response.ts";
import { parseIntMinimum, parseLimit } from "../../../../server/http/validation.ts";
import { resolveAttribution } from "../../../../server/auth/attribution.ts";
import { prisma } from "../../../../server/db/client.ts";
import { buildBatchId, wibDateStamp } from "../../../../shared/dataset/dataset.ts";
import type { ServiceEnv } from "../../../../server/http/handler.ts";
import { getBatchList } from "./batch-list.ts";
import { deleteBatch, parseBatchIds, type BatchDeleteResult } from "../../server/batches.ts";

export async function listBatches({ request }: ServiceEnv<Record<string, never>>): Promise<Response> {
  const url = new URL(request.url);
  // `?page=` = daftar berhalaman untuk halaman Kelompok; tanpa itu perilaku lama.
  if (url.searchParams.has("page")) return getBatchList(url.searchParams);
  const limit = parseLimit(url.searchParams.get("limit"), 50, 100);
  const lockedParam = url.searchParams.get("locked");

  let where: { lockedAt?: { not: null } | null } = {};
  if (lockedParam === "true") {
    where = { lockedAt: { not: null } };
  } else if (lockedParam === "false") {
    where = { lockedAt: null };
  } else if (lockedParam !== null) {
    throw validationError('Query param "locked" must be "true" or "false"');
  }

  const batches = await prisma.collectionBatch.findMany({
    where,
    take: limit,
    orderBy: { createdAt: "desc" },
  });

  return jsonResponse(batches.map((b) => serializeBatch(b)), {
    count: batches.length,
    limit,
  });
}

export async function createBatch({ request, auth }: ServiceEnv<Record<string, never>>): Promise<Response> {
  // Akun dipakai bergantian beberapa operator: label operator perangkat ini
  // ikut disimpan, karena operatorId selalu menunjuk akun bersama.
  const attribution = resolveAttribution(request);

  const body = await request.json();
  // Satu sumber kebenaran parsing/gerbang: dipakai juga oleh PATCH
  // /api/v1/batches/[batchId] (form edit semua bagian di halaman detail).
  const rows =
    body?.shrimpMeasurements === undefined
      ? null
      : parseShrimpRows(body.shrimpMeasurements, parseIntMinimum(body.shrimpCount, "shrimpCount", 1));
  const derived = rows ? derivedFromRows(rows) : null;
  const fields = {
    ...parseBatchFields({ ...body, ...derived?.fields }),
    ...(parseBuyerFields(body ?? {}) as BuyerFields),
  };
  const grouping =
    body?.grouping === undefined
      ? undefined
      : parseBatchGrouping(
          derived ? { ...body.grouping, visualCheck: derived.visualCheck } : body.grouping,
        );
  if (grouping) assertGroupsFitPurchase(fields.shrimpCount, [grouping.roomTempCount, grouping.coldCount]);
  // Foto selalu mulai kosong dan diisi lewat upload (tabel batch_photos).

  // Auto batch_id server-side; retry naik bila balapan request bersamaan.
  let batch = null;
  let lastError: unknown = null;
  for (let attempt = 1; attempt <= 5; attempt += 1) {
    // Prefix harus zona WIB sama seperti buildBatchId; memakai tanggal UTC
    // membuat hitungan sekuens salah pada 00:00–06:59 UTC (= pagi WIB).
    const prefix = `BT-${wibDateStamp(fields.procuredAtUtc)}`;
    const existing = await prisma.collectionBatch.count({
      where: { batchId: { startsWith: prefix } },
    });
    const batchId = buildBatchId(fields.procuredAtUtc, existing + attempt);
    try {
      batch = await prisma.$transaction(async (tx) => {
        const created = await tx.collectionBatch.create({
          data: {
            batchId,
            ...fields,
            operatorId: auth.user.id,
            operatorLabel: attribution.operator,
            createdByDevice: attribution.deviceLabel,
          },
        });
        if (rows) await tx.batchShrimpMeasurement.createMany({ data: toShrimpCreate(batchId, rows) });
        if (grouping) await createBatchGroups(tx, batchId, grouping);
        return created;
      });
      lastError = null;
      break;
    } catch (err) {
      if ((err as { code?: string }).code === "P2002") {
        lastError = err;
        continue;
      }
      throw err;
    }
  }
  if (!batch) {
    throw conflict(
      `Gagal membuat batch_id unik setelah 5 percobaan: ${String(lastError)}`,
    );
  }

  return jsonResponse(serializeBatch(batch, { includeEmail: true }), undefined, 201);
}

export async function bulkDeleteBatches({ request }: ServiceEnv<Record<string, never>>): Promise<Response> {
  const body = await request.json();
  const batchIds = parseBatchIds(body?.batchIds);
  const force = body?.force === true;

  const results: BatchDeleteResult[] = [];
  for (const batchId of batchIds) {
    results.push(await deleteBatch(batchId, force));
  }

  const deleted = results.filter((r) => r.deleted).length;
  return jsonResponse(results, {
    total: results.length,
    deleted,
    failed: results.length - deleted,
  });
}
