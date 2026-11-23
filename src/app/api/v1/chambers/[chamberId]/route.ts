import { withRoute } from "../../../../../server/http/handler.ts";
import { getChamber, updateChamber, deleteChamber } from "../../../../../features/chambers/admin/server/chambers.ts";

export const GET = withRoute<{ chamberId: string }>({ roles: ["VIEWER", "ADMIN"] }, (env) => getChamber(env));

export const PATCH = withRoute<{ chamberId: string }>({ csrf: true, roles: ["ADMIN"] }, (env) => updateChamber(env));

export const DELETE = withRoute<{ chamberId: string }>({ csrf: true, roles: ["ADMIN"] }, (env) => deleteChamber(env));
