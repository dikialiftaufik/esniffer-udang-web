import { withRoute } from "../../../../../../server/http/handler.ts";
import { exportSession } from "../../../../../../features/batches/session/server/export.ts";

export const GET = withRoute<{ sessionId: string }>({ roles: ["VIEWER", "ADMIN"] }, (env) => exportSession(env));
