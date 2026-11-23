import { withRoute } from "../../../../../../server/http/handler.ts";
import { revokeDeviceSession } from "../../../../../../server/auth/routes/devices.ts";

export const DELETE = withRoute<{ sessionId: string }>({ csrf: true, roles: ["VIEWER", "ADMIN"] }, (env) => revokeDeviceSession(env));
