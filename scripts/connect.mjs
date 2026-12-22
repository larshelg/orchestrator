import { verifyDesktopWorker } from "./verify-desktop-worker.mjs";
import { randomUUID } from "node:crypto";
import { visibleTo } from "../src/desktop-catalog.ts";
import { verifyCloud } from "./cloud-catalog.mjs";
import { execFileSync } from "node:child_process";
import { realpathSync, existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import assert from "node:assert/strict";
import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import { z } from "zod";
import {
  root,
  install,
  pinned,
  activate,
  releaseDir,
  checkRelease,
  localLaunch,
} from "./installation.mjs";

const [mode, requested, ...other] = process.argv.slice(2);
const verify = mode === "--verify" && !requested;
const workspaceOption = z
  .enum(["0", "1"])
  .optional()
  .parse(process.env.COORDINATOR_ENABLE_WORKSPACES);
if (mode && !verify && (mode !== "--activate" || !requested || other.length))
  throw Error("Use pnpm run connect or pnpm run activate BUILD_ID.");
const previous = pinned();
const id = verify ? previous : (requested ?? install(join(root, "dist")));
if (!id) throw Error("No project release. Run pnpm run connect first.");
const dir = releaseDir(id);
checkRelease(dir, id);
const node = "/opt/homebrew/bin/node";
const command =
  existsSync(node) && realpathSync(node) === realpathSync(process.execPath)
    ? node
    : process.execPath;

// Verify the installed bytes and the reviewed allowlist before changing the project pin.
const args = [join(dir, "desktop.mjs"), "--stdio"];
const toolNames = z.array(z.string());
const allowed = toolNames.parse(
  JSON.parse(readFileSync(join(dir, "tools.json"), "utf8")),
);
function verifyConfig() {
  const config = z
    .object({
      enabled: z.boolean(),
      enabled_tools: toolNames,
      disabled_tools: toolNames.nullish(),
      transport: z.object({
        type: z.string(),
        command: z.string(),
        args: z.array(z.string()),
        env: z.record(z.string(), z.string()),
      }),
    })
    .parse(
      JSON.parse(
        execFileSync("codex", ["mcp", "get", "coordinator", "--json"], {
          cwd: root,
          encoding: "utf8",
        }),
      ),
    );
  const t = config.transport;
  assert.ok(
    config.enabled && t.type === "stdio",
    "Coordinator must be enabled over stdio.",
  );
  assert.equal(realpathSync(t.command), realpathSync(command));
  assert.deepEqual(
    t.args,
    args,
    "Codex did not select the pinned release. Check project trust.",
  );
  assert.equal(t.env.COORDINATOR_BUILD, id);
  assert.equal(t.env.COORDINATOR_PROJECT_ROOT, root);
  assert.equal(
    t.env.COORDINATOR_WORKSPACE_ROOT,
    localLaunch().env.COORDINATOR_WORKSPACE_ROOT,
  );
  assert.equal(t.env.NODE_ENV, "production");
  assert.deepEqual(config.enabled_tools, allowed);
  assert.ok(!config.disabled_tools?.some((name) => allowed.includes(name)));
  return t;
}
for (const mode of ["oauth", "private"]) {
  const cloud = verifyCloud(id, previous, root, mode);
  if (cloud.state === "unavailable") {
    console.log("Cloud mode unavailable:", mode);
    continue;
  }
  console.log(
    "Verified",
    mode,
    cloud.count,
    "local cloud tools. Catalog",
    cloud.id,
  );
  if (cloud.state === "refresh")
    console.log(
      "New or changed catalog. Refresh the matching private app after authorized startup.",
    );
  console.log(
    "Remote catalog unverified. Refresh on any mode change and verify the seven tools from a fresh Worker.",
  );
}
const effective = verify ? verifyConfig() : undefined;
const legacyCatalog = allowed.includes("show_greeting");
const client = new Client({ name: "coordinator-install", version: "1" });
try {
  await client.connect(
    new StdioClientTransport({
      command: effective?.command ?? command,
      args,
      cwd: tmpdir(),
      env: {
        NODE_ENV: "production",
        SKYBRIDGE_TELEMETRY_DISABLED: "1",
        ...effective?.env,
        COORDINATOR_DB: ":memory:",
        CODEX_THREAD_ID: randomUUID(),
      },
    }),
  );
  if (!legacyCatalog) {
    const initial = (await client.listTools()).tools.map((t) => t.name).sort();
    // Existing pins can predate startup discovery. Require it on new installs.
    const older =
      (verify || requested) && !initial.includes("show_mission_control");
    assert.deepEqual(
      initial,
      older
        ? ["get_server_info", "register_session"]
        : ["get_server_info", "register_session", "show_mission_control"],
    );
    const registered = await client.callTool({
      name: "register_session",
      arguments: {},
    });
    assert.equal(registered.structuredContent?.session.role, "coordinator");
  }
  const { tools } = await client.listTools();
  assert.deepEqual(
    tools.map((t) => t.name).sort(),
    legacyCatalog
      ? allowed
      : allowed.filter((name) => visibleTo("coordinator", name)),
    "Review scripts/tools.json when changing the MCP tool set.",
  );
  const info = await client.callTool({
    name: "get_server_info",
    arguments: {},
  });
  assert.equal(info.structuredContent?.loadedBuild, id);
  assert.equal(info.structuredContent.reloadRequired, false);
  if (verify) assert.equal(info.structuredContent.configuredBuild, id);
  // Verify exactly the views shipped with this pin, including legacy releases.
  assert(allowed.includes("show_board"));
  for (const name of allowed.filter((name) => name.startsWith("show_"))) {
    const uri = tools.find((tool) => tool.name === name)._meta.ui.resourceUri;
    const { contents } = await client.readResource({ uri });
    assert.match(contents[0].text, /<script type="module">/);
    if (allowed.includes("show_mission_control"))
      assert.deepEqual(contents[0]._meta.ui.csp, {
        resourceDomains: [],
        connectDomains: [],
      });
  }
  console.log("Verified", tools.length, "tools and offline resources.");
} finally {
  await client.close();
}
if (!legacyCatalog) {
  const count = await verifyDesktopWorker(
    effective?.command ?? command,
    args[0],
    allowed,
  );
  console.log("Verified", count, "dedicated Desktop Worker tools.");
}
if (!verify) {
  activate(
    id,
    command,
    root,
    workspaceOption === undefined ? undefined : workspaceOption === "1",
  );
  verifyConfig();
}
console.log("Project pin:", id, "— verify get_server_info in the target chat.");
if (previous && previous !== id)
  console.log(
    "Previous build",
    previous,
    "— check schema compatibility before rollback. Follow README recovery instructions.",
  );
