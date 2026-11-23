import { randomUUID } from "node:crypto";
import { jsonResponse } from "../../http/response.ts";
import { buildDeviceCookie, resolveAttribution } from "../attribution.ts";
import { generateCsrfToken } from "../session.ts";
import type { ServiceEnv } from "../../http/handler.ts";

export async function getSession({ request, auth }: ServiceEnv<Record<string, never>>): Promise<Response> {
const { user, session } = auth;
  const attribution = resolveAttribution(request);
  const deviceId = session.deviceId ?? attribution.deviceId ?? randomUUID();

  const cookies = new Headers();
  if (attribution.deviceId !== deviceId) {
    cookies.append("Set-Cookie", buildDeviceCookie(deviceId));
  }

  return jsonResponse(
    {
      user: {
        id: user.id,
        email: user.email,
        role: user.role,
      },
      csrfToken: generateCsrfToken(session.tokenHash, true),
      expiresAt: session.expiresAt.toISOString(),
      sessionId: session.id,
      device: {
        id: deviceId,
        label: session.deviceLabel ?? attribution.deviceLabel,
      },
      operator: session.operatorName ?? attribution.operator,
    },
    undefined,
    200,
    cookies,
  );
}
