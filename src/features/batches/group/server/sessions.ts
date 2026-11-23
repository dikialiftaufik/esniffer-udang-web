import { createGroupSession } from "../../server/sessions.ts";
import { jsonResponse } from "../../../../server/http/response.ts";
import { resolveAttribution } from "../../../../server/auth/attribution.ts";
import type { ServiceEnv } from "../../../../server/http/handler.ts";

export async function createSession({ request, context }: ServiceEnv<{ groupId: string }>): Promise<Response> {
  const { groupId } = await context.params;
  const attribution = resolveAttribution(request);
  const result = await createGroupSession(
    groupId,
    () => request.json(),
    attribution,
  );
  return jsonResponse(result.data, result.meta, 201);
}
