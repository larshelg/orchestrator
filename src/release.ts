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
  if (header && Number(header[1]) >= 14) {
    // Mission Control shipped without a schema change. Preserve one-view pins
    // even when another build has left extra assets in the directory.
    const twoViews =
      /^\/\/ Coordinator schema \d+\n\/\/ Coordinator cloud v2\n\/\/ Coordinator views v2\n/.test(
        cli,
      );
    return [
      "desktop.mjs",
      "cli.mjs",
      "assets/show-board.html",
      ...(twoViews ? ["assets/show-mission-control.html"] : []),
      "tools.json",
      "acp.mjs",
      "cloud.mjs",
      "cloud-tools.json",
      "cloud-private-tools.json",
      ...(twoViews && cli.split("\n", 4)[3] === "// Coordinator review v1"
        ? ["review.mjs"]
        : []),
    ];
  }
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
  try {
    if (
      readFileSync(join(dir, "build-id.txt"), "utf8").trim() === id &&
      digest(dir) === id
    )
      return;
  } catch (cause) {
    throw Error(
      `Cannot verify release contents for ${id}: ${cause instanceof Error ? cause.message : "missing file"}`,
      { cause },
    );
  }
  throw Error(`Release contents do not match build ${id}`);
}
