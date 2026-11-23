import { withRoute } from "../../../../../../server/http/handler.ts";
import { exportChamberHistory } from "../../../../../../features/chambers/history/server/export.ts";

export const GET = withRoute<{ chamberId: string }>({ roles: ["VIEWER", "ADMIN"] }, (env) => exportChamberHistory(env));
