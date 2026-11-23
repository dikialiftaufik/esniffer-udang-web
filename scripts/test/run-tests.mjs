import "dotenv/config";
import { readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const root = fileURLToPath(new URL("../../", import.meta.url));
const suites = ["unit", "db", "api", "e2e", "deployment"];
/** Suite → direktori test. `test/unit` mencerminkan `src/`; db & api = integration. */
const suiteDirectories = {
  unit: ["unit"],
  db: ["integration/db"],
  api: ["integration/api"],
  e2e: ["e2e"],
  deployment: ["deployment"],
};
const args = process.argv.slice(2);
const listOnly = args.includes("--list");
const requested = args.filter((arg) => arg !== "--list");
const selected =
  requested.length === 0
    ? ["unit", "db", "api"]
    : requested.includes("all")
      ? suites
      : requested;

function discover(directory) {
  return readdirSync(directory, { withFileTypes: true })
    .flatMap((entry) => {
      const location = path.join(directory, entry.name);
      return entry.isDirectory()
        ? discover(location)
        : entry.name.endsWith(".test.ts")
          ? [location]
          : [];
    })
    .sort();
}

function testEnvironment(suite) {
  const env = { ...process.env };
  if (suite === "unit") return env;
  if (env.NODE_ENV === "production")
    throw new Error("Tests cannot run in NODE_ENV=production.");
  const databaseUrl = env.TEST_DATABASE_URL;
  if (!databaseUrl)
    throw new Error(
      "Set TEST_DATABASE_URL to a disposable PostgreSQL database; see handbook/testing.md.",
    );
  const url = new URL(databaseUrl);
  if (
    !["postgres:", "postgresql:"].includes(url.protocol) ||
    !/(?:^|[_-])(?:test|refactor)(?:[_-]|$)/i.test(url.pathname.slice(1))
  ) {
    throw new Error(
      "The disposable database name must contain a test/refactor segment.",
    );
  }
  env.DATABASE_URL = databaseUrl;
  env.AUTH_SECRET ||= "local-test-auth-secret-at-least-32-characters";
  env.CURSOR_SIGNING_SECRET ||=
    "local-test-cursor-secret-at-least-32-characters";
  env.APP_BASE_URL ||= "http://localhost:3000";
  return env;
}

try {
  if (selected.some((suite) => !suites.includes(suite)))
    throw new Error(`Choose suites: ${suites.join(", ")}, all.`);
  if (new Set(selected).size !== selected.length)
    throw new Error("Duplicate suite requested.");
  for (const suite of selected) {
    const files = suiteDirectories[suite]
      .flatMap((directory) => discover(path.join(root, "test", directory)))
      .sort();
    if (!files.length)
      throw new Error(`No test files found in suite ${suite}.`);
    if (listOnly) {
      for (const file of files)
        console.log(path.relative(root, file).split(path.sep).join("/"));
      continue;
    }
    const env = testEnvironment(suite);
    console.log(`\nRunning ${suite}: ${files.length} files`);
    const result = spawnSync(
      process.execPath,
      [
        "--experimental-strip-types",
        "--test",
        "--test-concurrency=1",
        ...files,
      ],
      { cwd: root, env, stdio: "inherit", shell: false },
    );
    if (result.error) throw result.error;
    if (result.status !== 0) process.exit(result.status ?? 1);
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
