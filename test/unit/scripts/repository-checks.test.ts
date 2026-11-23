import assert from "node:assert/strict";
import test from "node:test";
import { forbiddenTrackedFile } from "../../../scripts/checks/check-repository.mjs";
import {
  browserBoundaryViolations,
  forbiddenDependency,
} from "../../../scripts/checks/check-structure.mjs";

test("repository policy preserves templates and blocks local credentials, archives and runtime photos", () => {
  for (const file of [
    ".env.example",
    "deploy/.env.production.example",
    "public/uploads/.gitkeep",
    "prisma/migrations/20260930_init/migration.sql",
    "handbook/architecture.md",
    "firmware/E_Sniffer_ESP32/config.example.h",
  ]) {
    assert.equal(forbiddenTrackedFile(file), false, file);
  }
  for (const file of [
    ".env",
    "deploy/.env.production",
    "deploy/secrets/password.txt",
    "firmware/E_Sniffer_ESP32/config.h",
    "public/uploads/batch/photo.jpg",
    "docs/private.md",
    "diki/logbook.md",
    ".local/exports/data.csv",
    ".agents/skills/private.md",
    "worker/index.ts",
  ]) {
    assert.equal(forbiddenTrackedFile(file), true, file);
  }
});

test("runtime policy permits shared contracts and rejects Node dependencies in browser/shared modules", () => {
  assert.equal(forbiddenDependency("browser", "shared/time/datetime.ts"), false);
  assert.equal(
    forbiddenDependency("worker", "features/batches/server/calibration.ts"),
    false,
  );
  assert.equal(
    forbiddenDependency("browser", "server/http/pagination.ts"),
    true,
  );
  assert.equal(forbiddenDependency("shared", "node:crypto", true), true);
  assert.equal(forbiddenDependency("browser", "@prisma/client", true), true);
  assert.equal(
    forbiddenDependency("server", "features/batches/server/sessions.ts"),
    true,
  );
});

test("transitive browser check catches a server dependency hidden behind an app adapter and handles cycles", () => {
  const graph = new Map([
    ["app/client.tsx", ["app/bridge.ts"]],
    ["app/bridge.ts", ["app/client.tsx", "server/db/client.ts"]],
    ["server/db/client.ts", []],
  ]);
  assert.deepEqual(browserBoundaryViolations(graph, ["app/client.tsx"]), [
    "Browser import chain: app/client.tsx -> app/bridge.ts -> server/db/client.ts",
  ]);
  graph.set("app/bridge.ts", ["app/client.tsx", "shared/time/datetime.ts"]);
  assert.deepEqual(browserBoundaryViolations(graph, ["app/client.tsx"]), []);
});
