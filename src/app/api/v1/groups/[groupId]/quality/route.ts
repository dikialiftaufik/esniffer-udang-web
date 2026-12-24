import { withRoute } from "../../../../../../server/http/handler.ts";
import { getGroupQuality } from "../../../../../../features/batches/group/server/quality.ts";

export const GET = withRoute<{ groupId: string }>({ roles: ["VIEWER", "ADMIN"] }, (env) => getGroupQuality(env));
