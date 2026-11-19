/** MQTT process bootstrap. Import daemon.ts for tests or embedding. */
import "dotenv/config";
import { logger } from "../server/logging/logger.ts";
import { WorkerDaemon } from "./daemon.ts";

const worker = new WorkerDaemon();
worker.start().catch((error: unknown) => {
  logger.error({
    service: "worker",
    operation: "startup_error",
    message: error instanceof Error ? error.message : String(error),
  });
  process.exitCode = 1;
});
