import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { snapshot, recordBuild } from "./releases.mjs";

const checked = process.argv[2] === "--check";
const before = snapshot();
const run = (command, ...args) =>
  execFileSync(command, args, { stdio: "inherit" });
try {
  if (checked) {
    run("biome", "lint", ".");
    run("biome", "format", ".");
  }
  // Skybridge refreshes .skybridge/views.d.ts before compiling the server.
  // A checkout upgraded from an older release may still list only the board.
  run("skybridge", "build");
  if (checked) run("pnpm", "run", "typecheck");
  run(process.execPath, "scripts/bundle-views.mjs");
  const build = readFileSync("dist/build-id.txt", "utf8").trim();
  if (checked) run(process.execPath, "--test");
  recordBuild(before, checked, undefined, build);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
