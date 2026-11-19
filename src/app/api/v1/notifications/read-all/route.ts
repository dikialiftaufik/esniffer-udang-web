import {
  errorResponse,
  getRequestId,
  jsonResponse,
} from "../../../../../server/api/response.ts";
import {
  requireAuth,
  verifyCsrfAndOrigin,
} from "../../../../../server/auth/guard.ts";
import { prisma } from "../../../../../server/db/client.ts";

/**
 * Tandai semua notifikasi milik user login sebagai sudah dibaca (butir 9,
 * lapisan API). Mengembalikan jumlah baris yang baru ditandai.
 */
export async function PATCH(request: Request): Promise<Response> {
  const requestId = getRequestId(request);

  try {
    verifyCsrfAndOrigin(request);
    const auth = await requireAuth(request, ["VIEWER", "ADMIN"]);
    const result = await prisma.notification.updateMany({
      where: { userId: auth.user.id, readAt: null },
      data: { readAt: new Date() },
    });
    return jsonResponse({ updated: result.count });
  } catch (err) {
    return errorResponse(err, requestId, request);
  }
}
