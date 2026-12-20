// This module is also used by the installer before dist exists.
import { createHash } from "node:crypto";
import { readFileSync, lstatSync } from "node:fs";
import { join } from "node:path";

const legacy = [
  "desktop.mjs",
  "cli.mjs",
  "assets/show-board.html",
  "assets/show-greeting.html",
  "tools.json",
];
export function releaseFiles(dir: string) {
  // The verified CLI declares the format. Missing runner bytes must never
  // silently select the legacy digest.
  const cli = readFileSync(join(dir, "cli.mjs"), "utf8");
  const header = cli.match(/^\/\/ Coordinator schema (\d+)\n/);
  if (/^\/\/ Coordinator schema \d+\n\/\/ Coordinator cloud v2\n/.test(cli))
    return [
      ...legacy,
      "acp.mjs",
      "cloud.mjs",
      "cloud-tools.json",
      "cloud-private-tools.json",
    ];
  if (/^\/\/ Coordinator schema \d+\n\/\/ Coordinator cloud v1\n/.test(cli))
    return [...legacy, "acp.mjs", "cloud.mjs", "cloud-tools.json"];
  return header && Number(header[1]) >= 10 ? [...legacy, "acp.mjs"] : legacy;
}
export function digest(dir: string) {
  const hash = createHash("sha256");
  for (const file of releaseFiles(dir)) {
    const path = join(dir, file);
    if (!lstatSync(path).isFile())
      throw Error("Expected a regular release file.");
    hash.update(createHash("sha256").update(readFileSync(path)).digest("hex"));
  }
  return hash.digest("hex").slice(0, 12);
}
export function checkRelease(dir: string, id: string) {
  if (
    readFileSync(join(dir, "build-id.txt"), "utf8").trim() !== id ||
    digest(dir) !== id
  )
    throw Error(`Release contents do not match build ${id}`);
}
