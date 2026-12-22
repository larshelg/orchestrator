import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { handoff } from "../scripts/dot-handoff.mjs";

function fixture(t) {
  let clock = Date.now();
  const pilot = handoff(() => clock);
  t.after(() => pilot.close());
  const { dot, queue } = pilot;
  const session = randomUUID();
  assert.throws(() => dot.pair("", queue));
  assert.throws(() => dot.pair(session, "wrong"));
  const { challenge, proof } = dot.pair(session, queue);
  assert.throws(() => dot.pair(randomUUID(), queue));
  assert.throws(() => pilot.approve(randomUUID()));
  assert.throws(() => pilot.submit(pilot.requestId));
  pilot.approve(challenge);
  assert.throws(() => pilot.approve(challenge));
  return {
    ...pilot,
    proof,
    session,
    advance: (ms) => {
      clock += ms;
    },
  };
}

test("one approved brief, two cross-process commits and one private review", (t) => {
  const p = fixture(t);
  const { dot, db, proof, session, requestId, queue } = p;
  assert.throws(() => p.submit(randomUUID()));
  const objective = p.submit(requestId);
  assert.equal(p.submit(requestId), objective);
  assert.equal(
    db.one("SELECT count(*) n FROM tasks WHERE orchestrator IS NOT NULL").n,
    1,
  );
  assert.equal(db.one("SELECT count(*) n FROM sessions").n, 4);
  assert.equal(p.reconcile(), undefined);
  const before = db.one("PRAGMA data_version").data_version;
  p.writeReports();
  assert.notEqual(db.one("PRAGMA data_version").data_version, before);
  const event = p.reconcile();
  assert.deepEqual(Object.keys(event), ["reference"]);
  assert.equal(p.reconcile(), undefined);
  assert.throws(() => p.writeReports());
  const input = { ...event, queue, proof };
  const { reports } = dot.read(session, input);
  assert.deepEqual(
    reports.map((r) => r.answer),
    ["18", "34"],
  );
  const [a, b] = reports;
  const accept = { ...input, messageId: a.id, decision: "accept" };
  for (const [actor, change] of [
    [randomUUID(), {}],
    [session, { queue: "other" }],
    [session, { reference: randomUUID() }],
    [session, { proof: "invalid" }],
    [session, { proof: undefined }],
  ]) {
    assert.throws(() => dot.read(actor, { ...input, ...change }));
    assert.throws(() => dot.decide(actor, { ...accept, ...change }));
  }
  const worker = db.one("SELECT sender FROM messages WHERE id=?", a.id).sender;
  assert.throws(() => db.acknowledge(worker, a.id, "accept", "Wrong role"));
  assert.throws(() => dot.decide(worker, accept));
  const other = db.send(worker, p.reviewer, "unrelated");
  assert.throws(() =>
    dot.decide(session, { ...accept, messageId: other.messageId }),
  );
  assert.throws(() => dot.decide(session, { ...accept, decision: "ack" }));
  assert.throws(() => p.inspect(randomUUID()));
  assert.deepEqual(
    p.inspect(requestId).map((r) => r.decision),
    [null, null],
  );
  assert.deepEqual(dot.decide(session, accept), dot.decide(session, accept));
  assert.throws(() => dot.decide(session, { ...accept, decision: "requeue" }));
  dot.decide(session, { ...input, messageId: b.id, decision: "requeue" });
  assert.deepEqual(dot.read(session, input).reports, []);
  assert.deepEqual(
    p.inspect(requestId).map((r) => r.decision),
    ["accept", "requeue"],
  );
  assert.equal(db.one("SELECT count(*) n FROM attempts").n, 3);
  assert.equal(
    db.one("SELECT count(*) n FROM messages WHERE acknowledged_at IS NOT NULL")
      .n,
    2,
  );
  assert.equal(db.one("PRAGMA integrity_check").integrity_check, "ok");
  assert.deepEqual(db.all("PRAGMA foreign_key_check"), []);
  p.revoke();
  assert.throws(() => dot.read(session, input));
  assert.throws(() => dot.decide(session, accept));
});

test("rolled-back intake cannot wake the dot", (t) => {
  const p = fixture(t);
  const before = p.db.all("SELECT * FROM events");
  p.db.db.exec(
    "CREATE TEMP TRIGGER stop BEFORE INSERT ON tasks WHEN NEW.title='B' BEGIN SELECT RAISE(ABORT,'rollback'); END",
  );
  assert.throws(() => p.submit(p.requestId), /rollback/);
  assert.deepEqual(p.db.all("SELECT * FROM events"), before);
  assert.equal(p.db.one("SELECT count(*) n FROM tasks").n, 0);
  assert.equal(p.reconcile(), undefined);
  assert.throws(() => p.inspect(p.requestId));
});

