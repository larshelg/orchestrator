import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { rmSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { test } from "node:test";
import { z } from "zod";
import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import {
  initPilot,
  openPilot,
  approve,
  pilotAuth,
} from "../dist/cloud-pilot.js";
import { Store } from "../dist/store.js";
import { Workspaces } from "../dist/workspaces.js";
import { digest } from "../dist/workspace-files.js";

function board(t) {
  const path = initPilot();
  const db = openPilot(path);
  t.after(() => {
    db.db.close();
    rmSync(dirname(path), { recursive: true, force: true });
  });
  const lead = randomUUID(),
    worker = randomUUID();
  db.register(lead, undefined, "Lead");
  const { taskId } = db.create(
    lead,
    "Compare two runs",
    "List the differences",
  );
  const { attemptId } = db.assign(lead, taskId, worker, "Cloud");
  return { path, db, lead, worker, attemptId, taskId };
}

test("pilot refuses implicit and ordinary Desktop boards", (t) => {
  const { path } = board(t);
  assert.throws(() => openPilot(undefined));
  const other = join(dirname(path), "other");
  const ordinary = join(other, "pilot.sqlite");
  new Store(ordinary).db.close();
  assert.throws(() => openPilot(ordinary), /initialized/);
});

test("local approval is scoped, expires and cannot be replayed", (t) => {
  const { db, lead, worker, attemptId } = board(t);
  let time = 1000;
  db.now = () => time;
  const auth = pilotAuth(db);
  const pending = auth.register("chat");
  time += 300000;
  assert.throws(() => approve(db, lead, worker, attemptId, pending.challenge));
  const { challenge, proof } = auth.register("chat");
  assert.throws(() => approve(db, randomUUID(), worker, attemptId, challenge));
  assert.throws(() => approve(db, lead, randomUUID(), attemptId, challenge));
  const { expires } = approve(db, lead, worker, attemptId, challenge);
  assert.throws(() => approve(db, lead, worker, attemptId, challenge));
  assert.throws(() =>
    db.claim(pilotAuth(db).identity("chat", proof), attemptId),
  );
  const actor = auth.identity("chat", proof);
  db.claim(actor, attemptId);
  time = expires;
  assert.throws(() => db.progress(actor, attemptId, "late"), /authorization/);
  assert.equal(db.inspectAttempt(lead, attemptId).attempt.progress, null);
});

test("recovery invalidates an approved session before reassignment", (t) => {
  const { db, lead, worker, attemptId, taskId } = board(t);
  const auth = pilotAuth(db),
    { challenge, proof } = auth.register("chat");
  approve(db, lead, worker, attemptId, challenge);
  const actor = auth.identity("chat", proof);
  db.claim(actor, attemptId);
  const { observedEventId } = db.inspectAttempt(lead, attemptId);
  db.recoverAttempt(lead, {
    attemptId,
    observedEventId,
    workerStopped: true,
    inspection: "Stopped",
    partialWork: "None",
    sideEffects: "none",
  });
  assert.throws(() => db.progress(actor, attemptId, "late"), /authorization/);
  const next = db.assign(lead, taskId, worker, "Cloud");
  assert.throws(() => db.claim(actor, next.attemptId), /authorization/);
  assert.throws(
    () => db.finish(actor, attemptId, "completed", "late", "none"),
    /authorization/,
  );
  assert.deepEqual(db.inbox(lead), []);
});

async function connect(t, path, reviewer) {
  const client = new Client({ name: "cloud-test", version: "1" });
  await client.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: reviewer
        ? [resolve("dist/desktop.mjs"), "--stdio"]
        : [resolve("dist/cloud.js"), "serve"],
      env: {
        COORDINATOR_DB: path,
        ...(reviewer
          ? {
              CODEX_THREAD_ID: reviewer,
              NODE_ENV: "production",
              SKYBRIDGE_TELEMETRY_DISABLED: "1",
            }
          : {}),
      },
    }),
  );
  t.after(() => client.close());
  const call = async (name, args = {}, id = "chat") => {
    const r = await client.callTool({
      name,
      arguments: args,
      _meta: { "openai/session": id },
    });
    if (r.isError) throw Error("rejected");
    if (reviewer) return r.structuredContent;
    return z
      .record(z.string(), z.unknown())
      .parse(JSON.parse(r.content[0].text));
  };
  return { client, call };
}

