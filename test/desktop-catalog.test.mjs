import { z } from "zod";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test } from "node:test";
import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import { visibleTo } from "../dist/desktop-catalog.js";

const union = z
  .array(z.string())
  .parse(JSON.parse(readFileSync("scripts/tools.json", "utf8")));
const workerTools = [
  "ack_message",
  "claim_task",
  "collect_changes",
  "complete_task",
  "fail_task",
  "get_inbox",
  "get_server_info",
  "inspect_attempt",
  "register_session",
  "report_blocker",
  "send_message",
  "update_progress",
];
function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), "desktop-catalog-"));
  const clients = [];
  t.after(async () => {
    await Promise.all(clients.map((c) => c.close()));
    rmSync(dir, { recursive: true, force: true });
  });
  return async (id, dedicated = false, onChanged) => {
    const client = new Client(
      { name: "catalog", version: "1.0.0" },
      onChanged ? { listChanged: { tools: { onChanged, debounceMs: 0 } } } : {},
    );
    clients.push(client);
    await client.connect(
      new StdioClientTransport({
        command: process.execPath,
        args: [
          resolve("dist/desktop.mjs"),
          "--stdio",
          ...(dedicated ? ["--worker"] : []),
        ],
        cwd: tmpdir(),
        env: {
          COORDINATOR_DB: join(dir, "board.sqlite"),
          NODE_ENV: "production",
          SKYBRIDGE_TELEMETRY_DISABLED: "1",
          ...(id ? { CODEX_THREAD_ID: id } : {}),
        },
      }),
    );
    return {
      list: async () =>
        (await client.listTools()).tools.map((tool) => tool.name).sort(),
      call: async (name, args = {}) => {
        const r = await client.callTool({ name, arguments: args });
        if (r.isError) throw Error(r.content[0].text);
        return r.structuredContent;
      },
    };
  };
}

test("fresh, cached, paired and reconnected Desktop catalogs follow the verified role", async (t) => {
  const open = fixture(t);
  const owner = randomUUID(),
    worker = randomUUID(),
    team = randomUUID();
  const reviewer = await open(owner),
    waiting = await open(worker),
    pair = await open();
  const bootstrap = [
    "get_server_info",
    "register_session",
    "show_mission_control",
  ];
  const cached = await waiting.list();
  assert.deepEqual(cached, bootstrap);
  assert.deepEqual(await pair.list(), bootstrap);
  assert.deepEqual(await reviewer.list(), bootstrap);
  await assert.rejects(
    reviewer.call("show_mission_control"),
    /register_session/,
  );
  await reviewer.call("register_session");
  const lead = await reviewer.list();
  assert.deepEqual(
    lead,
    union.filter((n) => visibleTo("coordinator", n)),
  );
  assert(!lead.includes("show_greeting"));
  assert(lead.includes("show_mission_control"));
  assert(!existsSync("dist/assets/show-greeting.html"));
  const { taskId } = await reviewer.call("create_task", {
    title: "Check",
    criteria: "Proof",
  });
  const a = await reviewer.call("assign_task", {
    taskId,
    workerId: worker,
    label: "worker",
  });
  assert.deepEqual(cached, bootstrap);
  assert.deepEqual(await waiting.list(), workerTools);
  await pair.call("register_session", { pairingCode: a.pairingCode });
  assert.deepEqual(await pair.list(), workerTools);
  assert.deepEqual(await (await open(worker)).list(), workerTools);
  await assert.rejects(
    waiting.call("create_task", { title: "Denied", criteria: "Denied" }),
    /role/,
  );
  await assert.rejects(pair.call("get_board"), /role/);
  await assert.rejects(pair.call("show_mission_control"), /role/);
  await reviewer.call("delegate_objective", {
    title: "Team",
    scope: "Tests",
    criteria: "Pass",
    orchestratorId: team,
    label: "Review",
  });
  const orchestration = await (await open(team)).list();
  assert.deepEqual(
    orchestration,
    union.filter((n) => visibleTo("orchestrator", n)),
  );
  assert(!orchestration.includes("apply_integration"));
  assert(orchestration.includes("show_mission_control"));
  assert.deepEqual(
    [...new Set([...lead, ...orchestration, ...workerTools])].sort(),
    union,
  );
});

test("a dedicated Desktop Worker connection never bootstraps a reviewer or serves reviewer calls", async (t) => {
  const open = fixture(t);
  const worker = randomUUID(),
    owner = randomUUID();
  const waiting = await open(worker, true),
    lead = await open(owner);
  assert.deepEqual(await waiting.list(), workerTools);
  await assert.rejects(
    waiting.call("register_session"),
    /assigned Desktop Worker/,
  );
  await lead.call("register_session");
  const scoped = await open(owner, true);
  await assert.rejects(
    scoped.call("register_session"),
    /assigned Desktop Worker/,
  );
  await assert.rejects(scoped.call("get_board"), /Worker connection/);
  await assert.rejects(
    scoped.call("show_mission_control"),
    /Worker connection/,
  );
  await assert.rejects(scoped.call("get_inbox"), /assigned Desktop Worker/);
  const { taskId } = await lead.call("create_task", {
    title: "Check",
    criteria: "Proof",
  });
  const { attemptId } = await lead.call("assign_task", {
    taskId,
    workerId: worker,
    label: "worker",
  });
  assert.equal((await waiting.call("register_session")).session.role, "worker");
  assert.equal(
    (await waiting.call("claim_task", { attemptId })).attemptId,
    attemptId,
  );
  await assert.rejects(waiting.call("get_board"), /Worker connection/);
  assert.deepEqual(await (await open(worker, true)).list(), workerTools);
});

test("a subscribed client refreshes a cached bootstrap list when a waiting Worker registers", {
  timeout: 5000,
}, async (t) => {
  const open = fixture(t);
  const lead = await open(randomUUID()),
    worker = randomUUID();
  const changed = Promise.withResolvers();
  const waiting = await open(worker, false, (error, tools) =>
    error
      ? changed.reject(error)
      : changed.resolve(tools.map((t) => t.name).sort()),
  );
  assert.deepEqual(await waiting.list(), [
    "get_server_info",
    "register_session",
    "show_mission_control",
  ]);
  await lead.call("register_session");
  const { taskId } = await lead.call("create_task", {
    title: "Change",
    criteria: "Verify",
  });
  await lead.call("assign_task", {
    taskId,
    workerId: worker,
    label: "Waiting",
  });
  await waiting.call("register_session");
  assert.deepEqual(await changed.promise, workerTools);
});
