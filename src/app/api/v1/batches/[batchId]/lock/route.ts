import { serializeBatch } from "../../../../../../features/batches/server/dataset.ts";
import { lockEditableBatch } from "../../../../../../features/batches/server/groups.ts";
import {
  conflict,
  notFound,
  validationError,
} from "../../../../../../server/api/errors.ts";
import {
  errorResponse,
  getRequestId,
  jsonResponse,
} from "../../../../../../server/api/response.ts";
import {
  requireAuth,
  verifyCsrfAndOrigin,
} from "../../../../../../server/auth/guard.ts";
import { prisma } from "../../../../../../server/db/client.ts";

/**
 * Mengunci batch: immutable permanen + audit locked_at.
 * Syarat: minimal 1 sesi dan tidak ada sesi OPEN/INCOMPLETE.
 */
export async function POST(
  request: Request,
  context: { params: Promise<{ batchId: string }> },
): Promise<Response> {
  const requestId = getRequestId(request);

  try {
    verifyCsrfAndOrigin(request);
    await requireAuth(request, ["ADMIN"]);
    const { batchId } = await context.params;

    const locked = await prisma.$transaction(async (tx) => {
      await lockEditableBatch(tx, batchId);
      const batch = await tx.collectionBatch.findUnique({
        where: { batchId },
        include: { sessions: { select: { status: true } } },
      });
      if (!batch) {
        throw notFound(`Batch "${batchId}" not found`);
      }
      if (batch.lockedAt) {
        throw conflict(`Batch "${batchId}" sudah terkunci`);
      }
      if (batch.sessions.length === 0) {
        throw validationError(
          `Batch "${batchId}" belum memiliki sesi dan tidak bisa dikunci`,
        );
      }
      const photoCount = await tx.batchPhoto.count({ where: { batchId } });
      if (photoCount === 0) {
        throw validationError(
          `Batch "${batchId}" belum memiliki foto; upload minimal 1 foto dulu`,
        );
      }
      const openCount = batch.sessions.filter(
        (s) => s.status === "OPEN" || s.status === "INCOMPLETE",
      ).length;
      if (openCount > 0) {
        throw validationError(
          `Batch "${batchId}" masih memiliki ${openCount} sesi belum selesai; complete semua sesi dulu`,
        );
      }

      return tx.collectionBatch.update({
        where: { batchId },
        data: { lockedAt: new Date() },
      });
    });

    return jsonResponse(serializeBatch(locked));
  } catch (err) {
    return errorResponse(err, requestId, request);
  }
}