test("expired approval blocks reading and deciding a pending report", (t) => {
  const p = fixture(t);
  p.submit(p.requestId);
  p.writeReports();
  const input = { ...p.reconcile(), queue: p.queue, proof: p.proof };
  const { reports } = p.dot.read(p.session, input);
  p.advance(900000);
  assert.throws(() => p.dot.read(p.session, input));
  assert.throws(() =>
    p.dot.decide(p.session, {
      ...input,
      messageId: reports[0].id,
      decision: "accept",
    }),
  );
  assert.deepEqual(
    p.inspect(p.requestId).map((r) => r.decision),
    [null, null],
  );
});

test("a later child under the same objective is outside the approved pair", (t) => {
  const p = fixture(t);
  p.submit(p.requestId);
  p.writeReports();
  const input = { ...p.reconcile(), queue: p.queue, proof: p.proof };
  const worker = randomUUID();
  const task = p.db.create(p.reviewer, "C", "Unrelated");
  const job = p.db.assign(p.reviewer, task.taskId, worker, "C");
  p.db.claim(worker, job.attemptId);
  const other = p.db.finish(worker, job.attemptId, "completed", "0", "0");
  assert.equal(p.dot.read(p.session, input).reports.length, 2);
  assert.throws(() =>
    p.dot.decide(p.session, {
      ...input,
      messageId: other.messageId,
      decision: "accept",
    }),
  );
  assert.equal(p.inspect(p.requestId).length, 2);
});

function localTrial(t) {
  const p = handoff(Date.now, "local");
  t.after(() => p.close());
  const sid = randomUUID();
  const { challenge, proof } = p.dot.pair(sid, p.queue);
  p.approve(challenge);
  p.submit(p.requestId);
  return { p, sid, input: { ...p.launchEvent(), queue: p.queue, proof } };
}

test("private launch is bound to one fixed local task and a separate review reference", (t) => {
  const { p, sid, input } = localTrial(t);
  const launch = () => p.dot.launch(sid, input);
  assert.throws(() => p.dot.launch(randomUUID(), input));
  assert.throws(() => p.dot.launch(sid, { ...input, reference: randomUUID() }));
  assert.throws(() => p.dot.launch(sid, { ...input, queue: "wrong" }));
  assert.throws(() => p.dot.launch(sid, { ...input, proof: undefined }));
  assert.throws(() => p.dot.read(sid, input));
  assert.equal(launch().state, "queued");
  assert.deepEqual(launch(), { state: "queued" });
  const job = p.runs.take(p.reviewer);
  assert(job);
  assert.equal(p.runs.take(p.reviewer), undefined);
  p.db.claim(p.runs.identity(job, true), job.attemptId);
  p.runs.ready(job, "ses_local", job.model, "medium");
  p.runs.next(job);
  const message = p.db.finish(
    p.runs.identity(job),
    job.attemptId,
    "completed",
    "18",
    "4+6+8",
  );
  assert.equal(p.reconcile(), undefined);
  p.runs.endDelivery(job, "end_turn");
  p.runs.close(job, "end_turn");
  const report = { ...input, ...p.reconcile() };
  assert.notEqual(report.reference, input.reference);
  assert.throws(() => p.dot.read(sid, input));
  assert.throws(() => p.dot.launch(sid, report));
  assert.equal(p.dot.read(sid, report).reports[0].id, message.messageId);
  p.dot.decide(sid, {
    ...report,
    messageId: message.messageId,
    decision: "accept",
  });
  assert.equal(p.inspect(p.requestId)[0].decision, "accept");
  assert.equal(p.db.one("SELECT count(*) n FROM acp_runs").n, 1);
});

test("one unconfirmed request holds the second before dispatch and revocation fences the Worker", async (t) => {
  const { checkedReservation } = await import("../scripts/dot-worker.mjs");
  const { p, sid, input } = localTrial(t);
  const { runs, reviewer, db } = p;
  p.dot.launch(sid, input);
  const job = runs.take(reviewer);
  db.claim(runs.identity(job, true), job.attemptId);
  runs.ready(job, "ses_local", job.model, "medium");
  const turn = runs.next(job);
  const reserve = () =>
    checkedReservation(
      p,
      (id, charge) => runs.reserve(job, id, charge),
      turn.request,
      { effort: "medium", inputBytes: 20, outputTokens: 10 },
    );
  reserve();
  assert.equal(runs.providerStatus(reviewer).remaining.requests, 1);
  assert.throws(reserve, /outstanding send/);
  assert.equal(db.one("SELECT count(*) n FROM acp_sends").n, 1);
  assert.equal(runs.take(reviewer), undefined);
  p.revoke();
  assert.throws(() =>
    db.finish(runs.identity(job), job.attemptId, "completed", "late", "late"),
  );
  assert.throws(() => p.dot.launch(sid, input));
  assert.equal(db.one("SELECT count(*) n FROM messages").n, 0);
});
