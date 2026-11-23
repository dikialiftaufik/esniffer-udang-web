import { withRoute } from "../../../../../../server/http/handler.ts";
import { lockBatch } from "../../../../../../features/batches/batch/server/lock.ts";

export const POST = withRoute<{ batchId: string }>(
  { csrf: true, roles: ["ADMIN"] },
  (env) => lockBatch(env),
);
