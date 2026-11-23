import { withRoute } from "../../../../server/http/handler.ts";
import { listAssignments, createAssignment } from "../../../../features/devices/server/assignments.ts";

export const GET = withRoute<Record<string, never>>({ roles: ["VIEWER", "ADMIN"] }, (env) => listAssignments(env));

export const POST = withRoute<Record<string, never>>({ csrf: true, roles: ["ADMIN"] }, (env) => createAssignment(env));
