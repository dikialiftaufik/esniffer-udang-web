import { withRoute } from "../../../../../../server/http/handler.ts";
import { exportBatchDataset } from "../../../../../../features/batches/dataset/server/export.ts";

export const GET = withRoute<{ batchId: string }>({ roles: ["VIEWER", "ADMIN"] }, (env) => exportBatchDataset(env));
