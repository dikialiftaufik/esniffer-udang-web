import { withRoute } from "../../../../../server/http/handler.ts";
import { updateOperator } from "../../../../../server/auth/routes/operator.ts";

export const PATCH = withRoute<Record<string, never>>({ csrf: true, roles: ["VIEWER", "ADMIN"] }, (env) => updateOperator(env));
