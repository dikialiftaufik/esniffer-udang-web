import { publicRoute } from "../../../../../server/http/handler.ts";
import { login } from "../../../../../server/auth/routes/login.ts";

export const POST = publicRoute<Record<string, never>>((env) => login(env));
