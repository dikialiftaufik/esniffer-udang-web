import { withRoute } from "../../../../server/http/handler.ts";
import { listDrafts, createDraft } from "../../../../features/batches/draft/server/drafts.ts";

export const GET = withRoute<Record<string, never>>({ roles: ["VIEWER", "ADMIN"] }, (env) => listDrafts(env));

export const POST = withRoute<Record<string, never>>({ csrf: true, roles: ["ADMIN"] }, (env) => createDraft(env));
