import { withRoute } from "../../../../../../server/http/handler.ts";
import { createSession } from "../../../../../../features/batches/group/server/sessions.ts";

export const POST = withRoute<{ groupId: string }>({ csrf: true, roles: ["ADMIN"] }, (env) => createSession(env));
