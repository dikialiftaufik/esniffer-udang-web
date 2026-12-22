import { withRoute } from "../../../../../../server/http/handler.ts";
import { addDraftPhoto } from "../../../../../../features/batches/draft/server/draft-photos.ts";

export const POST = withRoute<{ draftId: string }>({ csrf: true, roles: ["ADMIN"] }, (env) => addDraftPhoto(env));
