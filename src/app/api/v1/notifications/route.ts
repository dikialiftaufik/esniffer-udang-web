import { withRoute } from "../../../../server/http/handler.ts";
import { listNotifications } from "../../../../features/notifications/server/notifications.ts";

export const GET = withRoute<Record<string, never>>({ roles: ["VIEWER", "ADMIN"] }, (env) => listNotifications(env));
