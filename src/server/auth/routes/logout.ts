import { jsonResponse } from "../../http/response.ts";
import { extractToken } from "../guard.ts";
import { buildClearSessionCookie, revokeSession } from "../session.ts";
import type { PublicServiceEnv } from "../../http/handler.ts";

export async function logout({ request }: PublicServiceEnv<Record<string, never>>): Promise<Response> {
  const rawToken = extractToken(request);
  if (rawToken) {
    await revokeSession(rawToken);
  }

  return jsonResponse({ success: true }, undefined, 200, {
    "Set-Cookie": buildClearSessionCookie(),
  });
}
