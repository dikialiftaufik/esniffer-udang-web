import { withRoute } from "../../../../../../server/http/handler.ts";
import { reopenSession } from "../../../../../../features/batches/session/server/sessions.ts";

export const POST = withRoute<{ sessionId: string }>({ csrf: true, roles: ["ADMIN"] }, (env) => reopenSession(env));
