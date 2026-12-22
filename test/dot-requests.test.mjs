import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { RequestBoard } from "../dist/dot-requests.js";
import { Store } from "../dist/store.js";
import { reviewHost } from "../scripts/dot-test-host.mjs";

const evidence = {
  finding: "The first reviewer reminder retry is scheduled after 120 seconds.",
  sources: [{ path: "src/dispatcher.ts", line: 10 }],
};

function fixture(t) {
  let now = Date.now();
  const dir = mkdtempSync(join(tmpdir(), "coord-request-"));
  const path = join(dir, "board.sqlite");
  const db = new RequestBoard(path, "create", () => now);
  const id = randomUUID(),
    operator = randomUUID(),
    owner = randomUUID();
  const requester = randomUUID(),
    reviewer = randomUUID();
  const brief = {
    title: "Check the Desktop reviewer retry interval",
    project: "coordinator",
    revision: "dd607657920c255cd3c485feecc682f9f43d34ab",
    inputs: ["src/dispatcher.ts"],
    criteria: "Cite the first retry delay in seconds and the line defining it.",
    workers: 1,
    corrections: 0,
    expiresAt: now + 3600000,
    stopWhen: "Stop if the checkout differs or the constant is missing.",
  };
  const grant = { id, operator, owner, requester, reviewer, brief };
  db.register(owner, undefined, "Owner");
  db.approveRequest(grant);
  const submit = { op: "submit", id, brief };
  const status = { op: "status", id };
  const ask = db.requester(operator, requester);
  const reopen = () => new RequestBoard(path, "existing", () => now);
  t.after(() => {
    if (db.db.isOpen) db.db.close();
    rmSync(dir, { force: true, recursive: true });
  });
  return {
    db,
    grant,
    ask,
    submit,
    status,
    reopen,
    path,
    advance(ms) {
      now += ms;
    },
  };
}

test("a lost submit reply and fresh process return the original objective", (t) => {
  const { db, grant, ask, submit, status, path, reopen } = fixture(t);
  const { operator, requester } = grant;
  assert.deepEqual(ask(status), { state: "approved" });
  ask(submit); // Lose the reply after the real transaction has committed.
  const first = db.one("SELECT id,attempt_id FROM tasks");
  db.db.close();
  const again = execFileSync(
    process.execPath,
    [
      "--input-type=module",
      "-e",
      `
    import { RequestBoard } from "./dist/dot-requests.js";
    import { readFileSync } from "node:fs";
    const {path,operator,requester,submit}=JSON.parse(readFileSync(0,"utf8"));
    const board = new RequestBoard(path,"existing");
    try { console.log(JSON.stringify(board.requester(operator,requester)(submit))); }
    finally {board.db.close();}
  `,
    ],
    {
      input: JSON.stringify({ path, operator, requester, submit }),
      encoding: "utf8",
    },
  );
  assert.deepEqual(JSON.parse(again), { objective: first.id });
  const next = reopen();
  try {
    const reconnect = next.requester(operator, requester);
    assert.deepEqual(reconnect(submit), { objective: first.id });
    assert.deepEqual(next.all("SELECT id,attempt_id FROM tasks"), [first]);
    assert.equal(next.one("SELECT count(*) n FROM attempts").n, 1);
    assert.equal(
      next.one("SELECT count(*) n FROM events WHERE kind='delegated'").n,
      1,
    );
    assert.equal(next.session(requester), undefined);
    assert.equal(next.one("PRAGMA integrity_check").integrity_check, "ok");
    assert.deepEqual(next.all("PRAGMA foreign_key_check"), []);
  } finally {
    next.db.close();
  }
});

test("a failed request binding rolls delegation back before retry", (t) => {
  const { db, ask, submit, status, grant } = fixture(t);
  db.transaction(() => {
    assert.throws(() => ask(submit));
  });
  db.db.exec(`CREATE TEMP TRIGGER stop BEFORE UPDATE OF task ON dot_requests
      BEGIN SELECT RAISE(ABORT,'lost binding'); END`);
  assert.throws(() => ask(submit), /lost binding/);
  assert.equal(db.session(grant.reviewer), undefined);
  assert.deepEqual(db.all("SELECT * FROM tasks"), []);
  assert.deepEqual(ask(status), { state: "approved" });
  db.db.exec("DROP TRIGGER stop");
  assert.deepEqual(ask(submit), ask(submit));
});

