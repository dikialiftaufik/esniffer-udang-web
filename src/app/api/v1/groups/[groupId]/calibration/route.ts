import { withRoute } from "../../../../../../server/http/handler.ts";
import { getGroupCalibration, saveGroupCalibration, resetGroupCalibration } from "../../../../../../features/batches/group/server/calibration.ts";

export const GET = withRoute<{ groupId: string }>({ roles: ["VIEWER", "ADMIN"] }, (env) => getGroupCalibration(env));

export const PUT = withRoute<{ groupId: string }>({ csrf: true, roles: ["ADMIN"] }, (env) => saveGroupCalibration(env));

export const DELETE = withRoute<{ groupId: string }>({ csrf: true, roles: ["ADMIN"] }, (env) => resetGroupCalibration(env));
