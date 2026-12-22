import { withRoute } from "../../../../../../../server/http/handler.ts";
import { getDraftPhoto, deleteDraftPhoto } from "../../../../../../../features/batches/draft/server/draft-photos.ts";

export const GET = withRoute<{ draftId: string; photoId: string }>({ roles: ["VIEWER", "ADMIN"] }, (env) => getDraftPhoto(env));

export const DELETE = withRoute<{ draftId: string; photoId: string }>({ csrf: true, roles: ["ADMIN"] }, (env) => deleteDraftPhoto(env));