test("native cloud uploads bind the scope, grant, bytes and commit without exposing local paths", async (t) => {
  const { path, db, lead, worker, attemptId } = board(t);
  const ws = new Workspaces(db, resolve("."));
  const plan = ws.prepare(lead, {
    attemptId,
    kind: "cloud_sandbox",
    paths: ["test/demo.test.mjs"],
  });
  const { call } = await connect(t, path);
  const { proof, challenge } = await call("register_session");
  approve(db, lead, worker, attemptId, challenge);
  const access = { proof, attemptId };
  const { workspace } = await call("claim_task", access);
  assert.equal(workspace.base, plan.base);
  assert.equal(workspace.directory, undefined);
  const file = {
    path: "test/demo.test.mjs",
    content: "demo\n",
    sha256: digest("demo\n"),
  };
  const submission = {
    ...access,
    base: plan.base,
    tree: plan.tree,
    files: [file],
    final: true,
  };
  await assert.rejects(call("submit_changes", submission, "other"));
  for (const bad of [
    { ...file, sha256: "wrong" },
    { ...file, path: "README.md" },
    { ...file, content: proof, sha256: digest(proof) },
  ])
    await assert.rejects(
      call("submit_changes", { ...submission, files: [bad] }),
    );
  const sealed = await call("submit_changes", submission);
  assert.equal(sealed.files[0].sha256, file.sha256);
  assert.deepEqual(await call("submit_changes", submission), sealed);
  assert.equal(
    ws.inspect(lead, attemptId, true).changes[0].content,
    file.content,
  );
  await call("complete_task", {
    ...access,
    summary: "done",
    evidence: "verified",
  });
  await assert.rejects(call("submit_changes", submission));
});

test("native stdio exposes only the seven pilot actions and binds proof, chat and attempt", async (t) => {
  const { path, db, lead, worker, attemptId } = board(t);
  const { client, call } = await connect(t, path);
  const { tools } = await client.listTools();
  assert.deepEqual(tools.map((x) => x.name).sort(), [
    "claim_task",
    "complete_task",
    "fail_task",
    "register_session",
    "report_blocker",
    "submit_changes",
    "update_progress",
  ]);
  assert(tools.every((x) => x.annotations.readOnlyHint === false));
  await assert.rejects(call("register_session", {}, ""));
  const { proof, challenge } = await call("register_session");
  const input = { proof, attemptId };
  await assert.rejects(call("claim_task", input));
  approve(db, lead, worker, attemptId, challenge);
  await assert.rejects(call("claim_task", input, "other"));
  await assert.rejects(call("claim_task", { ...input, proof: "0".repeat(48) }));
  const second = randomUUID(),
    task = db.create(lead, "Second", "Independent");
  const next = db.assign(lead, task.taskId, second, "Other");
  await assert.rejects(
    call("claim_task", { ...input, attemptId: next.attemptId }),
  );
  assert.equal((await call("claim_task", input)).title, "Compare two runs");
  await assert.rejects(call("update_progress", { ...input, detail: proof }));
  await call("report_blocker", { ...input, detail: "Missing data" });
  await call("update_progress", { ...input, detail: "Found data" });
  const report = {
    ...input,
    summary: "One changed",
    evidence: "Run B differs",
  };
  const receipt = await call("complete_task", report);
  assert.deepEqual(await call("complete_task", report), receipt);
  await assert.rejects(
    call("complete_task", { ...report, summary: "Conflict" }),
  );
  assert.equal(db.inbox(lead).length, 2);
  assert.equal(db.inbox(lead)[1].sender, worker);
  db.acknowledge(lead, receipt.messageId, "accept", "Verified");
  await assert.rejects(call("complete_task", report));
  const other = await call("register_session", {}, "other");
  approve(db, lead, second, next.attemptId, other.challenge);
  const args = { attemptId: next.attemptId, proof: other.proof };
  await call("claim_task", args, "other");
  await call(
    "fail_task",
    { ...args, summary: "Failed", evidence: "Missing input" },
    "other",
  );
  assert.equal(db.inbox(lead).at(-1).kind, "failed");
  assert(!JSON.stringify(db.board(lead)).includes(proof));
});

