import { withRoute } from "../../../../../server/http/handler.ts";
import { getDevice, updateDevice } from "../../../../../features/devices/server/devices.ts";

export const GET = withRoute<{ deviceId: string }>({ roles: ["VIEWER", "ADMIN"] }, (env) => getDevice(env));

export const PATCH = withRoute<{ deviceId: string }>({ csrf: true, roles: ["ADMIN"] }, (env) => updateDevice(env));
