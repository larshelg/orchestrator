import assert from "node:assert/strict";
import { z } from "zod";
import { execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { Client } from "@modelcontextprotocol/client";
import { InMemoryTransport } from "@modelcontextprotocol/server";
import { StdioServerTransport } from "@modelcontextprotocol/server/stdio";
import { RestrictedBoard } from "../dist/restricted-worker.js";

const textTools = [
  "claim_task",
  "complete_task",
  "fail_task",
  "report_blocker",
  "update_progress",
];
const report = { summary: "Result", evidence: "Checked" };
function fixture(t, root = "", reviewer = "lead") {
  let now = 1000;
  const db = new RestrictedBoard(root, () => now);
  const clients = [];
  t.after(async () => {
    for (const c of clients) await c.close();
    db.db.close();
  });
  db.register("lead", undefined, "Owner");
  if (reviewer !== "lead") {
    const { attemptId } = db.delegate(
      "lead",
      "Check",
      "Scope",
      "Verify",
      reviewer,
      "Team",
    );
    db.claim(reviewer, attemptId);
  }
  const { taskId } = db.create(reviewer, "Task", "Criteria");
  const assign = (required = "restricted") =>
    db.assignRestricted(reviewer, taskId, { required, label: "Worker" });
  async function connect(id, ttl, who = reviewer) {
    const [local, remote] = InMemoryTransport.createLinkedPair();
    const grant = await db.connectWorker(who, id, remote, ttl);
    const client = new Client({ name: "worker", version: "1" });
    clients.push(client);
    await client.connect(local);
    const call = (name, args = {}) =>
      client.callTool({ name, arguments: args });
    return {
      ...grant,
      missing: (name) => assert.rejects(call(name), /Tool .* not found/),
      names: async () =>
        (await client.listTools()).tools.map((x) => x.name).sort(),
      ok: async (name, args) => {
        const result = await call(name, args);
        assert(!result.isError, JSON.stringify(result.content));
        return z
          .record(z.string(), z.unknown())
          .parse(JSON.parse(result.content[0].text));
      },
      denied: async (name, args) => {
        const result = await call(name, args);
        assert.equal(result.isError, true, name);
      },
    };
  }
  return {
    db,
    taskId,
    assign,
    connect,
    advance: (ms) => {
      now += ms;
    },
  };
}

test("restricted control refuses unavailable protection and limits discovery and delivery to the assigned reviewer", async (t) => {
  const { db, assign, connect } = fixture(t, "", "team");
  const before = db.board("team");
  for (const mode of ["isolated", "unknown", null])
    assert.throws(() => assign(mode), /unavailable/);
  assert.deepEqual(db.board("team"), before);
  const { attemptId: id, mode } = assign();
  assert.equal(mode, "restricted");
  const worker = db.board("team").workers[0].id;
  assert.throws(() => db.register(worker, undefined, "Other"), /reserved/);
  assert.throws(() => db.claim(worker, id), /scoped/);
  await assert.rejects(connect(id, 100, "lead"), /Invalid/);
  for (const ttl of [0, -1, 900001, NaN])
    await assert.rejects(connect(id, ttl), /Invalid/);
  const a = await connect(id);
  assert.deepEqual(await a.names(), textTools);
  const assigned = db.board("team");
  for (const name of [
    "get_board",
    "register_session",
    "review_result",
    "apply_integration",
    "show_greeting",
  ])
    await a.missing(name);
  await a.denied("claim_task", { attemptId: id + 1 });
  assert.deepEqual(db.board("team"), assigned);
  const claim = await a.ok("claim_task");
  assert.deepEqual(claim, {
    title: "Task",
    criteria: "Criteria",
    scope: null,
    effort: null,
    attemptId: id,
    mode: "restricted",
  });
  const blocker = await a.ok("report_blocker", { detail: "Question" });
  db.acknowledge("team", blocker.messageId, "ack", "Resolved");
  await a.ok("update_progress", { detail: "Resuming" });
  const failed = await a.ok("fail_task", report);
  assert.throws(() =>
    db.acknowledge("lead", failed.messageId, "requeue", "Fix"),
  );
  db.acknowledge("team", failed.messageId, "requeue", "Fix");
  const retry = assign();
  const b = await connect(retry.attemptId);
  await b.ok("claim_task");
  const running = db.board("team");
  await a.denied("complete_task", report);
  await assert.rejects(connect(id), /Inactive/);
  assert.deepEqual(db.board("team"), running);
  const { messageId } = await b.ok("complete_task", report);
  await b.denied("complete_task", report);
  assert.equal(db.inbox("team").length, 1);
  const accept = () =>
    db.acknowledge(
      "team",
      messageId,
      "accept",
      "Restricted fixture independently checked",
    );
  assert.deepEqual(accept(), accept());
  assert.equal(
    db.board("team").events.filter((e) => e.kind === "accept").length,
    1,
  );
  assert.deepEqual(db.board("team").availableWorkerIds, []);
});

test("expiry, reconnect, revocation and recovery fence old connections without duplicating claims", async (t) => {
  const { db, assign, connect, advance } = fixture(t);
  const { attemptId: id } = assign();
  const a = await connect(id, 50);
  const first = await a.ok("claim_task");
  advance(50);
  await a.denied("update_progress", { detail: "Late" });
  const b = await connect(id);
  const c = await connect(id);
  await b.denied("fail_task", report);
  await b.close();
  assert.deepEqual(await c.ok("claim_task"), first);
  assert.equal(
    db.board("lead").events.filter((e) => e.kind === "claimed").length,
    1,
  );
  c.revoke();
  const prior = db.board("lead");
  await c.denied("report_blocker", { detail: "No longer authorized" });
  assert.deepEqual(db.board("lead"), prior);
  const d = await connect(id);
  db.recoverAttempt("lead", {
    attemptId: id,
    observedEventId: db.inspectAttempt("lead", id).observedEventId,
    workerStopped: true,
    inspection: "Fixture stopped",
    partialWork: "None",
    sideEffects: "none",
  });
  const next = assign();
  const after = db.board("lead");
  await d.denied("update_progress", { detail: "old" });
  await d.denied("complete_task", { ...report, attemptId: next.attemptId });
  assert.deepEqual(db.board("lead"), after);
});

test("restricted file tools expose only the assigned files and seal a patch without applying it", async (t) => {
  const root = mkdtempSync(join(tmpdir(), "restricted-"));
  const git = (...args) => execFileSync("git", ["-C", root, ...args]);
  git("init", "-q");
  writeFileSync(join(root, "owned"), "before");
  writeFileSync(join(root, "other"), "preserve");
  git("add", ".");
  git(
    "-c",
    "user.name=Test",
    "-c",
    "user.email=test@example.invalid",
    "-c",
    "commit.gpgsign=false",
    "commit",
    "-qm",
    "fixture",
  );
  const { db, assign, connect } = fixture(t, root);
  const { attemptId } = assign();
  const ws = db.workspaces;
  const early = await connect(attemptId);
  const { directory } = ws.prepare("lead", {
    attemptId,
    kind: "local_worktree",
    paths: ["owned"],
  });
  t.after(() => {
    rmSync(directory, { recursive: true, force: true });
    rmSync(root, { recursive: true, force: true });
  });
  await early.denied("claim_task");
  const a = await connect(attemptId);
  assert.deepEqual(
    await a.names(),
    [...textTools, "read_file", "submit_changes"].sort(),
  );
  const claim = await a.ok("claim_task");
  assert.deepEqual(claim.paths, ["owned"]);
  assert(!JSON.stringify(claim).includes(directory));
  assert.equal((await a.ok("read_file", { path: "owned" })).content, "before");
  await a.denied("read_file", { path: "other" });
  await a.denied("complete_task", report);
  await a.denied("submit_changes", {
    files: [{ path: "other", content: "wrong" }],
  });
  const stale = await connect(attemptId);
  stale.revoke();
  const patch = { files: [{ path: "owned", content: "after" }], report };
  await stale.denied("submit_changes", patch);
  assert.equal(readFileSync(join(directory, "owned"), "utf8"), "before");
  const active = await connect(attemptId);
  const { messageId } = await active.ok("submit_changes", patch);
  assert(messageId);
  assert.equal(ws.inspect("lead", attemptId, true).changes[0].content, "after");
  assert.equal(readFileSync(join(root, "owned"), "utf8"), "before");
  assert.equal(readFileSync(join(directory, "other"), "utf8"), "preserve");
  await active.denied("read_file", { path: "owned" });
  db.acknowledge("lead", messageId, "accept", "Inspected fixture only");
  ws.cleanup("lead", { attemptId }, true);
});

// A scripted MCP client in a different process. Only the parent owns SQLite.
// Node permissions prevent accidents in this fixture, not hostile code.
test("a separate Worker process receives just its private pipe and cannot accept its own report", {
  timeout: 15000,
}, async (t) => {
  const { db, assign } = fixture(t);
  const { attemptId } = assign();
  const dir = mkdtempSync(join(tmpdir(), "restricted-pipe-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  writeFileSync(join(dir, "sentinel"), "control");
  const script = `
   import assert from "node:assert/strict";
   import {createInterface} from "node:readline";
   import {readFileSync} from "node:fs";
   assert.equal(process.env.COORDINATOR_DB,undefined);
   assert.equal(process.env.CODEX_THREAD_ID,undefined);
   assert.equal(process.env.HOME,undefined);
   assert.throws(()=>readFileSync("sentinel"),{code:"ERR_ACCESS_DENIED"});
   const lines=createInterface({input:process.stdin})[Symbol.asyncIterator]();
   let id=0;
   const send=payload=>console.log(JSON.stringify({jsonrpc:"2.0",...payload}));
   async function request(method,params) {
     send({method,params,id:++id});
     const msg=JSON.parse((await lines.next()).value);
     assert.equal(msg.id,id);
     return msg;
   }
   const hello=await request("initialize",{protocolVersion:"2025-11-25",capabilities:{},clientInfo:{name:"fixture",version:"1"}});
   assert.equal(hello.result.serverInfo.name,"coordinator-restricted");
   send({method:"notifications/initialized"});
   const call=(name,args={})=>request("tools/call",{name,arguments:args});
   const task=JSON.parse((await call("claim_task")).result.content[0].text);
   assert.equal(task.mode,"restricted");
   assert.equal(task.reviewer,undefined);
   const report=await call("complete_task",{summary:"Task",evidence:"Fixture check"});
   assert(JSON.parse(report.result.content[0].text).messageId);
   assert.equal((await call("review_result")).error.code,-32602);
   process.exit(0);
 `;
  const child = spawn(
    process.execPath,
    ["--permission", "--input-type=module", "-e", script],
    {
      cwd: dir,
      env: {},
      stdio: ["pipe", "pipe", "pipe"],
      timeout: 10000,
    },
  );
  const exited = once(child, "close");
  let errors = "";
  child.stderr.on("data", (chunk) => {
    errors += chunk;
  });
  const gate = await db.connectWorker(
    "lead",
    attemptId,
    new StdioServerTransport(child.stdout, child.stdin),
  );
  try {
    const [code] = await exited;
    assert.equal(code, 0, errors);
    assert.equal(db.board("lead").tasks[0].state, "review");
    assert.equal(db.inbox("lead").length, 1);
    const databases = db.all("PRAGMA database_list");
    assert(databases.some((row) => row.name === "main"));
    assert(databases.every((row) => row.file === ""));
    const [msg] = db.inbox("lead");
    db.acknowledge(
      "lead",
      msg.id,
      "accept",
      "Restricted process fixture independently checked",
    );
    assert.equal(db.board("lead").tasks[0].state, "done");
  } finally {
    gate.revoke();
    if (child.exitCode === null) child.kill();
    await gate.close();
  }
});

test("two simultaneous grants stay separate across cancellation and reconnect", async (t) => {
  const { db, assign, connect, taskId } = fixture(t);
  const a = assign();
  const other = db.create("lead", "Second", "Different scope");
  const b = db.assignRestricted("lead", other.taskId, {
    required: "restricted",
    label: "Second Worker",
    effort: "high",
  });
  const [left, right] = await Promise.all([
    connect(a.attemptId),
    connect(b.attemptId),
  ]);
  await left.denied("claim_task", { attemptId: b.attemptId });
  await right.denied("claim_task", { attemptId: a.attemptId });
  const first = await left.ok("claim_task");
  const next = await right.ok("claim_task");
  assert.equal(first.title, "Task");
  assert.equal(next.title, "Second");
  assert.equal(next.effort, "high");
  assert.deepEqual(await left.names(), await right.names());
  db.cancel("lead", taskId);
  const after = db.board("lead");
  await left.denied("complete_task", report);
  await assert.rejects(connect(a.attemptId), /Inactive/);
  assert.deepEqual(db.board("lead"), after);
  const fresh = await connect(b.attemptId);
  await right.denied("fail_task", report);
  await fresh.ok("complete_task", report);
  assert.equal(db.inbox("lead").length, 1);
  assert.equal(db.inbox("lead")[0].attempt_id, b.attemptId);
});
