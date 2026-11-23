import { withRoute } from "../../../../../server/http/handler.ts";
import { unreadNotificationCount } from "../../../../../features/notifications/server/notifications.ts";

export const GET = withRoute<Record<string, never>>(
  { roles: ["VIEWER", "ADMIN"] },
  (env) => unreadNotificationCount(env),
);
