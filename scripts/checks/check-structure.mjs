import ts from "typescript";
import { readdirSync, readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { builtinModules } from "node:module";

const root = fileURLToPath(new URL("../../", import.meta.url));
const normalize = (file) => path.resolve(file).split(path.sep).join("/");
const sourceRoot = normalize(path.join(root, "src")) + "/";
const builtins = new Set(
  builtinModules.flatMap((name) => [name, `node:${name}`]),
);
const config = ts.readConfigFile(
  path.join(root, "tsconfig.json"),
  ts.sys.readFile,
);
const options = ts.parseJsonConfigFileContent(
  config.config,
  ts.sys,
  root,
).options;

export function sourceFiles(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(directory, entry.name);
    return entry.isDirectory()
      ? sourceFiles(file)
      : /\.(?:ts|tsx)$/.test(entry.name)
        ? [normalize(file)]
        : [];
  });
}

export function areaOf(file) {
  if (file.startsWith("server/")) return "server";
  // Slice fitur boleh bertingkat: features/<fitur>/[<slice>/...]/server/.
  if (/^features\/(?:[^/]+\/)+server\//.test(file)) return "feature-server";
  if (file.startsWith("shared/")) return "shared";
  if (file.startsWith("worker/")) return "worker";
  // proxy.ts berjalan di server, sama seperti route di app/.
  if (file.startsWith("app/") || file === "proxy.ts") return "app";
  return "browser";
}

export function forbiddenDependency(area, target, external = false) {
  const targetArea = external ? null : areaOf(target);
  const nodeDependency =
    builtins.has(target) ||
    /^(?:@prisma\/|prisma$|pg$|mqtt$|dotenv(?:\/|$))/.test(target);
  if (area === "shared")
    return external
      ? nodeDependency || /^(?:react(?:\/|$)|next(?:\/|$))/.test(target)
      : targetArea !== "shared";
  if (area === "browser")
    return external
      ? nodeDependency
      : ["server", "feature-server", "worker", "app"].includes(targetArea);
  if (area === "server")
    return (
      !external &&
      ["browser", "app", "worker", "feature-server"].includes(targetArea)
    );
  if (area === "feature-server")
    return !external && ["browser", "app", "worker"].includes(targetArea);
  if (area === "worker")
    return !external && ["browser", "app"].includes(targetArea);
  return false;
}

function importsOf(source) {
  const imports = [];
  function visit(node) {
    if (
      (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) &&
      node.moduleSpecifier &&
      ts.isStringLiteral(node.moduleSpecifier)
    ) {
      imports.push(node.moduleSpecifier.text);
    }
    if (
      ts.isCallExpression(node) &&
      (node.expression.kind === ts.SyntaxKind.ImportKeyword ||
        node.expression.getText(source) === "require") &&
      node.arguments[0] &&
      ts.isStringLiteral(node.arguments[0])
    )
      imports.push(node.arguments[0].text);
    ts.forEachChild(node, visit);
  }
  visit(source);
  return imports;
}

export function browserBoundaryViolations(graph, entries) {
  const errors = [];
  for (const entry of entries) {
    const seen = new Set();
    const visit = (file, chain) => {
      if (seen.has(file)) return;
      seen.add(file);
      const relative = file.startsWith(sourceRoot)
        ? file.slice(sourceRoot.length)
        : file;
      if (["server", "feature-server", "worker"].includes(areaOf(relative))) {
        errors.push(
          `Browser import chain: ${[...chain, relative].join(" -> ")}`,
        );
        return;
      }
      for (const target of graph.get(file) ?? [])
        visit(target, [...chain, relative]);
    };
    visit(entry, []);
  }
  return errors;
}

/**
 * Aturan tambahan Phase 6 (ratchet):
 * - Route handler tipis: tanpa Prisma/DB langsung, maksimum 150 baris.
 * - Fitur tidak mengimpor internal fitur lain (satu pengecualian: AuthProvider).
 * - Service tidak melakukan autentikasi HTTP (requireAuth hanya di route).
 */
const ROUTE_DB_ALLOWLIST = new Set(["app/api/health/ready/route.ts"]);
const CROSS_FEATURE_ALLOWLIST = new Set(["features/auth/client/AuthProvider.tsx"]);
const ROUTE_MAX_LINES = 150;

export function routeAndBoundaryViolations(relative, content, dependencies) {
  const violations = [];
  const targetRelative = (target) => target.slice(sourceRoot.length);
  const featureOf = (file) => /^features\/([^/]+)\//.exec(file)?.[1] ?? null;

  if (areaOf(relative) === "app" && /\/route\.ts$/.test(relative)) {
    const lines = content.split("\n").length;
    if (lines > ROUTE_MAX_LINES)
      violations.push(
        `${relative}: route handler has ${lines} lines (budget ${ROUTE_MAX_LINES})`,
      );
    const importsDb =
      /from\s+"@prisma\/client"/.test(content) ||
      dependencies.some((target) => /\/server\/db\/client\.ts$/.test(target));
    if (importsDb && !ROUTE_DB_ALLOWLIST.has(relative))
      violations.push(
        `${relative}: route handler imports the database directly; move it to a service`,
      );
  }

  const owner = featureOf(relative);
  if (owner) {
    for (const target of dependencies) {
      const targetRelativePath = targetRelative(target);
      const targetOwner = featureOf(targetRelativePath);
      if (
        targetOwner &&
        targetOwner !== owner &&
        !CROSS_FEATURE_ALLOWLIST.has(targetRelativePath)
      )
        violations.push(
          `${relative}: cross-feature import of ${targetRelativePath}`,
        );
    }
  }

  if (areaOf(relative) === "feature-server") {
    if (/\b(?:requireAuth|verifyCsrfAndOrigin)\s*\(/.test(content))
      violations.push(
        `${relative}: service must not perform HTTP authentication; declare it in the route`,
      );
  }

  return violations;
}

export function checkStructure() {
  const files = sourceFiles(path.join(root, "src"));
  const graph = new Map();
  const errors = [];
  const browserEntries = new Set();
  for (const file of files) {
    const relative = file.slice(sourceRoot.length);
    const content = readFileSync(file, "utf8");
    const source = ts.createSourceFile(
      file,
      content,
      ts.ScriptTarget.Latest,
      true,
    );
    const area = areaOf(relative);
    if (
      area === "browser" ||
      (area === "app" && /^\s*['"]use client['"]/.test(content))
    )
      browserEntries.add(file);
    if (
      area === "shared" &&
      /\b(?:process\.env|localStorage|sessionStorage|window\.|document\.)/.test(
        content.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, ""),
      )
    )
      errors.push(`${relative}: shared module uses runtime-specific state`);
    const dependencies = [];
    for (const specifier of importsOf(source)) {
      const resolved = ts.resolveModuleName(
        specifier,
        file,
        options,
        ts.sys,
      ).resolvedModule;
      const target = resolved ? normalize(resolved.resolvedFileName) : null;
      const local = target?.startsWith(sourceRoot);
      if (
        (specifier.startsWith(".") || specifier.startsWith("@/")) &&
        !resolved &&
        !existsSync(path.resolve(path.dirname(file), specifier))
      )
        errors.push(`${relative}: unresolved ${specifier}`);
      if (
        forbiddenDependency(
          area,
          local ? target.slice(sourceRoot.length) : specifier,
          !local,
        )
      )
        errors.push(`${relative}: forbidden dependency ${specifier}`);
      if (local) dependencies.push(target);
    }
    graph.set(file, dependencies);
    errors.push(...routeAndBoundaryViolations(relative, content, dependencies));
  }
  errors.push(...browserBoundaryViolations(graph, browserEntries));
  for (const old of [
    "app",
    "components",
    "hooks",
    "lib",
    "shared",
    "worker",
    "src/lib",
    "src/hooks",
  ]) {
    if (existsSync(path.join(root, old)))
      errors.push(`Legacy source folder exists: ${old}`);
  }
  return { errors: [...new Set(errors)], count: files.length };
}

if (
  process.argv[1] &&
  normalize(process.argv[1]) === normalize(fileURLToPath(import.meta.url))
) {
  const result = checkStructure();
  for (const error of result.errors) console.error(error);
  if (result.errors.length) process.exitCode = 1;
  else
    console.log(
      `Structure verified: ${result.count} modules; browser/server boundaries intact.`,
    );
}
