import { withRoute } from "../../../../../server/http/handler.ts";
import { updateGroup } from "../../../../../features/batches/group/server/group.ts";

export const PATCH = withRoute<{ groupId: string }>({ csrf: true, roles: ["ADMIN"] }, (env) => updateGroup(env));
