import { fixtureApproval } from "../scripts/acp-fixture.mjs";
import assert from "node:assert/strict";
import { test } from "node:test";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import { Store } from "../dist/store.js";
import { dispatch } from "../dist/dispatcher.js";

function tempDb(t) {
  const dir = mkdtempSync(join(tmpdir(), "coordinator-test-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return join(dir, "test.db");
}
async function connect(db, id) {
  const client = new Client({ name: "pilot", version: "1" });
  await client.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: [resolve("dist/desktop.mjs"), "--stdio"],
      cwd: tmpdir(),
      env: {
        NODE_ENV: "production",
        SKYBRIDGE_TELEMETRY_DISABLED: "1",
        COORDINATOR_DB: db,
        ...(id ? { CODEX_THREAD_ID: id } : {}),
      },
    }),
  );
  async function call(name, args = {}) {
    const response = await client.callTool({ name, arguments: args });
    if (response.isError) throw Error(response.content[0].text);
    return response.structuredContent;
  }
  return { call, client };
}

test("stdio workers share SQLite, survive reconnects and serve an offline board", async (t) => {
  const db = tempDb(t);
  const leader = randomUUID(),
    worker = randomUUID();
  const lead = await connect(db, leader);
  const a = await connect(db, worker);
  const b = await connect(db, worker);
  t.after(() =>
    Promise.all([lead.client.close(), a.client.close(), b.client.close()]),
  );
  const info = await lead.call("get_server_info");
  assert.equal(info.reloadRequired, false);
  assert.equal(
    info.loadedBuild,
    readFileSync("dist/build-id.txt", "utf8").trim(),
  );
  await lead.call("register_session", { label: "Test" });
  const { taskId } = await lead.call("create_task", {
    title: "Greeting",
    criteria: "Shows the message",
  });
  const { attemptId } = await lead.call("assign_task", {
    taskId,
    workerId: worker,
    label: "Alice",
  });
  await a.call("register_session");
  const claimed = await Promise.allSettled([
    a.call("claim_task", { attemptId }),
    b.call("claim_task", { attemptId }),
  ]);
  assert.equal(claimed.filter((r) => r.status === "fulfilled").length, 1);
  await a.call("update_progress", { attemptId, detail: "Reading" });
  const blocked = await b.call("report_blocker", {
    attemptId,
    detail: "Missing schema",
  });
  const note = await lead.call("send_message", {
    recipient: worker,
    body: "Use v1",
  });
  assert.equal((await a.call("get_inbox")).messages[0].body, "Use v1");
  await a.call("ack_message", note);
  await lead.call("ack_message", blocked);
  await b.call("update_progress", { attemptId, detail: "Verified" });
  const report = { attemptId, summary: "OK", evidence: "1 test passed" };
  const [one, two] = await Promise.all([
    a.call("complete_task", report),
    b.call("complete_task", report),
  ]);
  assert.deepEqual(one, two);
  const reopened = await connect(db, leader);
  t.after(() => reopened.client.close());
  assert.equal((await reopened.call("get_inbox")).messages.length, 1);
  await reopened.call("review_result", {
    ...one,
    decision: "accept",
    note: "Good",
  });
  assert.equal((await lead.call("get_board")).tasks[0].state, "done");
  await assert.rejects(a.call("get_board"), /Coordinator role/);
  const board = await lead.call("show_board");
  assert.equal(board.tasks[0].state, "done");
  assert.doesNotMatch(JSON.stringify(board), /pairing_hash|pairingCode/);
  const [{ tools }, { resources }] = await Promise.all([
    lead.client.listTools(),
    lead.client.listResources(),
  ]);
  const tool = tools.find((t) => t.name === "show_board");
  assert.match(
    tools.find((t) => t.name === "register_session").description,
    /\bpnpm run pair\b/,
  );
  assert.equal(tool.title, "Coordinator Board");
  assert.deepEqual(tool._meta["openai/ui"], {
    entrypoints: [{ type: "global" }, { type: "thread" }],
    preferredModelDisplayMode: "fullscreen",
  });
  const uri = tool._meta.ui.resourceUri;
  const modes = {
    availableDisplayModes: ["inline", "fullscreen"],
    preferredDisplayMode: "fullscreen",
  };
  assert.deepEqual(
    resources.find((r) => r.uri === uri)._meta["openai/ui"],
    modes,
  );
  assert.equal(
    tools.find((t) => t.name === "show_greeting")._meta["openai/ui"],
    undefined,
  );
  const {
    contents: [view],
  } = await lead.client.readResource({ uri });
  assert.deepEqual(view._meta["openai/ui"], modes);
  assert.match(view.text, /<script type="module">/);
  assert.doesNotMatch(
    view.text,
    /_skybridge\/view|<script[^>]* src=|<link[^>]* href=|import\s*\(/,
  );
});

test("single-use pairing, failed reports, recovery and cancellation over MCP", async (t) => {
  const db = tempDb(t),
    owner = randomUUID(),
    worker = randomUUID();
  let now = Date.now();
  const store = new Store(db, () => now);
  const [lead, a, b] = await Promise.all([
    connect(db),
    connect(db),
    connect(db),
  ]);
  t.after(async () => {
    await Promise.all([
      lead.client.close(),
      a.client.close(),
      b.client.close(),
    ]);
    store.db.close();
  });
  const { pairingCode } = store.issuePairingCode(owner, "Lead");
  await lead.call("register_session", { pairingCode });
  await assert.rejects(b.call("register_session", { pairingCode }), /Invalid/);
  const task = await lead.call("create_task", {
    title: "Fix",
    criteria: "Test",
  });
  const assignment = await lead.call("assign_task", {
    ...task,
    workerId: worker,
    label: "Alice",
  });
  const { attemptId } = assignment;
  await a.call("register_session", { pairingCode: assignment.pairingCode });
  await a.call("claim_task", { attemptId });
  const message = await a.call("fail_task", {
    attemptId,
    summary: "Timeout",
    evidence: "No response",
  });
  for (let i = 0; i < 3; i++) {
    now += 1_000_000;
    await dispatch(store, owner, async () => {
      throw Error("offline");
    });
  }
  assert.equal(
    (await lead.call("get_board")).deliveries[0].state,
    "needs_attention",
  );
  await lead.call("retry_delivery", message);
  assert.equal((await lead.call("get_board")).deliveries[0].state, "pending");
  await lead.call("review_result", {
    ...message,
    decision: "requeue",
    note: "Retest",
  });
  await lead.call("cancel_task", task);
  assert.equal((await lead.call("get_board")).tasks[0].state, "cancelled");
});

test("an unloaded Coordinator can review after exhaustion and pairing cannot redirect reminders", async (t) => {
  const path = tempDb(t);
  const owner = randomUUID(),
    worker = randomUUID();
  let now = Date.now();
  const store = new Store(path, () => now);
  t.after(() => store.db.close());
  const first = await connect(path, owner);
  try {
    await first.call("register_session");
  } finally {
    await first.client.close();
  }
  const { taskId } = store.create(owner, "Greeting", "One pass");
  const { attemptId } = store.assign(owner, taskId, worker, "Greeting");
  store.claim(worker, attemptId);
  const report = store.finish(
    worker,
    attemptId,
    "completed",
    "Done",
    "1 passed",
  );
  const paired = await connect(path);
  t.after(() => paired.client.close());
  const { pairingCode } = store.issuePairingCode(owner, "Coordinator");
  await paired.call("register_session", { pairingCode });
  const targets = [];
  for (const elapsed of [0, 120000, 300000, 900000]) {
    now += elapsed;
    await dispatch(store, owner, async (id) => {
      targets.push(id);
    });
    const before = store.board(owner);
    const view = await paired.call("show_board");
    assert.deepEqual(
      view.deliveries,
      before.deliveries.map((row) => ({ ...row })),
    );
    assert.equal(view.deliveries[0].recipient, owner);
    assert.deepEqual(store.board(owner), before);
  }
  assert.deepEqual(targets, [owner, owner, owner]);
  const reopened = await connect(path, owner);
  t.after(() => reopened.client.close());
  const inbox = await reopened.call("get_inbox");
  assert.equal(inbox.messages[0].id, report.messageId);
  assert.equal(inbox.messages[0].evidence, "1 passed");
  assert.equal(
    (await reopened.call("get_board")).deliveries[0].state,
    "needs_attention",
  );
  const decision = { ...report, decision: "accept", note: "Verified" };
  const receipts = await Promise.all([
    reopened.call("review_result", decision),
    paired.call("review_result", decision),
  ]);
  assert.deepEqual(receipts[0], receipts[1]);
  assert.equal(
    store.board(owner).events.filter((e) => e.kind === "accept").length,
    1,
  );
  assert.equal((await reopened.call("get_inbox")).messages.length, 0);
  assert.equal(
    (await paired.call("show_board")).deliveries[0].state,
    "acknowledged",
  );
});

test("delegated greeting and withheld approval use two private review inboxes", async (t) => {
  const path = tempDb(t),
    owner = randomUUID(),
    orchestratorId = randomUUID();
  const [lead, team, greeting, approval] = await Promise.all([
    connect(path, owner),
    connect(path),
    connect(path),
    connect(path),
  ]);
  t.after(() =>
    Promise.all([lead, team, greeting, approval].map((c) => c.client.close())),
  );
  const store = new Store(path);
  t.after(() => store.db.close());
  await lead.call("register_session");
  const objective = await lead.call("delegate_objective", {
    orchestratorId,
    label: "Release",
    title: "Readiness",
    scope: "Read only",
    criteria: "Check greeting and approval",
  });
  const { session } = await team.call("register_session", {
    pairingCode: objective.pairingCode,
  });
  assert.equal(session.role, "orchestrator");
  assert.equal(session.owner, owner);
  const parent = { attemptId: objective.attemptId };
  await assert.rejects(
    team.call("create_task", { title: "Early", criteria: "x" }),
    /Claim/,
  );
  assert.equal((await team.call("claim_task", parent)).scope, "Read only");
  async function start(client, title) {
    const task = await team.call("create_task", {
      title,
      criteria: "Provide evidence",
    });
    const assignment = await team.call("assign_task", {
      ...task,
      label: title,
      workerId: randomUUID(),
    });
    await client.call("register_session", {
      pairingCode: assignment.pairingCode,
    });
    const attempt = { attemptId: assignment.attemptId };
    const claim = await client.call("claim_task", attempt);
    assert.equal(claim.reviewer, orchestratorId);
    assert.equal(claim.objectiveId, objective.taskId);
    return attempt;
  }
  const a = await start(greeting, "Greeting"),
    b = await start(approval, "Approval");
  const completed = await greeting.call("complete_task", {
    ...a,
    summary: "Test passed",
    evidence: "1 pass",
  });
  const blocked = await approval.call("report_blocker", {
    ...b,
    detail: "Missing approval",
  });
  const recipients = [];
  const send = async (id) => {
    recipients.push(id);
  };
  assert.equal((await dispatch(store, owner, send)).count, 0);
  assert.equal((await dispatch(store, orchestratorId, send)).count, 2);
  assert.equal((await team.call("get_inbox")).messages.length, 2);
  await assert.rejects(
    lead.call("review_result", {
      ...completed,
      decision: "accept",
      note: "wrong recipient",
    }),
  );
  await team.call("review_result", {
    ...completed,
    decision: "accept",
    note: "Verified",
  });
  await team.call("ack_message", blocked);
  const combined = { ...parent, summary: "Ready", evidence: "All checked" };
  await assert.rejects(team.call("complete_task", combined), /Resolve open/);
  const alert = await team.call("report_blocker", {
    ...parent,
    detail: "Greeting passed. Approval withheld.",
  });
  assert.equal((await lead.call("get_inbox")).messages[0].kind, "escalation");
  assert.equal((await dispatch(store, owner, send)).count, 1);
  assert.deepEqual(recipients, [orchestratorId, owner]);
  await lead.call("ack_message", alert);
  const board = await lead.call("show_board");
  assert.equal(board.orchestrators[0].id, orchestratorId);
  assert.deepEqual(board.tasks.map((t) => t.state).sort(), [
    "blocked",
    "blocked",
    "done",
  ]);
  assert.equal(board.deliveries.length, 3);
  assert.ok(
    board.deliveries.every((d) => d.state === "acknowledged" && d.tries === 1),
  );
  assert.doesNotMatch(JSON.stringify(board), /pairing_hash|pairingCode/);
  // Only the isolated fixture supplies a decision to exercise integration.
  await approval.call("update_progress", {
    ...b,
    detail: "Fixture decision received",
  });
  const approvalReport = await approval.call("complete_task", {
    ...b,
    summary: "Verified",
    evidence: "Fixture approval",
  });
  await team.call("review_result", {
    ...approvalReport,
    decision: "accept",
    note: "Checked",
  });
  const report = await team.call("complete_task", combined);
  await assert.rejects(
    team.call("review_result", { ...report, decision: "accept", note: "Self" }),
  );
  await lead.call("review_result", {
    ...report,
    decision: "accept",
    note: "Accepted integration",
  });
  assert.ok(
    (await lead.call("get_board")).tasks.every((t) => t.state === "done"),
  );
  await assert.rejects(
    team.call("create_task", { title: "Late", criteria: "x" }),
  );
});

test("parallel prerequisites survive failure and requeue; independent MCP connections race for one integration", async (t) => {
  const path = tempDb(t);
  const leadId = randomUUID(),
    teamId = randomUUID(),
    one = randomUUID(),
    two = randomUUID();
  const connections = await Promise.all(
    [leadId, teamId, teamId, one, two].map((id) => connect(path, id)),
  );
  t.after(() => Promise.all(connections.map((c) => c.client.close())));
  const [lead, team, second, a, b] = connections;
  await lead.call("register_session");
  const objective = await lead.call("delegate_objective", {
    orchestratorId: teamId,
    title: "Application",
    criteria: "Connected",
    scope: "Fixture",
    label: "Team",
  });
  await team.call("register_session");
  await team.call("claim_task", { attemptId: objective.attemptId });
  const create = async (title, prerequisiteIds = []) =>
    (
      await team.call("create_task", {
        title,
        criteria: "Tests",
        prerequisiteIds,
      })
    ).taskId;
  const left = await create("Client"),
    right = await create("Server");
  const integration = await create("Integration", [left]);
  const params = { taskId: integration, prerequisiteIds: [left, right] };
  assert.deepEqual(await team.call("set_task_dependencies", params), params);
  await assert.rejects(
    team.call("set_task_dependencies", {
      taskId: left,
      prerequisiteIds: [integration],
    }),
    /cycle/,
  );
  const assign = (actor, taskId, workerId) =>
    actor.call("assign_task", { taskId, workerId, label: "Worker" });
  const [client, server] = await Promise.all([
    assign(team, left, one),
    assign(second, right, two),
  ]);
  await Promise.all([a.call("register_session"), b.call("register_session")]);
  await Promise.all([
    a.call("claim_task", { attemptId: client.attemptId }),
    b.call("claim_task", { attemptId: server.attemptId }),
  ]);
  const get = async () =>
    (await team.call("get_board")).tasks.find((t) => t.id === integration);
  assert.deepEqual(
    (await get()).prerequisites.map((p) => p.state),
    ["running", "running"],
  );
  const [ok, failed] = await Promise.all([
    a.call("complete_task", {
      attemptId: client.attemptId,
      summary: "OK",
      evidence: "Checks",
    }),
    b.call("fail_task", {
      attemptId: server.attemptId,
      summary: "Failure",
      evidence: "Test failed",
    }),
  ]);
  const review = (msg, decision) =>
    team.call("review_result", { ...msg, decision, note: "Checked" });
  await review(ok, "accept");
  await assert.rejects(assign(second, integration, one), /Server.*failed/);
  await review(failed, "requeue");
  await assert.rejects(assign(team, integration, one), /Server.*queued/);
  const again = await assign(team, right, two);
  assert.notEqual(again.attemptId, server.attemptId);
  await b.call("claim_task", { attemptId: again.attemptId });
  const fixed = await b.call("complete_task", {
    attemptId: again.attemptId,
    summary: "Fixed",
    evidence: "Tests passed",
  });
  await assert.rejects(assign(team, integration, one), /Server.*review/);
  assert.equal((await get()).ready, false);
  await review(fixed, "accept");
  const snapshot = await second.call("show_board");
  assert.deepEqual(snapshot.readyTaskIds, [integration]);
  assert.deepEqual(new Set(snapshot.availableWorkerIds), new Set([one, two]));
  assert.deepEqual((await lead.call("get_board")).availableWorkerIds, []);
  assert.equal((await get()).ready, true);
  const race = await Promise.allSettled([
    assign(team, integration, one),
    assign(second, integration, two),
  ]);
  assert.equal(race.filter((r) => r.status === "fulfilled").length, 1);
  assert.match(
    race.find((r) => r.status === "rejected").reason.message,
    /queued/,
  );
  const final = await team.call("get_board");
  assert.equal(
    final.attempts.filter((a) => a.task_id === integration).length,
    1,
  );
  assert.deepEqual(final.readyTaskIds, []);
  assert.equal(final.availableWorkerIds.length, 1);
  assert.equal(
    final.events.filter(
      (e) => e.task_id === integration && e.kind === "assigned",
    ).length,
    1,
  );
});

test("lost report and review confirmations are recoverable after reconnect without repeating work", async (t) => {
  const path = tempDb(t),
    supervisor = randomUUID(),
    worker = randomUUID();
  const [lead, a] = await Promise.all([
    connect(path, supervisor),
    connect(path, worker),
  ]);
  t.after(() => Promise.all([lead.client.close(), a.client.close()]));
  await lead.call("register_session");
  const task = await lead.call("create_task", {
    title: "Verify transfer",
    criteria: "One receipt",
  });
  const { attemptId } = await lead.call("assign_task", {
    ...task,
    workerId: worker,
    label: "Worker",
  });
  await a.call("register_session");
  await a.call("claim_task", { attemptId });
  const inspection = await lead.call("inspect_attempt", { attemptId });
  const report = { attemptId, summary: "Transferred", evidence: "Receipt 42" };
  await a.call("complete_task", report); // Discard reply as if transport dropped.
  await a.client.close();
  const reopened = await connect(path, worker);
  t.after(() => reopened.client.close());
  const { receipt } = await reopened.call("inspect_attempt", { attemptId });
  assert.equal(receipt.kind, "completed");
  assert.equal(receipt.acknowledged_at, null);
  assert.equal(
    (await reopened.call("complete_task", report)).messageId,
    receipt.messageId,
  );
  assert.equal((await lead.call("get_inbox")).messages.length, 1);
  await assert.rejects(
    lead.call("recover_attempt", {
      attemptId,
      observedEventId: inspection.observedEventId,
      workerStopped: true,
      inspection: "Old snapshot",
      partialWork: "Old files",
      sideEffects: "none",
    }),
    /reports/,
  );
  const decision = {
    messageId: receipt.messageId,
    decision: "accept",
    note: "Verified receipt",
  };
  await lead.call("review_result", decision);
  await lead.call("review_result", decision);
  const seen = await reopened.call("inspect_attempt", { attemptId });
  assert.equal(seen.receipt.decision, "accept");
  assert.ok(seen.receipt.acknowledged_at);
  const board = await lead.call("get_board");
  assert.equal(board.events.filter((e) => e.kind === "accept").length, 1);
  assert.equal(board.attempts.length, 1);
  assert.equal(board.tasks[0].state, "done");
});

test("independent MCP processes serialize interruption recovery against a late completion", async (t) => {
  const path = tempDb(t),
    owner = randomUUID(),
    worker = randomUUID();
  const clients = await Promise.all(
    [owner, worker, owner].map((id) => connect(path, id)),
  );
  t.after(() => Promise.all(clients.map((c) => c.client.close())));
  const [lead, a, b] = clients;
  await lead.call("register_session");
  const task = await lead.call("create_task", {
    title: "Publish",
    criteria: "Confirm receipt",
  });
  const { attemptId } = await lead.call("assign_task", {
    ...task,
    workerId: worker,
    label: "Agent",
  });
  await a.call("register_session");
  await a.call("claim_task", { attemptId });
  await a.call("update_progress", { attemptId, detail: "Draft" });
  const store = new Store(path);
  store.hook(worker, "trial", "Interrupt");
  store.db.close();
  const { signal, observedEventId } = await lead.call("inspect_attempt", {
    attemptId,
  });
  assert.equal(signal, "interrupted");
  const recovery = {
    attemptId,
    observedEventId,
    workerStopped: true,
    inspection: "Confirmed worker exited",
    partialWork: "Checked draft",
    sideEffects: "uncertain",
  };
  await assert.rejects(
    lead.call("recover_attempt", { ...recovery, workerStopped: false }),
  );
  const report = { attemptId, summary: "Sent", evidence: "Confirmed" };
  const [closed, completed] = await Promise.allSettled([
    b.call("recover_attempt", recovery),
    a.call("complete_task", report),
  ]);
  assert.equal(
    [closed, completed].filter((r) => r.status === "fulfilled").length,
    1,
  );
  const snapshot = await lead.call("show_board");
  assert.equal(snapshot.attempts.filter((a) => a.ended_at === null).length, 0);
  if (closed.status === "fulfilled") {
    assert.match(completed.reason.message, /Superseded/);
    assert.equal(snapshot.tasks[0].recoverySignal, "recovery_hold");
    assert.equal(snapshot.attempts[0].outcome, "abandoned");
  } else {
    assert.match(closed.reason.message, /reports/);
    assert.equal(snapshot.tasks[0].state, "review");
    assert.equal(snapshot.attempts[0].outcome, "completed");
  }
});

test("a recovery hold survives reconnect and releases only one new assignment", async (t) => {
  const path = tempDb(t),
    owner = randomUUID(),
    worker = randomUUID();
  const clients = await Promise.all(
    [owner, worker].map((id) => connect(path, id)),
  );
  t.after(() => Promise.all(clients.map((c) => c.client.close())));
  const [lead, a] = clients;
  await lead.call("register_session");
  const task = await lead.call("create_task", {
    title: "Check deployment",
    criteria: "Verify once",
  });
  const { attemptId } = await lead.call("assign_task", {
    ...task,
    workerId: worker,
    label: "First",
  });
  await a.call("register_session");
  await a.call("claim_task", { attemptId });
  const { observedEventId } = await lead.call("inspect_attempt", { attemptId });
  const recovery = {
    attemptId,
    observedEventId,
    workerStopped: true,
    inspection: "Checked stopped process",
    partialWork: "Log shows request, no response",
    sideEffects: "uncertain",
  };
  const result = await lead.call("recover_attempt", recovery);
  assert.equal(result.disposition, "escalated");
  const next = await connect(path, owner);
  clients.push(next);
  assert.deepEqual(await next.call("recover_attempt", recovery), result);
  const decision = {
    messageId: result.messageId,
    decision: "requeue",
    note: "Remote log confirms no request was applied",
  };
  await assert.rejects(next.call("resolve_recovery", decision), /Reconcile/);
  await next.call("resolve_recovery", { ...decision, safeToRetry: true });
  const winners = await Promise.allSettled(
    [lead, next].map((c) =>
      c.call("assign_task", {
        ...task,
        workerId: randomUUID(),
        label: "Replacement",
      }),
    ),
  );
  assert.equal(winners.filter((r) => r.status === "fulfilled").length, 1);
  await assert.rejects(
    a.call("update_progress", { attemptId, detail: "late" }),
    /Superseded/,
  );
  const board = await lead.call("get_board");
  assert.equal(board.attempts.filter((a) => a.ended_at === null).length, 1);
  assert.equal(
    board.attempts.find((a) => a.id === attemptId).evidence,
    recovery.partialWork,
  );
  assert.equal(board.deliveries[0].state, "acknowledged");
});

test("a supervised Medium to High retry survives reconnection and keeps unverified effort explicit", async (t) => {
  const path = tempDb(t),
    owner = randomUUID(),
    team = randomUUID(),
    worker = randomUUID();
  const [lead, reviewer, agent] = await Promise.all([
    connect(path, owner),
    connect(path, team),
    connect(path, worker),
  ]);
  t.after(async () => {
    await Promise.all([
      lead.client.close(),
      reviewer.client.close(),
      agent.client.close(),
    ]);
  });
  await lead.call("register_session");
  const workerEffortRange = { min: "medium", max: "high" };
  const objective = await lead.call("delegate_objective", {
    title: "Trial",
    scope: "Synthetic",
    criteria: "Delivery",
    orchestratorId: team,
    label: "Team",
    workerEffortRange,
  });
  assert.deepEqual(
    (await reviewer.call("claim_task", { attemptId: objective.attemptId }))
      .workerEffortRange,
    workerEffortRange,
  );
  const { taskId } = await reviewer.call("create_task", {
    title: "Review",
    criteria: "Cover the race",
  });
  const assign = { taskId, workerId: worker, label: "Tester" };
  await assert.rejects(
    reviewer.call("assign_task", { ...assign, effort: "xhigh" }),
    /range/,
  );
  const a = await reviewer.call("assign_task", { ...assign, effort: "medium" });
  assert.deepEqual(a.delivery.desktop, {
    threadId: worker,
    thinking: "medium",
  });
  const first = { attemptId: a.attemptId };
  assert.equal((await agent.call("claim_task", first)).effort, "medium");
  const evidence = {
    ...first,
    workerId: worker,
    turnId: randomUUID(),
    model: "example",
    effort: "medium",
  };
  await assert.rejects(agent.call("record_worker_settings", evidence));
  assert.equal(
    (await reviewer.call("record_worker_settings", evidence)).status,
    "observed",
  );
  const report = await agent.call("complete_task", {
    ...first,
    summary: "Normal only",
    evidence: "Partial",
  });
  const review = {
    ...report,
    decision: "requeue",
    note: "Missing lease race",
    nextEffort: "high",
  };
  const receipt = await reviewer.call("review_result", review);
  const again = await connect(path, team);
  t.after(() => again.client.close());
  const b = await again.call("assign_task", assign);
  assert.equal(b.delivery.desktop.thinking, "high");
  assert.deepEqual(await again.call("review_result", review), receipt);
  await assert.rejects(
    again.call("review_result", { ...review, nextEffort: "xhigh" }),
    /different decision/,
  );
  assert.equal(
    (await again.call("inspect_attempt", first)).retryReason,
    review.note,
  );
  const second = { attemptId: b.attemptId };
  assert.equal((await agent.call("claim_task", second)).effort, "high");
  const obs = await again.call("record_worker_settings", {
    ...evidence,
    ...second,
    turnId: randomUUID(),
    effort: null,
  });
  assert.equal(obs.status, "unverified");
  const board = await again.call("show_board");
  const attempts = board.attempts.filter((a) => a.task_id === taskId);
  assert.deepEqual(
    attempts.map((a) => [a.requested_effort, a.observed_effort, a.next_effort]),
    [
      ["high", null, null],
      ["medium", "medium", "high"],
    ],
  );
  assert.equal(attempts[0].observed_model, "example");
  assert.equal(attempts[1].evidence, "Partial");
});

test("local ACP controls require operator enablement and enforce stable request IDs over stdio", async (t) => {
  const { models } = await import("../dist/acp-runs.js");
  const db = tempDb(t),
    owner = randomUUID();
  const clients = [];
  t.after(async () => {
    await Promise.all(clients.map((c) => c.close()));
  });
  const open = async (file, id) => {
    const { call, client } = await connect(file, id);
    clients.push(client);
    await call("register_session", { label: "test" });
    return call;
  };
  const plain = await open(tempDb(t), owner);
  const requestId = randomUUID();
  const input = {
    requestId,
    taskId: 1,
    model: models[0],
    instructions: "Check each value.",
  };

  const a = await open(db, owner),
    b = await open(db, owner),
    other = await open(db, randomUUID());
  const task = await a("create_task", {
    title: "Check",
    criteria: "Text only",
  });
  input.taskId = task.taskId;
  await assert.rejects(a("launch_worker", input), /disabled/);
  assert.equal((await a("get_board")).attempts.length, 0);
  const configure = (action, policy) =>
    execFileSync(process.execPath, ["dist/acp.js", action, owner], {
      env: { COORDINATOR_DB: db },
      input: JSON.stringify(policy),
    });
  configure("enable");
  await assert.rejects(a("launch_worker", input), /approval missing/);
  assert.equal((await a("get_board")).attempts.length, 0);
  configure("approve", fixtureApproval([task.taskId]));
  await assert.rejects(plain("launch_worker", input), /disabled/);
  await assert.rejects(other("launch_worker", input), /disabled/);
  await assert.rejects(
    a("launch_worker", { ...input, effort: "medium" }),
    /Unsupported/,
  );
  const [first, replay] = await Promise.all([
    a("launch_worker", input),
    b("launch_worker", input),
  ]);
  assert.deepEqual(first, replay);
  assert.equal(first.runId, requestId);
  await assert.rejects(
    b("launch_worker", { ...input, instructions: "Changed" }),
    /Conflicting/,
  );
  const args = { runId: requestId };
  await assert.rejects(other("get_worker_status", args), /assigned reviewer/);
  await assert.rejects(other("stop_worker", args), /assigned reviewer/);
  await assert.rejects(
    a("send_worker_message", {
      ...args,
      requestId: randomUUID(),
      message: "hi",
    }),
    /idle/,
  );
  assert.equal((await b("stop_worker", args)).state, "stopped");
  assert.equal((await a("get_worker_status", args)).state, "stopped");
  assert.equal((await a("get_board")).attempts.length, 1);
  configure("disable");
  await assert.rejects(a("launch_worker", input), /disabled/);
  assert.equal((await a("get_worker_status", args)).state, "stopped");
});
