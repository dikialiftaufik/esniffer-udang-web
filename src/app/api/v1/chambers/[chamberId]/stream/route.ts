import { withRoute } from "../../../../../../server/http/handler.ts";
import { streamChamber } from "../../../../../../features/chambers/monitoring/server/stream.ts";

export const GET = withRoute<{ chamberId: string }>({ roles: ["VIEWER", "ADMIN"] }, (env) => streamChamber(env));
