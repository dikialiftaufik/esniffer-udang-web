import { withRoute } from "../../../../../../server/http/handler.ts";
import { endTesting } from "../../../../../../features/batches/group/server/end-testing.ts";

export const POST = withRoute<{ batchId: string }>(
  { csrf: true, roles: ["ADMIN"] },
  (env) => endTesting(env),
);
