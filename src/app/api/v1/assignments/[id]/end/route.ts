import { withRoute } from "../../../../../../server/http/handler.ts";
import { endAssignment } from "../../../../../../features/devices/server/assignments.ts";

export const POST = withRoute<{ id: string }>({ csrf: true, roles: ["ADMIN"] }, (env) => endAssignment(env));
