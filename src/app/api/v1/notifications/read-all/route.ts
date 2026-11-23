import { withRoute } from "../../../../../server/http/handler.ts";
import { markAllNotificationsRead } from "../../../../../features/notifications/server/notifications.ts";

export const PATCH = withRoute<Record<string, never>>({ csrf: true, roles: ["VIEWER", "ADMIN"] }, (env) => markAllNotificationsRead(env));
