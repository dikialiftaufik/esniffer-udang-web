import { withRoute } from "../../../../../../server/http/handler.ts";
import { getChamberLatest } from "../../../../../../features/chambers/monitoring/server/latest.ts";

export const GET = withRoute<{ chamberId: string }>({ roles: ["VIEWER", "ADMIN"] }, (env) => getChamberLatest(env));
