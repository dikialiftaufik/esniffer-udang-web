import { withRoute } from "../../../../../server/http/handler.ts";
import { getSession } from "../../../../../server/auth/routes/session.ts";

export const GET = withRoute<Record<string, never>>({  }, (env) => getSession(env));
