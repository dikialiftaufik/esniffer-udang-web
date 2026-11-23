import { withRoute } from "../../../../server/http/handler.ts";
import { listDevices, createDevice } from "../../../../features/devices/server/devices.ts";

export const GET = withRoute<Record<string, never>>({ roles: ["VIEWER", "ADMIN"] }, (env) => listDevices(env));

export const POST = withRoute<Record<string, never>>({ csrf: true, roles: ["ADMIN"] }, (env) => createDevice(env));
