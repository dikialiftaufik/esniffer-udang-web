import { withRoute } from "../../../../../../server/http/handler.ts";
import { listSessionReadings } from "../../../../../../features/batches/session/server/sessions.ts";

export const GET = withRoute<{ sessionId: string }>({ roles: ["VIEWER", "ADMIN"] }, (env) => listSessionReadings(env));
