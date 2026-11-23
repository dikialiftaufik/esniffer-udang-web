import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = fileURLToPath(new URL("../../", import.meta.url));
export function forbiddenTrackedFile(file) {
  if ([".env.example", "deploy/.env.production.example"].includes(file))
    return false;
  if (
    /^(?:\.local|\.agents|diki|docs|exports|graphify-out|design-system-v2|visual references|esniffer_esp32_nextion|node_modules|\.next)\//.test(
      file,
    )
  )
    return true;
  if (
    /^(?:opencode\.json|skills-lock\.json|implementation plan\.md|LOGO_PROMPT\.md)$/.test(
      file,
    )
  )
    return true;
  if (
    /(?:^|\/)\.env(?:\.|$)/.test(file) ||
    /\.(?:key|pem|p12|crt|tsbuildinfo)$/.test(file)
  )
    return true;
  if (/^firmware\/.*\/config\.h$/.test(file)) return true;
  if (
    /^(?:deploy\/(?:secrets|backups)|docker\/mosquitto\/(?:data|certs|secrets))\//.test(
      file,
    )
  )
    return true;
  if (
    file === "docker/mosquitto/config/passwords.txt" ||
    file === "deploy/compose.vps.override.yml"
  )
    return true;
  if (file.startsWith("public/uploads/") && file !== "public/uploads/.gitkeep")
    return true;
  return /^(?:app|components|hooks|lib|shared|worker)\//.test(file);
}

export function checkRepository() {
  const files = execFileSync("git", ["ls-files", "-z"], {
    cwd: root,
    encoding: "utf8",
  })
    .split("\0")
    .filter(Boolean);
  const errors = files
    .filter(forbiddenTrackedFile)
    .map((file) => `Forbidden tracked file: ${file}`);
  const ignored = execFileSync(
    "git",
    ["ls-files", "-ci", "--exclude-standard", "-z"],
    { cwd: root, encoding: "utf8" },
  )
    .split("\0")
    .filter(Boolean);
  for (const file of ignored)
    errors.push(`Tracked file matches ignore rules: ${file}`);
  for (const file of [
    ".env.example",
    "deploy/.env.production.example",
    "README.md",
    "CONTRIBUTING.md",
    "package-lock.json",
    "firmware/README.md",
    "handbook/architecture.md",
    "handbook/development.md",
    "handbook/testing.md",
    "handbook/operations.md",
  ]) {
    if (!existsSync(path.join(root, file)) || !files.includes(file))
      errors.push(`Required tracked file missing: ${file}`);
  }
  return { errors, count: files.length };
}

if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const result = checkRepository();
  for (const error of result.errors) console.error(error);
  if (result.errors.length) process.exitCode = 1;
  else
    console.log(
      `Repository verified: ${result.count} tracked files; no local artefacts or ignored files tracked.`,
    );
}
