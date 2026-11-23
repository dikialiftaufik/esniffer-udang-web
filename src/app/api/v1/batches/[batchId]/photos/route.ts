import { withRoute } from "../../../../../../server/http/handler.ts";
import { addBatchPhotos, updateBatchPhoto, deleteBatchPhoto } from "../../../../../../features/batches/photo/server/photos.ts";

export const POST = withRoute<{ batchId: string }>({ csrf: true, roles: ["ADMIN"] }, (env) => addBatchPhotos(env));

export const PATCH = withRoute<{ batchId: string }>({ csrf: true, roles: ["ADMIN"] }, (env) => updateBatchPhoto(env));

export const DELETE = withRoute<{ batchId: string }>({ csrf: true, roles: ["ADMIN"] }, (env) => deleteBatchPhoto(env));
