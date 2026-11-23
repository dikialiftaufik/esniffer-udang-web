import { withRoute } from "../../../../../server/http/handler.ts";
import { getDraft, saveDraft, deleteDraft } from "../../../../../features/batches/draft/server/drafts.ts";

export const GET = withRoute<{ draftId: string }>({ roles: ["VIEWER", "ADMIN"] }, (env) => getDraft(env));

export const PUT = withRoute<{ draftId: string }>({ csrf: true, roles: ["ADMIN"] }, (env) => saveDraft(env));

export const DELETE = withRoute<{ draftId: string }>({ csrf: true, roles: ["ADMIN"] }, (env) => deleteDraft(env));
