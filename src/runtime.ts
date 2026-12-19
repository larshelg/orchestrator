import { readFileSync } from "node:fs";
import { join } from "node:path";

export const version = "1.4.0";
function onDisk() {
  if (process.env.NODE_ENV !== "production") return "development";
  try {
    return readFileSync(
      new URL("./build-id.txt", import.meta.url),
      "utf8",
    ).trim();
  } catch {
    return null;
  }
}
const loadedBuild = onDisk();
function projectPin() {
  const root = process.env.COORDINATOR_PROJECT_ROOT;
  if (!root) return undefined;
  try {
    const config = readFileSync(join(root, ".codex", "config.toml"), "utf8");
    return (
      config.match(
        /^\[mcp_servers\.coordinator\.env\]\r?\nCOORDINATOR_BUILD = "([a-f0-9]{12})"$/m,
      )?.[1] ?? null
    );
  } catch {
    return null;
  }
}
export function runtimeInfo() {
  const diskBuild = onDisk();
  const configuredBuild = projectPin();
  return {
    version,
    loadedBuild,
    diskBuild,
    configuredBuild,
    reloadRequired:
      !loadedBuild ||
      loadedBuild !== diskBuild ||
      (configuredBuild !== undefined && loadedBuild !== configuredBuild),
    transport: process.argv.includes("--stdio") ? "stdio" : "http-preview",
  };
}
