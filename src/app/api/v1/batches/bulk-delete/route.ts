import { withRoute } from "../../../../../server/http/handler.ts";
import { bulkDeleteBatches } from "../../../../../features/batches/batch/server/batches.ts";

export const POST = withRoute<Record<string, never>>({ csrf: true, roles: ["ADMIN"] }, (env) => bulkDeleteBatches(env));
