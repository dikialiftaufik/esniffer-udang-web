import {
  errorResponse,
  getRequestId,
  jsonResponse,
} from "../../../../../server/api/response.ts";
import { requireAuth } from "../../../../../server/auth/guard.ts";
import { prisma } from "../../../../../server/db/client.ts";

/**
 * Jumlah notifikasi belum dibaca milik user login (butir 9, lapisan API).
 * Dipanggil lonceng di header; angka 0 memunculkan kondisi kosong.
 */
export async function GET(request: Request): Promise<Response> {
  const requestId = getRequestId(request);

  try {
    const auth = await requireAuth(request, ["VIEWER", "ADMIN"]);
    const count = await prisma.notification.count({
      where: { userId: auth.user.id, readAt: null },
    });
    return jsonResponse({ count });
  } catch (err) {
    return errorResponse(err, requestId, request);
  }
}
