import { createGroupSession } from "../../../../../../features/batches/server/sessions.ts";
import {
  errorResponse,
  getRequestId,
  jsonResponse,
} from "../../../../../../server/api/response.ts";
import { resolveAttribution } from "../../../../../../server/auth/attribution.ts";
import {
  requireAuth,
  verifyCsrfAndOrigin,
} from "../../../../../../server/auth/guard.ts";

export async function POST(
  request: Request,
  context: { params: Promise<{ groupId: string }> },
): Promise<Response> {
  const requestId = getRequestId(request);
  try {
    verifyCsrfAndOrigin(request);
    await requireAuth(request, ["ADMIN"]);
    const { groupId } = await context.params;
    const attribution = resolveAttribution(request);
    const result = await createGroupSession(
      groupId,
      () => request.json(),
      attribution,
    );
    return jsonResponse(result.data, result.meta, 201);
  } catch (error) {
    return errorResponse(error, requestId, request);
  }
}
