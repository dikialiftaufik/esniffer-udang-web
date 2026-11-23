import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const operation = process.argv[2];
const directory = fileURLToPath(
  new URL("../../docker/mosquitto/config/", import.meta.url),
);
const args =
  operation === "up"
    ? [
        "run",
        "-d",
        "--name",
        "esniffer-mosquitto",
        "-p",
        "127.0.0.1:1883:1883",
        "--mount",
        `type=bind,source=${directory},target=/mosquitto/config,readonly`,
        "eclipse-mosquitto:2",
      ]
    : operation === "down"
      ? ["rm", "-f", "esniffer-mosquitto"]
      : null;

if (!args) {
  console.error("Usage: node scripts/mosquitto.mjs up|down");
  process.exitCode = 1;
} else {
  const result = spawnSync("docker", args, { stdio: "inherit", shell: false });
  if (result.error) console.error(result.error.message);
  process.exitCode = result.status ?? 1;
}
