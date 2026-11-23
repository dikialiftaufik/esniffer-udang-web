import { withRoute } from "../../../../../../server/http/handler.ts";
import { listDeviceReadings } from "../../../../../../features/devices/server/readings.ts";

export const GET = withRoute<{ deviceId: string }>({ roles: ["VIEWER", "ADMIN"] }, (env) => listDeviceReadings(env));
