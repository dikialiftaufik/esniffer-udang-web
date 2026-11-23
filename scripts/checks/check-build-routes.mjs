import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../../", import.meta.url));
const app = path.join(root, "src/app");
function routeFiles(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const location = path.join(directory, entry.name);
    return entry.isDirectory()
      ? routeFiles(location)
      : /^(?:page\.tsx|route\.ts)$/.test(entry.name)
        ? [location]
        : [];
  });
}
const manifest = JSON.parse(
  readFileSync(path.join(root, ".next/server/app-paths-manifest.json"), "utf8"),
);
const expected = routeFiles(app).map(
  (file) =>
    "/" +
    path
      .relative(app, file)
      .split(path.sep)
      .join("/")
      .replace(/\.(?:ts|tsx)$/, ""),
);
const missing = expected.filter((route) => !(route in manifest));
if (!expected.length || missing.length) {
  console.error(
    `Build route mismatch: ${missing.join(", ") || "source routes are empty"}`,
  );
  process.exitCode = 1;
} else
  console.log(
    `Production build verified: all ${expected.length} source routes are present.`,
  );
