import { withRoute } from "../../../../../../server/http/handler.ts";
import { getChamberSeries } from "../../../../../../features/chambers/monitoring/server/series.ts";

export const GET = withRoute<{ chamberId: string }>({ roles: ["VIEWER", "ADMIN"] }, (env) => getChamberSeries(env));
