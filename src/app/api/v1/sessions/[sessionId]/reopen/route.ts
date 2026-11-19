import { serializeSession } from "../../../../../../features/batches/server/dataset.ts";
import { lockEditableBatch } from "../../../../../../features/batches/server/groups.ts";
import { assertSessionWindow } from "../../../../../../features/batches/server/session-window.ts";
import { conflict, notFound } from "../../../../../../server/api/errors.ts";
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
 * Membuka kembali sesi INCOMPLETE (selesai tanpa data tertaut) menjadi OPEN
 * agar pengukuran bisa diulang dengan session_id yang sama. Sesi COMPLETE
 * tidak bisa dibuka kembali; sesi OPEN tidak perlu dibuka.
 */
export async function POST(
  request: Request,
  context: { params: Promise<{ sessionId: string }> },
): Promise<Response> {
  const requestId = getRequestId(request);

  try {
    verifyCsrfAndOrigin(request);
    await requireAuth(request, ["ADMIN"]);
    const { sessionId } = await context.params;

    const session = await prisma.measurementSession.findUnique({
      where: { sessionId },
      include: { batch: true },
    });
    if (!session) {
      throw notFound(`Session "${sessionId}" not found`);
    }
    if (session.batch.lockedAt) {
      throw conflict(
        `Batch "${session.batchId}" sudah terkunci dan tidak bisa diubah`,
      );
    }
    if (session.status !== "INCOMPLETE") {
      throw conflict(
        `Hanya sesi INCOMPLETE yang bisa dibuka ulang (status saat ini: ${session.status.toLowerCase()})`,
      );
    }

    const reopened = await prisma.$transaction(async (tx) => {
      await lockEditableBatch(tx, session.batchId);
      if (session.chamberId)
        await assertSessionWindow(tx, {
          chamberId: session.chamberId,
          startedAtUtc: session.startedAtUtc,
          endedAtUtc: new Date(
            session.startedAtUtc.getTime() +
              (session.durationSeconds ?? 900) * 1000,
          ),
          excludeId: session.id,
        });
      return tx.measurementSession.update({
        where: { sessionId },
        data: { status: "OPEN", endedAtUtc: null, cleaningDone: false },
      });
    });
    return jsonResponse(serializeSession(reopened));
  } catch (err) {
    return errorResponse(err, requestId, request);
  }
}
