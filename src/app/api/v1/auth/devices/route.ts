import { withRoute } from "../../../../../server/http/handler.ts";
import { listDeviceSessions } from "../../../../../server/auth/routes/devices.ts";

export const GET = withRoute<Record<string, never>>({ roles: ["VIEWER", "ADMIN"] }, (env) => listDeviceSessions(env));
