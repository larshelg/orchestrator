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
    run("pnpm", "run", "typecheck");
  }
  run("skybridge", "build");
  run(process.execPath, "scripts/bundle-views.mjs");
  const build = readFileSync("dist/build-id.txt", "utf8").trim();
  if (checked) run(process.execPath, "--test");
  recordBuild(before, checked, undefined, build);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
