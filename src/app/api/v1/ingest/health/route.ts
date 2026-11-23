import { withRoute } from "../../../../../server/http/handler.ts";
import { getIngestHealth } from "../../../../../server/ingest/health.ts";

export const GET = withRoute<Record<string, never>>({ roles: ["VIEWER", "ADMIN"] }, (env) => getIngestHealth(env));
