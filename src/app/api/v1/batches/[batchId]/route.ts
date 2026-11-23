import { withRoute } from "../../../../../server/http/handler.ts";
import { getBatch, updateBatch, removeBatch } from "../../../../../features/batches/batch/server/batch.ts";

export const GET = withRoute<{ batchId: string }>({ roles: ["VIEWER", "ADMIN"] }, (env) => getBatch(env));

export const PATCH = withRoute<{ batchId: string }>({ csrf: true, roles: ["ADMIN"] }, (env) => updateBatch(env));

export const DELETE = withRoute<{ batchId: string }>({ csrf: true, roles: ["ADMIN"] }, (env) => removeBatch(env));
