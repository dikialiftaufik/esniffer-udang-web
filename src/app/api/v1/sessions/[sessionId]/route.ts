import { withRoute } from "../../../../../server/http/handler.ts";
import { updateSession, deleteSession } from "../../../../../features/batches/session/server/sessions.ts";

export const PATCH = withRoute<{ sessionId: string }>({ csrf: true, roles: ["ADMIN"] }, (env) => updateSession(env));

export const DELETE = withRoute<{ sessionId: string }>({ csrf: true, roles: ["ADMIN"] }, (env) => deleteSession(env));
