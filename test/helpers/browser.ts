import { accessSync, constants } from "node:fs";

/** Puppeteer Core uses a browser installed by the developer or CI. */
export function browserExecutable(): string {
  const executable = process.env.CHROME_PATH;
  if (!executable)
    throw new Error(
      "Set CHROME_PATH to Chrome/Chromium before running browser tests; see handbook/testing.md.",
    );
  try {
    accessSync(executable, constants.X_OK);
  } catch {
    throw new Error(
      "CHROME_PATH does not point to an accessible browser executable.",
    );
  }
  return executable;
}
