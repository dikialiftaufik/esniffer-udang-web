import { withRoute } from "../../../../server/http/handler.ts";
import { listChambers, createChamber } from "../../../../features/chambers/admin/server/chambers.ts";

export const GET = withRoute<Record<string, never>>({ roles: ["VIEWER", "ADMIN"] }, (env) => listChambers(env));

export const POST = withRoute<Record<string, never>>({ csrf: true, roles: ["ADMIN"] }, (env) => createChamber(env));
