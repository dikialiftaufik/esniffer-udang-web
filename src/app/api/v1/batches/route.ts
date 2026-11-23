import { withRoute } from "../../../../server/http/handler.ts";
import { listBatches, createBatch } from "../../../../features/batches/batch/server/batches.ts";

export const GET = withRoute<Record<string, never>>({ roles: ["VIEWER", "ADMIN"] }, (env) => listBatches(env));

export const POST = withRoute<Record<string, never>>({ csrf: true, roles: ["ADMIN"] }, (env) => createBatch(env));
