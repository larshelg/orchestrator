import { createHash } from "node:crypto";
import {
  readFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  copyFileSync,
  renameSync,
  rmSync,
  writeFileSync,
  lstatSync,
} from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";

export const root = fileURLToPath(new URL("../", import.meta.url));
const pinPattern = /^COORDINATOR_BUILD = "([0-9a-f]{12})"$/m;
const managed =
  /^# BEGIN Coordinator ([0-9a-f]{64})\n([\s\S]*?)^# END Coordinator$/m;
const sha = (text) => createHash("sha256").update(text).digest("hex");
const files = [
  "desktop.mjs",
  "cli.mjs",
  "assets/show-board.html",
  "assets/show-greeting.html",
  "tools.json",
];

export function digest(dir) {
  return sha(
    files.map((file) => sha(readFileSync(join(dir, file)))).join(""),
  ).slice(0, 12);
}
export function releaseDir(id, project = root) {
  if (!/^[a-f0-9]{12}$/.test(id))
    throw Error("Expected a 12-character build ID.");
  return join(project, ".coordinator", "releases", id);
}
export function checkRelease(dir, id) {
  if (
    readFileSync(join(dir, "build-id.txt"), "utf8").trim() !== id ||
    digest(dir) !== id
  )
    throw Error(`Release contents do not match build ${id}`);
}
export function install(source, project = root) {
  const id = readFileSync(join(source, "build-id.txt"), "utf8").trim();
  const target = releaseDir(id, project);
  if (!existsSync(target)) {
    mkdirSync(dirname(target), { recursive: true });
    const stage = mkdtempSync(join(dirname(target), ".stage-"));
    try {
      mkdirSync(join(stage, "assets"));
      for (const file of [...files, "build-id.txt"])
        copyFileSync(join(source, file), join(stage, file));
      checkRelease(stage, id);
      renameSync(stage, target);
    } finally {
      rmSync(stage, { recursive: true, force: true });
    }
  }
  checkRelease(target, id);
  return id;
}

function configPath(project) {
  return join(project, ".codex", "config.toml");
}
function readConfig(project) {
  const path = configPath(project);
  if (!existsSync(path)) return "";
  if (!lstatSync(path).isFile())
    throw Error("Expected a regular project config file.");
  return readFileSync(path, "utf8");
}
export function pinned(project = root) {
  const block = readConfig(project).match(managed);
  return block?.[2].match(pinPattern)?.[1];
}

export function updateConfig(current, body) {
  const block = current.match(managed);
  const rest = block ? current.replace(managed, "") : current;
  if (
    (block && sha(block[2]) !== block[1]) ||
    /# (BEGIN|END) Coordinator|mcp_servers["']?\s*\.\s*["']?coordinator\b/.test(
      rest,
    )
  )
    throw Error(
      "Preserve custom Coordinator settings. Review .codex/config.toml before activating.",
    );
  const next = `# BEGIN Coordinator ${sha(body)}\n${body}# END Coordinator`;
  return block
    ? current.replace(managed, () => next)
    : `${current}${current ? "\n" : ""}${next}\n`;
}
function workspaceEnv(project, config) {
  const block = config.match(managed)?.[2];
  const line = `COORDINATOR_WORKSPACE_ROOT = ${JSON.stringify(project)}`;
  return block?.split("\n").includes(line)
    ? { COORDINATOR_WORKSPACE_ROOT: project }
    : {};
}
export function activate(id, command, project = root, enableWorkspaces) {
  const dir = releaseDir(id, project);
  checkRelease(dir, id);
  const tools = z
    .array(z.string())
    .parse(JSON.parse(readFileSync(join(dir, "tools.json"), "utf8")));
  const path = configPath(project);
  const current = readConfig(project);
  const enabled =
    enableWorkspaces ??
    Boolean(workspaceEnv(project, current).COORDINATOR_WORKSPACE_ROOT);
  if (enableWorkspaces && !tools.includes("prepare_workspace"))
    throw Error("This release does not support managed workspaces.");
  const body = [
    "[mcp_servers.coordinator]",
    `command = ${JSON.stringify(command)}`,
    `args = ${JSON.stringify([join(dir, "desktop.mjs"), "--stdio"])}`,
    `enabled_tools = ${JSON.stringify(tools)}`,
    "",
    "[mcp_servers.coordinator.env]",
    `COORDINATOR_BUILD = ${JSON.stringify(id)}`,
    `COORDINATOR_PROJECT_ROOT = ${JSON.stringify(project)}`,
    ...(enabled && tools.includes("prepare_workspace")
      ? [`COORDINATOR_WORKSPACE_ROOT = ${JSON.stringify(project)}`]
      : []),
    'NODE_ENV = "production"',
    'SKYBRIDGE_TELEMETRY_DISABLED = "1"',
    "",
  ].join("\n");
  const next = updateConfig(current, body);
  if (next === current) return;
  mkdirSync(dirname(path), { recursive: true });
  const temp = mkdtempSync(join(dirname(path), ".activate-"));
  try {
    const file = join(temp, "config.toml");
    writeFileSync(file, next, { mode: 0o600 });
    if (readConfig(project) !== current)
      throw Error("Project config changed during activation.");
    renameSync(file, path);
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}
export function localLaunch() {
  const id = pinned();
  const dir = id ? releaseDir(id) : join(root, "dist");
  return {
    server: join(dir, id ? "desktop.mjs" : "__entry.js"),
    cli: join(dir, id ? "cli.mjs" : "cli.js"),
    env: id
      ? {
          COORDINATOR_PROJECT_ROOT: root,
          COORDINATOR_BUILD: id,
          ...workspaceEnv(root, readConfig(root)),
        }
      : {},
  };
}
