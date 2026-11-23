import { withRoute } from "../../../../../../../server/http/handler.ts";
import { streamBatchCalibration } from "../../../../../../../features/batches/calibration/server/stream.ts";

export const GET = withRoute<{ batchId: string }>({ roles: ["VIEWER", "ADMIN"] }, (env) => streamBatchCalibration(env));
