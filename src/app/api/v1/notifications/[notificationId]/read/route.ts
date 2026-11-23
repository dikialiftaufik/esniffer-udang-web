import { withRoute } from "../../../../../../server/http/handler.ts";
import { markNotificationRead } from "../../../../../../features/notifications/server/notifications.ts";

export const PATCH = withRoute<{ notificationId: string }>(
  { csrf: true, roles: ["VIEWER", "ADMIN"] },
  (env) => markNotificationRead(env),
);
