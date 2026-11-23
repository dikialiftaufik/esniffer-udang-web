import { withRoute } from "../../../../../../server/http/handler.ts";
import { consumeDraft } from "../../../../../../features/batches/draft/server/drafts.ts";

export const POST = withRoute<{ draftId: string }>({ csrf: true, roles: ["ADMIN"] }, (env) => consumeDraft(env));
