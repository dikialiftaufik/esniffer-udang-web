import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

/**
 * Anggaran ukuran modul (Phase 6, ratchet).
 *
 * Angka adalah alarm untuk meninjau, bukan target mekanis. Utang lama dicatat
 * di `size-allowlist.json` beserta alasan, pemilik, dan tanggal review; berkas
 * yang sudah turun di bawah anggaran wajib dihapus dari allowlist.
 */
const root = fileURLToPath(new URL("../../", import.meta.url));
const allowlistFile = path.join(root, "scripts/checks/size-allowlist.json");

/** Batas hard limit per jenis modul; lihat handbook/structure.md. */
export function budgetOf(relative) {
  if (/^app\/api\/.*\/route\.ts$/.test(relative)) return 150;
  if (/\/server\/[^/]+\.ts$/.test(relative) || /^server\/(?:[^/]+\/)*[^/]+\.ts$/.test(relative))
    return 500;
  if (/\/hooks\/[^/]+\.tsx?$/.test(relative)) return 300;
  if (/^shared\//.test(relative)) return 400;
  if (/^worker\//.test(relative)) return 500;
  if (/\.tsx$/.test(relative)) return 400;
  return 400;
}

function sourceFiles(directory, relative = "") {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const location = path.join(directory, entry.name);
    const child = relative ? `${relative}/${entry.name}` : entry.name;
    if (entry.isDirectory()) return sourceFiles(location, child);
    return /\.(?:ts|tsx)$/.test(entry.name) ? [child] : [];
  });
}

export function checkSize() {
  const allowlist = existsSync(allowlistFile)
    ? JSON.parse(readFileSync(allowlistFile, "utf8"))
    : [];
  const allowed = new Map(allowlist.map((entry) => [entry.path, entry]));
  const errors = [];
  const files = sourceFiles(path.join(root, "src"));

  for (const relative of files) {
    const lines = readFileSync(path.join(root, "src", relative), "utf8").split("\n").length;
    const budget = budgetOf(relative);
    const exception = allowed.get(relative);
    if (exception) {
      if (lines <= budget)
        errors.push(
          `${relative}: ${lines} lines is within budget ${budget}; remove it from size-allowlist.json`,
        );
      else if (lines > exception.max)
        errors.push(
          `${relative}: ${lines} lines exceeds allowlisted ${exception.max}; split the module`,
        );
      continue;
    }
    if (lines > budget)
      errors.push(
        `${relative}: ${lines} lines exceeds budget ${budget} (${relative.startsWith("app/") ? "route handler" : "module"}); split it or record an allowlist entry`,
      );
  }

  for (const entry of allowlist) {
    if (!existsSync(path.join(root, "src", entry.path)))
      errors.push(`${entry.path}: allowlisted file no longer exists; drop the entry`);
    for (const field of ["reason", "owner", "review"])
      if (!entry[field]) errors.push(`${entry.path}: allowlist entry needs "${field}"`);
  }

  return { errors, count: files.length };
}

if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const result = checkSize();
  for (const error of result.errors) console.error(error);
  if (result.errors.length) process.exitCode = 1;
  else console.log(`Module sizes verified: ${result.count} modules within budget.`);
}