const denied = /Request unavailable/;
function start(t) {
  const f = fixture(t);
  const { db, grant, ask, submit } = f;
  const { id, reviewer, operator } = grant;
  const { objective } = ask(submit);
  const pair = db.pairReviewer(id, reviewer);
  const route = pair.confirm(operator, pair.challenge);
  const attempt = db.one(
    "SELECT attempt_id FROM tasks WHERE id=?",
    objective,
  ).attempt_id;
  return { ...f, route, pair, attempt, objective };
}

function report(db, reviewer) {
  const worker = randomUUID();
  const { taskId } = db.create(
    reviewer,
    "Inspect the retry schedule",
    "Cite the first delay.",
  );
  const { attemptId } = db.assign(
    reviewer,
    taskId,
    worker,
    "Scripted researcher",
  );
  db.claim(worker, attemptId);
  const { messageId } = db.finish(
    worker,
    attemptId,
    "completed",
    "Worker draft",
    "120000 ms",
  );
  return { worker, messageId };
}

function submitFinding({ db, grant, route, pair, attempt }, output) {
  const { reviewer } = grant;
  const { messageId } = report(db, reviewer);
  route.dot.decide(reviewer, {
    queue: route.queue,
    proof: pair.proof,
    ...route.reviewNotice(),
    messageId,
    decision: "accept",
  });
  return db.finish(reviewer, attempt, "completed", "Private note", output);
}

