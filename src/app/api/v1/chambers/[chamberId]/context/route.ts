import { withRoute } from "../../../../../../server/http/handler.ts";
import { getChamberContext } from "../../../../../../features/chambers/monitoring/server/context.ts";

export const GET = withRoute<{ chamberId: string }>({ roles: ["VIEWER", "ADMIN"] }, (env) => getChamberContext(env));
