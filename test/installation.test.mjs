import assert from "node:assert/strict";
import { test } from "node:test";
import { createHash, randomUUID } from "node:crypto";
import {
  appendFileSync,
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import {
  install,
  activate,
  checkRelease,
  releaseDir,
  digest,
  pinned,
  updateConfig,
} from "../scripts/installation.mjs";

test("the CLI view marker protects both resources while preserving prior single-view pins", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "coord-views-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(join(dir, "assets"));
  const files = [
    "desktop.mjs",
    "cli.mjs",
    "assets/show-board.html",
    "tools.json",
    "acp.mjs",
    "cloud.mjs",
    "cloud-tools.json",
    "cloud-private-tools.json",
  ];
  for (const file of files) writeFileSync(join(dir, file), file);
  const cli = join(dir, "cli.mjs");
  writeFileSync(cli, "// Coordinator schema 16\n// Coordinator cloud v2\n");
  const sha = (data) => createHash("sha256").update(data).digest("hex");
  const previous = sha(
    files.map((file) => sha(readFileSync(join(dir, file)))).join(""),
  ).slice(0, 12);
  const id = join(dir, "build-id.txt");
  writeFileSync(id, previous);
  checkRelease(dir, previous);
  const view = join(dir, "assets/show-mission-control.html");
  writeFileSync(view, "Mission Control");
  checkRelease(dir, previous);
  appendFileSync(cli, "// Coordinator views v2\n");
  const current = digest(dir);
  writeFileSync(id, current);
  checkRelease(dir, current);
  appendFileSync(view, "changed");
  assert.throws(() => checkRelease(dir, current), /contents/);
  rmSync(view);
  assert.throws(() => checkRelease(dir, current), /show-mission-control/);
});

test("activation preserves unrelated settings and refuses edits to the managed block", () => {
  const custom = "[mcp_servers.coordinator]\nenabled = false\n";
  const other = '[mcp_servers.demo]\ncommand = "demo"\n';
  assert.throws(() => updateConfig(custom, custom), /custom/);
  const first = updateConfig(other, custom);
  assert.ok(first.startsWith(other));
  assert.equal(updateConfig(first, custom), first);
  assert.throws(
    () => updateConfig(first.replace("false", "true"), custom),
    /custom/,
  );
});

test("workspace access is an explicit project-only choice preserved across activation", (t) => {
  const project = mkdtempSync(join(tmpdir(), "coord-opt-in-"));
  t.after(() => rmSync(project, { recursive: true, force: true }));
  const id = install("dist", project);
  assert.equal(
    readFileSync(
      join(releaseDir(id, project), "assets/show-mission-control.html"),
      "utf8",
    ),
    readFileSync("dist/assets/show-mission-control.html", "utf8"),
  );
  const config = () =>
    readFileSync(join(project, ".codex", "config.toml"), "utf8");
  activate(id, process.execPath, project);
  assert.doesNotMatch(config(), /COORDINATOR_WORKSPACE_ROOT/);
  activate(id, process.execPath, project, true);
  assert.ok(
    config().includes(
      `COORDINATOR_WORKSPACE_ROOT = ${JSON.stringify(project)}`,
    ),
  );
  const enabled = config();
  activate(id, process.execPath, project);
  assert.equal(config(), enabled);
  activate(id, process.execPath, project, false);
  assert.doesNotMatch(config(), /COORDINATOR_WORKSPACE_ROOT/);
});

test("upgrade detects stale connections, keeps the same board, and supports rollback", async (t) => {
  const project = mkdtempSync(join(tmpdir(), "coord-release-"));
  t.after(() => rmSync(project, { recursive: true, force: true }));
  const thread = randomUUID();
  async function launch(id) {
    const client = new Client({ name: "release-test", version: "1" });
    t.after(() => client.close());
    await client.connect(
      new StdioClientTransport({
        command: process.execPath,
        args: [join(releaseDir(id, project), "desktop.mjs"), "--stdio"],
        cwd: tmpdir(),
        env: {
          NODE_ENV: "production",
          SKYBRIDGE_TELEMETRY_DISABLED: "1",
          HOME: project,
          COORDINATOR_PROJECT_ROOT: project,
          CODEX_THREAD_ID: thread,
        },
      }),
    );
    return async (name, args = {}) => {
      const result = await client.callTool({ name, arguments: args });
      if (result.isError) throw Error(result.content[0].text);
      return result.structuredContent;
    };
  }
  const first = install("dist", project);
  activate(first, process.execPath, project);
  const a = await launch(first);
  assert.equal((await a("get_server_info")).configuredBuild, first);
  await a("register_session");
  await a("create_task", {
    title: "Keep this",
    criteria: "Survive activation",
  });
  const working = join(project, "dist");
  cpSync(releaseDir(first, project), working, { recursive: true });
  appendFileSync(join(working, "assets", "show-board.html"), "<!-- new -->");
  assert.throws(() => activate("000000000000", process.execPath, project));
  writeFileSync(join(working, "build-id.txt"), digest(working));
  const next = install(working, project);
  assert.notEqual(first, next);
  assert.equal(pinned(project), first);
  activate(next, process.execPath, project);
  const stale = await a("get_server_info");
  assert.equal(stale.loadedBuild, first);
  assert.equal(stale.diskBuild, first);
  assert.equal(stale.configuredBuild, next);
  assert.equal(stale.reloadRequired, true);
  const b = await launch(next);
  assert.equal((await b("get_server_info")).reloadRequired, false);
  assert.equal((await b("get_board")).tasks[0].title, "Keep this");
  activate(first, process.execPath, project);
  assert.equal((await a("get_server_info")).reloadRequired, false);
  assert.equal((await b("get_server_info")).reloadRequired, true);
  appendFileSync(join(releaseDir(next, project), "cli.mjs"), "// changed");
  assert.throws(() => activate(next, process.execPath, project), /contents/);
  assert.equal(pinned(project), first);
});
