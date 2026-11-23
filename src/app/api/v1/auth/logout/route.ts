import { publicRouteWithCsrf } from "../../../../../server/http/handler.ts";
import { logout } from "../../../../../server/auth/routes/logout.ts";

export const POST = publicRouteWithCsrf<Record<string, never>>((env) => logout(env));
