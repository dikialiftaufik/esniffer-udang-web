import {
  errorResponse,
  getRequestId,
  jsonResponse,
} from "../../../../../server/api/response.ts";
import {
  extractToken,
  verifyCsrfAndOrigin,
} from "../../../../../server/auth/guard.ts";
import {
  buildClearSessionCookie,
  revokeSession,
} from "../../../../../server/auth/session.ts";

export async function POST(request: Request): Promise<Response> {
  const requestId = getRequestId(request);

  try {
    verifyCsrfAndOrigin(request);

    const rawToken = extractToken(request);
    if (rawToken) {
      await revokeSession(rawToken);
    }

    return jsonResponse({ success: true }, undefined, 200, {
      "Set-Cookie": buildClearSessionCookie(),
    });
  } catch (err) {
    return errorResponse(err, requestId, request);
  }
}
