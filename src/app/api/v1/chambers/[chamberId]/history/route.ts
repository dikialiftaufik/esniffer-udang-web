import { withRoute } from "../../../../../../server/http/handler.ts";
import { getChamberHistory } from "../../../../../../features/chambers/history/server/history.ts";

export const GET = withRoute<{ chamberId: string }>({ roles: ["VIEWER", "ADMIN"] }, (env) => getChamberHistory(env));