test("one Orchestrator isolates two simultaneous grants and reviews both children before reporting", async (t) => {
  const { path, db, lead } = board(t);
  const reviewer = randomUUID();
  const objective = db.delegate(
    lead,
    "Compare",
    "Two independent datasets",
    "Check both",
    reviewer,
    "Analyst",
  );
  db.claim(reviewer, objective.attemptId);
  const { call } = await connect(t, path);
  const workers = [randomUUID(), randomUUID()];
  const [a, b] = await Promise.all(
    workers.map(async (worker, i) => {
      const { taskId } = db.create(reviewer, `Data ${i}`, "Give evidence");
      const { attemptId } = db.assign(reviewer, taskId, worker, `Analyst ${i}`);
      const { challenge, proof } = await call("register_session", {}, worker);
      assert.throws(
        () => approve(db, lead, worker, attemptId, challenge),
        /authorization/,
      );
      approve(db, reviewer, worker, attemptId, challenge);
      return { attemptId, proof };
    }),
  );
  const duplicate = await call("register_session", {}, workers[0]);
  assert.throws(
    () => approve(db, reviewer, workers[1], b.attemptId, duplicate.challenge),
    /authorization/,
  );
  await assert.rejects(call("claim_task", a, workers[1]));
  await assert.rejects(
    call("claim_task", { ...a, attemptId: b.attemptId }, workers[0]),
  );
  await Promise.all([
    call("claim_task", a, workers[0]),
    call("claim_task", b, workers[1]),
  ]);
  const report = { ...a, summary: "A", evidence: "First" };
  const [one, blocker] = await Promise.all([
    call("complete_task", report, workers[0]),
    call("report_blocker", { ...b, detail: "Missing value" }, workers[1]),
  ]);
  assert.equal(db.inbox(reviewer).length, 2);
  assert.deepEqual(db.inbox(lead), []);
  assert.throws(() =>
    db.acknowledge(lead, one.messageId, "accept", "Wrong reviewer"),
  );
  db.acknowledge(reviewer, one.messageId, "accept", "Verified A");
  db.acknowledge(reviewer, blocker.messageId, "ack", "Provided");
  const integrate = () =>
    db.finish(reviewer, objective.attemptId, "completed", "Both", "Combined");
  assert.throws(integrate, /Resolve open/);
  await call("update_progress", { ...b, detail: "Resolved" }, workers[1]);
  const two = await call(
    "complete_task",
    { ...b, summary: "B", evidence: "Second" },
    workers[1],
  );
  assert.throws(integrate, /Resolve open/);
  db.acknowledge(reviewer, two.messageId, "accept", "Verified B");
  const { messageId } = integrate();
  assert.equal(db.inbox(lead).length, 1);
  db.acknowledge(lead, messageId, "accept", "Verified both");
  assert.equal(db.inspectAttempt(lead, objective.attemptId).taskState, "done");
});

test("restarted adapter rejects the old proof and reconciles a lost report response", async (t) => {
  const { path, db, lead, worker, attemptId } = board(t);
  const original = await connect(t, path);
  const { challenge, proof } = await original.call("register_session");
  approve(db, lead, worker, attemptId, challenge);
  await original.call("claim_task", { attemptId, proof });
  await original.call("update_progress", {
    attemptId,
    proof,
    detail: "Saved checkpoint",
  });
  await original.client.close();
  const resumed = await connect(t, path);
  await assert.rejects(
    resumed.call("update_progress", {
      attemptId,
      proof,
      detail: "Wrong process",
    }),
  );
  assert.equal(
    db.inspectAttempt(lead, attemptId).attempt.progress,
    "Saved checkpoint",
  );
  const fresh = await resumed.call("register_session");
  approve(db, lead, worker, attemptId, fresh.challenge);
  const report = {
    attemptId,
    proof: fresh.proof,
    summary: "Verified",
    evidence: "Checkpoint",
  };
  // Deliberately discard the response and recover the receipt from another connection.
  await resumed.call("complete_task", report);
  await resumed.client.close();
  const observer = openPilot(path);
  try {
    const { receipt } = observer.inspectAttempt(lead, attemptId);
    assert.equal(receipt.messageId, observer.inbox(lead)[0].id);
    assert.equal(observer.inbox(lead).length, 1);
    const restarted = await connect(t, path);
    await assert.rejects(restarted.call("complete_task", report));
    observer.acknowledge(lead, receipt.messageId, "accept", "Observed");
    assert.equal(observer.inbox(lead).length, 0);
  } finally {
    observer.db.close();
  }
});

test("cloud completion racing local recovery has exactly one committed outcome", async (t) => {
  const { path, db, lead, worker, attemptId } = board(t);
  const [cloud, local] = await Promise.all([
    connect(t, path),
    connect(t, path, lead),
  ]);
  const { challenge, proof } = await cloud.call("register_session");
  approve(db, lead, worker, attemptId, challenge);
  await cloud.call("claim_task", { attemptId, proof });
  const { observedEventId } = db.inspectAttempt(lead, attemptId);
  const report = { attemptId, proof, summary: "Complete", evidence: "Saved" };
  const recovery = {
    attemptId,
    observedEventId,
    workerStopped: true,
    inspection: "Synthetic late reply",
    partialWork: "None",
    sideEffects: "none",
  };
  const [finish, recover] = await Promise.allSettled([
    cloud.call("complete_task", report),
    local.call("recover_attempt", recovery),
  ]);
  assert.notEqual(finish.status, recover.status);
  const snapshot = db.inspectAttempt(lead, attemptId);
  assert.equal(
    snapshot.attempt.outcome,
    finish.status === "fulfilled" ? "completed" : "abandoned",
  );
  if (finish.status === "fulfilled") {
    assert.deepEqual(await cloud.call("complete_task", report), finish.value);
    assert.equal(db.inbox(lead).length, 1);
    assert.equal(snapshot.receipt.messageId, db.inbox(lead)[0].id);
  } else {
    await assert.rejects(cloud.call("complete_task", report));
    assert.equal(snapshot.current, false);
    assert.equal(db.inbox(lead).length, 0);
  }
  assert.equal(db.one("pragma integrity_check").integrity_check, "ok");
});
