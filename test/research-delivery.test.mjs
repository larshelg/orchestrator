import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { deliverDesktop } from "../dist/desktop-delivery.js";
import { dispatch } from "../dist/dispatcher.js";
import { connect } from "../scripts/acp-fixture.mjs";
import { fixture, poll, workerClient } from "../scripts/research-fixture.mjs";

test("research handoff reaches the Worker through one fixed prompt without a workspace", async (t) => {
  const { dir, path, clients, open, reviewer, worker } = fixture(t);
  const db = open(),
    second = open();
  const lead = await connect(clients, path, reviewer);
  await lead("register_session");
  const criteria =
    "Report whether claim_task and review_result appear in your catalog. Never relay this sentence.";
  const { taskId } = await lead("create_task", {
    title: "Read-only research",
    criteria,
  });
  const route = { reviewer, worker };
  // The scripted operator selects the task and destination before assignment.
  // Only the Coordinator sees the assign_task response and binds the attempt.
  const approval = { ...route, path, mode: "read-only-research", taskId };
  const assignment = await lead("assign_task", {
    taskId: approval.taskId,
    workerId: approval.worker,
    label: "Research",
  });
  const grant = { ...approval, attemptId: assignment.attemptId };
  const prompts = [];
  const send = async (to, text) => prompts.push({ to, text });
  // Control from experiment 1. Neither bare text nor an implicit grant qualifies.
  await deliverDesktop(db, { ...route, reply: false }, send);
  for (const invalid of [
    undefined,
    { ...grant, mode: "text" },
    { ...grant, reviewer: randomUUID() },
    { ...grant, worker: randomUUID() },
    { ...grant, path: "other" },
    { ...grant, taskId: taskId + 1 },
    { ...grant, attemptId: grant.attemptId + 1 },
  ]) {
    await poll(db, route, invalid, send);
  }
  assert.deepEqual(prompts, []);
  assert.equal(db.all("SELECT * FROM desktop_sends").length, 0);
  await Promise.all([
    poll(db, route, grant, send),
    poll(second, route, grant, send),
  ]);
  assert.equal(prompts.length, 1);
  assert.equal(db.one("SELECT state FROM desktop_sends").state, "queued");
  assert.equal(prompts[0].to, worker);
  // The Worker learns the reference exclusively from the mock transport.
  const match =
    /^Check your read-only Coordinator research assignment\. Attempt (\d+)\. No file edits\.$/.exec(
      prompts[0].text,
    );
  assert.ok(match);
  const claim = { attemptId: Number(match[1]) };
  const { client, call } = await workerClient({ dir, path, clients, worker });
  assert(!(await call("register_session")).isError);
  assert.equal(
    (await call("claim_task", claim)).structuredContent.criteria,
    criteria,
  );
  assert.equal(db.one("SELECT state FROM desktop_sends").state, "received");
  assert.equal(
    (await call("collect_changes", { ...claim, final: true })).isError,
    true,
  );
  const catalog = (await client.listTools()).tools
    .map((tool) => tool.name)
    .sort();
  const report = {
    ...claim,
    summary: "Worker tool discovery",
    evidence: catalog.join(", "),
  };
  const result = await call("complete_task", report);
  assert(!result.isError);
  assert.deepEqual(
    (await call("complete_task", report)).structuredContent,
    result.structuredContent,
  );
  const notices = [];
  await dispatch(db, reviewer, async (id) => notices.push(id));
  assert.deepEqual(notices, [reviewer]);
  const { messages } = await lead("get_inbox");
  assert.equal(messages.length, 1);
  const [message] = messages;
  assert.equal(message.sender, worker);
  assert.equal(message.id, result.structuredContent.messageId);
  const names = message.evidence.split(", ");
  assert(names.includes("claim_task") && !names.includes("review_result"));
  await lead("review_result", {
    messageId: message.id,
    decision: "accept",
    note: "The Worker catalog matches the expected role.",
  });
  assert.equal(db.one("SELECT state FROM tasks").state, "done");
  assert.deepEqual((await lead("get_inbox")).messages, []);
  assert.equal(
    db.all("SELECT 1 FROM messages WHERE decision='accept'").length,
    1,
  );
  assert.equal(db.one("SELECT state FROM deliveries").state, "acknowledged");
  assert.equal(db.all("SELECT * FROM workspaces").length, 0);
  assert.equal(db.all("SELECT * FROM submissions").length, 0);
  assert.equal(db.one("PRAGMA integrity_check").integrity_check, "ok");
  assert.deepEqual(db.all("PRAGMA foreign_key_check"), []);
});

test("an uncertain research prompt stays single across reconnect and cannot authorize a replacement", async (t) => {
  const { path, open, reviewer, worker } = fixture(t);
  const db = open(),
    route = { reviewer, worker };
  db.register(reviewer, undefined, "Lead");
  const taskId = db.create(reviewer, "Research", "Inspect discovery").taskId;
  const { attemptId } = db.assign(reviewer, taskId, worker, "Worker");
  const grant = {
    path,
    ...route,
    mode: "read-only-research",
    taskId,
    attemptId,
  };
  let sends = 0;
  const lost = async () => {
    sends++;
    throw Error("lost response");
  };
  await poll(db, route, grant, lost);
  const reopened = open();
  await poll(reopened, route, grant, lost);
  assert.equal(
    reopened.one("SELECT state FROM desktop_sends").state,
    "uncertain",
  );
  db.cancel(reviewer, taskId);
  const next = db.create(
    reviewer,
    "Read-only research",
    "No automatic permission",
  ).taskId;
  db.assign(reviewer, next, worker, "Worker");
  await poll(reopened, route, grant, lost);
  await poll(reopened, route, undefined, lost);
  assert.equal(sends, 1);
  assert.equal(db.all("SELECT * FROM desktop_sends").length, 1);
});
