import { readFileSync, existsSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../../", import.meta.url));
const files = [
  "README.md",
  "CONTRIBUTING.md",
  "AGENTS.md",
  "firmware/README.md",
  ...readdirSync(path.join(root, "handbook"))
    .filter((name) => name.endsWith(".md"))
    .map((name) => `handbook/${name}`),
];
const errors = [];
const slug = (text) =>
  text
    .toLowerCase()
    .replace(/[`*_]/g, "")
    .replace(/[^\p{L}\p{N}\s_-]/gu, "")
    .replace(/\s/g, "-");
function anchors(file) {
  const counts = new Map();
  return new Set(
    [...readFileSync(file, "utf8").matchAll(/^#{1,6}\s+(.+)$/gm)].map(
      (match) => {
        const id = slug(match[1]);
        const count = counts.get(id) ?? 0;
        counts.set(id, count + 1);
        return count ? `${id}-${count}` : id;
      },
    ),
  );
}

for (const file of files) {
  if (!existsSync(path.join(root, file))) {
    errors.push(`Missing guide: ${file}`);
    continue;
  }
  const text = readFileSync(path.join(root, file), "utf8").replace(
    /```[\s\S]*?```/g,
    "",
  );
  for (const match of text.matchAll(/\[[^\]]*\]\(([^)]+)\)/g)) {
    const link = match[1].replace(/^<|>$/g, "");
    if (/^[a-z]+:/i.test(link) || link.startsWith("//")) continue;
    const [location, anchor] = link.split("#");
    const target = path.resolve(
      root,
      path.dirname(file),
      decodeURIComponent(location || path.basename(file)),
    );
    if (!existsSync(target)) errors.push(`${file}: missing link ${link}`);
    else if (
      anchor &&
      target.endsWith(".md") &&
      !anchors(target).has(decodeURIComponent(anchor))
    )
      errors.push(`${file}: missing anchor ${link}`);
  }
  for (const match of text.matchAll(
    /`((?:src|prisma|deploy|docker|test|scripts|firmware|public)\/[^`\n]+)`/g,
  )) {
    const location = match[1];
    if (
      /[{}<>*| ]|\.\./.test(location) ||
      [
        "deploy/compose.vps.override.yml",
        "deploy/.env.production",
        "firmware/E_Sniffer_ESP32/config.h",
      ].includes(location)
    )
      continue;
    if (!existsSync(path.resolve(root, location)))
      errors.push(`${file}: missing source path ${location}`);
  }
}
if (errors.length) {
  for (const error of [...new Set(errors)]) console.error(error);
  process.exitCode = 1;
} else
  console.log(
    `Documentation verified: ${files.length} guides; local links, anchors and source paths exist.`,
  );
