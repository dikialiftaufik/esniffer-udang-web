import { withRoute } from "../../../../../../server/http/handler.ts";
import { getChamberSummary } from "../../../../../../features/chambers/monitoring/server/summary.ts";

export const GET = withRoute<{ chamberId: string }>({ roles: ["VIEWER", "ADMIN"] }, (env) => getChamberSummary(env));