test("the Director sees only the owner-approved finding across reconnect", async (t) => {
  const {
    db,
    ask,
    grant,
    route,
    pair,
    attempt,
    status,
    reopen,
    submit,
    objective,
  } = start(t);
  const { reviewer, owner, operator, requester } = grant;
  const host = await reviewHost(t, route, reviewer, pair);
  await host.subscribe();
  const { worker, messageId } = report(db, reviewer);
  assert.deepEqual(ask(status), { state: "running", decision: null });
  assert.equal((await host.listener.publish()).sent, true);
  const input = {
    queue: route.queue,
    proof: pair.proof,
    reference: host.received[1].event.data.reference,
  };
  const decision = { ...input, messageId, decision: "accept" };
  await assert.rejects(
    host.tool("read_trial_reports", input, worker),
    /Tool rejected/,
  );
  await assert.rejects(
    host.tool("review_trial_report", decision, randomUUID()),
    /Tool rejected/,
  );
  const { brief, reports } = await host.tool("read_trial_reports", input);
  assert.deepEqual(brief, grant.brief);
  assert.deepEqual(reports, [
    { id: messageId, summary: "Worker draft", evidence: "120000 ms" },
  ]);
  await host.tool("review_trial_report", decision);
  const final = db.finish(
    reviewer,
    attempt,
    "completed",
    "Private integration note",
    JSON.stringify(evidence),
  );
  assert.equal(route.current(), false);
  assert.deepEqual(ask(status), { state: "review", decision: null });
  assert.throws(() =>
    db.acknowledge(reviewer, final.messageId, "accept", "Self review"),
  );
  db.acknowledge(owner, final.messageId, "accept", "Owner-only note");
  await host.unsubscribe();
  const expected = { state: "done", decision: "accept", evidence };
  assert.deepEqual(ask(status), expected);
  const fresh = reopen();
  try {
    const reconnect = fresh.requester(operator, requester);
    assert.deepEqual(reconnect(status), expected);
    assert.deepEqual(reconnect(submit), { objective });
    assert.equal(fresh.session(requester), undefined);
    const source = readFileSync(evidence.sources[0].path, "utf8");
    assert.match(
      source.split("\n")[evidence.sources[0].line - 1],
      /retryMs = \[120_000,/,
    );
  } finally {
    fresh.db.close();
  }
});

test("changing any approved field or requesting another role is refused", (t) => {
  const { db, grant, submit, ask, status } = fixture(t);
  const changes = {
    project: "other",
    revision: "a".repeat(40),
    criteria: "different",
    title: "different",
    inputs: ["README.md"],
    workers: 2,
    corrections: 1,
    expiresAt: submit.brief.expiresAt + 1,
    stopWhen: "keep going",
  };
  for (const field of Object.keys(changes)) {
    assert.throws(
      () =>
        ask({ ...submit, brief: { ...submit.brief, [field]: changes[field] } }),
      denied,
    );
  }
  assert.equal(db.one("SELECT count(*) n FROM tasks").n, 0);
  const original = ask(submit);
  assert.throws(
    () => ask({ ...submit, brief: { ...submit.brief, workers: 2 } }),
    denied,
  );
  assert.throws(() => ask({ ...status, owner: grant.owner }), denied);
  assert.throws(() => ask({ ...status, id: randomUUID() }), denied);
  assert.throws(() => ask({ op: "review", id: grant.id }), denied);
  assert.throws(
    () => db.requester(randomUUID(), grant.requester)(status),
    denied,
  );
  assert.throws(
    () => db.requester(grant.operator, randomUUID())(submit),
    denied,
  );
  assert.deepEqual(ask(submit), original);
});

test("the same operator cannot mix two requester channels or overlap objectives", (t) => {
  const { db, grant, ask, submit, status } = fixture(t);
  const other = {
    ...grant,
    id: randomUUID(),
    requester: randomUUID(),
    reviewer: randomUUID(),
  };
  db.approveRequest(other);
  const second = db.requester(other.operator, other.requester);
  const next = { ...submit, id: other.id };
  assert.throws(() => ask(next), denied);
  assert.throws(() => second(status), denied);
  const first = ask(submit);
  assert.throws(() => second(next), denied);
  assert.equal(db.session(other.reviewer), undefined);
  db.cancel(grant.owner, first.objective);
  assert.notDeepEqual(second(next), first);
  assert.throws(() => ask({ ...status, id: other.id }), denied);
  assert.throws(() => second(submit), denied);
  assert.deepEqual(ask(submit), first);
  assert.deepEqual(ask(status), { state: "cancelled", decision: null });
});

test("a new pairing invalidates the old proof across board connections", (t) => {
  const { db, grant, pair, route, reopen, ask, status } = start(t);
  const { id, operator, reviewer } = grant;
  const { worker, messageId } = report(db, reviewer);
  const input = {
    queue: route.queue,
    proof: pair.proof,
    ...route.reviewNotice(),
  };
  assert.equal(route.dot.read(reviewer, input).reports.length, 1);
  assert.throws(() => db.pairReviewer(id, worker), denied);
  assert.throws(() => db.requester(operator, worker)(status), denied);
  assert.throws(() => pair.confirm(operator, pair.challenge), denied);
  const other = reopen();
  try {
    const replacement = other.pairReviewer(id, reviewer);
    assert.throws(() => replacement.confirm(operator, randomUUID()), denied);
    assert.throws(
      () => replacement.confirm(randomUUID(), replacement.challenge),
      denied,
    );
    assert(route.current());
    const fresh = replacement.confirm(operator, replacement.challenge);
    assert.throws(() => route.dot.read(reviewer, input), denied);
    assert.throws(
      () =>
        route.dot.decide(reviewer, { ...input, messageId, decision: "accept" }),
      denied,
    );
    const read = {
      queue: fresh.queue,
      proof: replacement.proof,
      ...fresh.reviewNotice(),
    };
    assert.throws(
      () => fresh.dot.read(reviewer, { ...read, proof: pair.proof }),
      denied,
    );
    assert.throws(
      () => fresh.dot.read(reviewer, { ...read, reference: input.reference }),
      denied,
    );
    assert.equal(fresh.dot.read(reviewer, read).reports.length, 1);
    db.revokeRequest(operator, id);
    assert.throws(() => fresh.dot.read(reviewer, read), denied);
    assert.throws(
      () =>
        fresh.dot.decide(reviewer, { ...read, messageId, decision: "accept" }),
      denied,
    );
    assert.throws(() => other.pairReviewer(id, reviewer), denied);
    assert.throws(() => ask(status), denied);
    assert.equal(db.inbox(reviewer)[0].decision, null);
  } finally {
    other.db.close();
  }
});

test("unrelated reports, extra corrections and stale attempts stay outside review", (t) => {
  const { db, grant, route, pair, objective } = start(t);
  const { reviewer, owner } = grant;
  const unrelated = report(db, owner);
  assert.equal(route.reviewNotice(), undefined);
  const { messageId } = report(db, reviewer);
  const auth = {
    queue: route.queue,
    proof: pair.proof,
    ...route.reviewNotice(),
  };
  const decide = (id, decision) =>
    route.dot.decide(reviewer, { ...auth, messageId: id, decision });
  assert.deepEqual(
    route.dot.read(reviewer, auth).reports.map((r) => r.id),
    [messageId],
  );
  assert.throws(() => decide(unrelated.messageId, "accept"), denied);
  assert.throws(() => decide(messageId, "requeue"), denied);
  assert.equal(db.inbox(owner)[0].decision, null);
  assert.equal(db.inbox(reviewer)[0].decision, null);
  decide(messageId, "accept");
  db.cancel(owner, objective);
  assert.throws(() => route.dot.read(reviewer, auth), denied);
  assert.throws(() => decide(messageId, "accept"), denied);
});

test("review stops when the host adds more work than approved", (t) => {
  const { db, grant, route, pair } = start(t);
  const { reviewer } = grant;
  const { messageId } = report(db, reviewer);
  const auth = {
    queue: route.queue,
    proof: pair.proof,
    ...route.reviewNotice(),
  };
  db.create(reviewer, "Unexpected second task", "Outside the approved limit.");
  assert.throws(() => route.dot.read(reviewer, auth), denied);
  assert.throws(
    () =>
      route.dot.decide(reviewer, { ...auth, messageId, decision: "accept" }),
    denied,
  );
  assert.equal(db.inbox(reviewer)[0].decision, null);
});

test("challenge, reviewer and brief expiry do not extend one another", (t) => {
  const { db, grant, advance, ask, status, submit } = fixture(t);
  const { operator, reviewer, id } = grant;
  ask(submit);
  const pair = () => db.pairReviewer(id, reviewer);
  const old = pair();
  advance(300000);
  assert.throws(() => old.confirm(operator, old.challenge), denied);
  const active = pair();
  const route = active.confirm(operator, active.challenge);
  report(db, reviewer);
  const auth = {
    queue: route.queue,
    proof: active.proof,
    ...route.reviewNotice(),
  };
  advance(900000);
  assert.throws(() => route.dot.read(reviewer, auth), denied);
  assert.equal(ask(status).state, "running");
  advance(2400000);
  assert.throws(pair, denied);
  assert.throws(() => ask(status), denied);
  assert.throws(() => ask(submit), denied);
});

test("acceptance never releases raw, extra or out-of-scope evidence", (t) => {
  for (const output of [
    "private text",
    JSON.stringify({ ...evidence, notes: "private" }),
    JSON.stringify({ ...evidence, sources: [{ path: "outside.ts", line: 1 }] }),
  ]) {
    const f = start(t);
    const { db, grant, ask, status } = f;
    const final = submitFinding(f, output);
    db.acknowledge(grant.owner, final.messageId, "accept", "private");
    assert.deepEqual(ask(status), {
      state: "needs_attention",
      decision: "accept",
    });
  }
});

test("an owner's requeue remains visible only for the original attempt", (t) => {
  const f = start(t);
  const { db, grant, route, ask, status, objective } = f;
  const { reviewer, owner } = grant;
  const result = submitFinding(f, JSON.stringify(evidence));
  db.acknowledge(owner, result.messageId, "requeue", "Private change request");
  const held = { state: "needs_attention", decision: "requeue" };
  assert.deepEqual(ask(status), held);
  const next = db.assign(owner, objective, reviewer, "Hosted reviewer");
  db.claim(reviewer, next.attemptId);
  assert.equal(route.current(), false);
  assert.deepEqual(ask(status), held);
  assert.throws(() => db.pairReviewer(grant.id, reviewer), denied);
  const later = db.finish(
    reviewer,
    next.attemptId,
    "completed",
    "New result",
    JSON.stringify({ ...evidence, finding: "For another attempt only." }),
  );
  db.acknowledge(owner, later.messageId, "accept", "Reviewed separately");
  assert.deepEqual(ask(status), held);
});

test("request boards cannot initialize or extend an ordinary board", (t) => {
  const { path } = fixture(t);
  const other = join(path, "..", "ordinary.sqlite");
  const db = new Store(other, Date.now, "");
  try {
    assert.throws(() => new RequestBoard(other, "create"), { code: "EEXIST" });
    assert.throws(() => new RequestBoard(other, "existing"), denied);
    assert.equal(
      db.one("SELECT 1 FROM sqlite_schema WHERE name='dot_requests'"),
      undefined,
    );
  } finally {
    db.db.close();
  }
});
