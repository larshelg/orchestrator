import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  accessSync,
  constants,
  existsSync,
  lstatSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const stamp = "node_modules/.coordinator-cloud-ready";
const run = (command, ...args) =>
  execFileSync(command, args, { encoding: "utf8" }).trim();
const git = (...args) => run("git", ...args);
const pnpm = (...args) => execFileSync("pnpm", args, { stdio: "inherit" });

export function fingerprint(root = ".") {
  const hash = createHash("sha256");
  for (const path of [
    "package.json",
    "pnpm-lock.yaml",
    "pnpm-workspace.yaml",
  ]) {
    hash.update(readFileSync(join(root, path))).update("\0");
  }
  return hash.digest("hex");
}

export function prompt(path, commit, tree, refreshFrom) {
  if (
    !/^test\/[a-z][a-z0-9-]*\.test\.mjs$/.test(path) ||
    lstatSync("test").isSymbolicLink() ||
    lstatSync(path, { throwIfNoEntry: false })
  ) {
    throw Error("Expected one new test/<name>.test.mjs file");
  }
  if (refreshFrom !== undefined && !/^[0-9a-f]{40}$/.test(refreshFrom)) {
    throw Error("Expected the full SHA of the trusted starting snapshot");
  }
  const permission = refreshFrom
    ? `The only authorized first-turn change is this optional checkout refresh. If HEAD is already ${commit}, skip the refresh. Otherwise require HEAD ${refreshFrom} and an empty git status --porcelain --untracked-files=all. Only then run git fetch --no-tags https://github.com/larshelg/orchestrator.git ${commit}. Require FETCH_HEAD ${commit} and its tree ${tree} and recheck clean status before git switch --detach ${commit}. Never force, reset, alter remotes or use credentials. No other fetches.`
    : "Only this first turn is read-only. Do not fetch.";
  return `You are a Coordinator cloud Worker in an isolated checkout. ${permission} After assignment, reviewer approval and a successful claim, you are explicitly authorized in subsequent turns to create and edit only ${path}, format that file using the local Biome binary, run pnpm check (including normal ignored build outputs) and report through the designated pilot app. Do not install packages, change dependencies, access secrets, use other apps, create chats, commit, push or open a PR. Use only disposable test data. Never disclose your session proof.

Use the existing checkout at /workspace/orchestrator for every command. The initial /workspace directory is its parent.

First turn only: discover the seven native pilot actions including submit_changes without calling them. After any authorized refresh, verify pwd, git status --short including untracked files, git rev-parse HEAD and git rev-parse HEAD^{tree}. Require clean commit ${commit} and tree ${tree}. Only on an exact match run node scripts/cloud-worker.mjs verify. Report actual values, tool names and readiness, then wait for assignment. Stop and report any mismatch or failure without repairing it.`;
}

export function verifyStamp(expected, path = stamp) {
  if (!existsSync(path) || readFileSync(path, "utf8") !== expected) {
    throw Error(
      "Missing or stale dependencies. Prepare and republish the environment.",
    );
  }
}

function ready(mode) {
  if (process.versions.node.split(".")[0] !== "24")
    throw Error("Cloud requires Node 24");
  const version = run("pnpm", "--version");
  const { packageManager } = JSON.parse(readFileSync("package.json", "utf8"));
  if (packageManager !== `pnpm@${version}`)
    throw Error(`Expected ${packageManager}`);
  const evidence = JSON.stringify({
    node: process.version,
    pnpm: version,
    platform: process.platform,
    arch: process.arch,
    inputs: fingerprint(),
  });
  if (mode === "prepare") {
    rmSync(stamp, { force: true });
    pnpm("install", "--frozen-lockfile");
    pnpm("check");
    writeFileSync(stamp, evidence);
  }
  verifyStamp(evidence);
  for (const bin of ["biome", "tsc", "skybridge"]) {
    accessSync(`node_modules/.bin/${bin}`, constants.X_OK);
  }
  console.log(run("node_modules/.bin/biome", "--version"));
  console.log(evidence);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [mode, path, ...extra] = process.argv.slice(2);
  if (
    mode === "prompt" &&
    path &&
    (!extra.length || (extra.length === 2 && extra[0] === "--refresh-from"))
  ) {
    if (git("status", "--porcelain"))
      throw Error("Launch from a clean checkout");
    console.log(
      prompt(
        path,
        git("rev-parse", "HEAD"),
        git("rev-parse", "HEAD^{tree}"),
        extra[1],
      ),
    );
  } else if (["prepare", "verify"].includes(mode) && !path) {
    ready(mode);
  } else {
    throw Error(
      "Use prepare, verify, or prompt test/<name>.test.mjs [--refresh-from SHA]",
    );
  }
}
