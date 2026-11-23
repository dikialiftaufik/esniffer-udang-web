import { withRoute } from "../../../../../../server/http/handler.ts";
import { createBatchGroup } from "../../../../../../features/batches/group/server/groups.ts";

export const POST = withRoute<{ batchId: string }>({ csrf: true, roles: ["ADMIN"] }, (env) => createBatchGroup(env));
