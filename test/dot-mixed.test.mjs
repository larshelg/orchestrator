import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { z } from "zod";
import { cloudCatalog } from "../dist/cloud-catalog.js";
import { pollInbox } from "../dist/dispatcher.js";
import { connectTrialWorker, mixedTrial } from "../scripts/dot-mixed.mjs";

test("a local reminder addresses only the chosen reviewer on its disposable board", async (t) => {
  const revision = "a".repeat(40);
  const reviewer = randomUUID();
  const local = mixedTrial(revision, Date.now, reviewer).pilot;
  const hosted = mixedTrial(revision).pilot;
  t.after(() => {
    local.close();
    hosted.close();
  });
  for (const p of [local, hosted]) {
    const { challenge } = p.dot.pair(randomUUID(), p.queue);
    p.approve(challenge);
    p.submit(p.requestId);
  }
  assert.equal(local.reviewer, reviewer);
  assert.notEqual(hosted.reviewer, reviewer);
  const sender = local.db.session(reviewer).owner;
  local.db.send(sender, reviewer, "Synthetic reviewer notice");
  const sent = [];
  const send = async (id) => sent.push(id);
  assert((await pollInbox(local.db, reviewer, send)).sent);
  assert(!(await pollInbox(hosted.db, hosted.reviewer, send)).sent);
  await assert.rejects(pollInbox(hosted.db, reviewer, send));
  assert.deepEqual(sent, [reviewer]);
});

async function setup(t) {
  let time = Date.now();
  const commit = "a".repeat(40);
  const trial = mixedTrial(commit, () => time);
  const { pilot, dot } = trial;
  const worker = await connectTrialWorker(trial);
  t.after(async () => {
    await worker.close();
    pilot.close();
  });
  const { id, tools } = await cloudCatalog("private");
  assert.deepEqual(worker.tools, tools);
  assert.equal(tools.length, 7);
  const sid = randomUUID(),
    cloud = randomUUID(),
    threadId = randomUUID();
  const { proof, challenge } = dot.pair(sid, pilot.queue);
  const request = (name, args, session = cloud) =>
    worker.call(session, name, args);
  const rejected = async (...args) =>
    assert.equal((await request(...args)).isError, true);
  async function call(...args) {
    const result = await request(...args);
    assert(!result.isError, args[0]);
    return z
      .record(z.string(), z.unknown())
      .parse(JSON.parse(result.content[0].text));
  }
  const catalog = { catalog: id };
  await rejected("register_session", catalog);
  pilot.approve(challenge);
  assert.equal(pilot.submit(pilot.requestId), pilot.submit(pilot.requestId));
  const input = { queue: pilot.queue, proof, ...pilot.launchEvent() };
  const pair = () => call("register_session", catalog);
  const approve = (challenge, overrides = {}) =>
    dot.authorize(sid, { ...input, threadId, commit, challenge, ...overrides });
  return {
    ...trial,
    sid,
    cloud,
    pair,
    call,
    rejected,
    input,
    catalog,
    approve,
    threadId,
    advance: (ms) => {
      time += ms;
    },
  };
}

test("cloud approval binds one checkout, task, session and current attempt", async (t) => {
  const {
    pilot: p,
    sid,
    cloud,
    pair,
    approve,
    dot,
    input,
    threadId,
    rejected,
    catalog,
    call,
    inspect,
  } = await setup(t);
  await rejected("register_session", catalog, sid);
  const { challenge, proof } = await pair();
  assert.throws(() =>
    dot.authorize(cloud, {
      ...input,
      threadId,
      commit: "a".repeat(40),
      challenge,
    }),
  );
  assert.throws(() => approve(challenge, { proof }));
  assert.throws(() => approve(challenge, { commit: "b".repeat(40) }));
  assert.throws(() => approve(randomUUID()));
  assert.throws(() => approve(challenge, { reference: randomUUID() }));
  assert.throws(() => inspect(randomUUID()));
  assert.equal(p.db.one("SELECT count(*) n FROM acp_runs").n, 0);
  const { attemptId } = approve(challenge);
  assert.throws(() => approve(challenge));
  const access = { attemptId, proof };
  await rejected("claim_task", access, randomUUID());
  await rejected("claim_task", access, sid);
  await rejected("claim_task", { ...access, proof: input.proof });
  const local = p.runs.status(p.reviewer, p.requestId);
  await rejected("claim_task", { ...access, attemptId: local.attemptId });
  assert.throws(() => p.db.claim(threadId, attemptId));
  assert.equal((await call("claim_task", access)).title, "B");
  p.revoke();
  await rejected("update_progress", { ...access, detail: "late" });
  assert.throws(() => dot.read(sid, input));
});

test("expired challenges roll back assignment and objective expiry fences an approved Worker", async (t) => {
  const { pilot: p, pair, approve, advance, rejected } = await setup(t);
  const expired = await pair();
  advance(300000);
  assert.throws(() => approve(expired.challenge));
  assert.equal(p.db.one("SELECT count(*) n FROM attempts").n, 1);
  const { challenge, proof } = await pair();
  const { attemptId } = approve(challenge);
  advance(600000);
  await rejected("claim_task", { attemptId, proof });
});

test("same cloud thread corrects a requeued subtotal once, retaining the accepted local report", async (t) => {
  const {
    pilot: p,
    dot,
    sid,
    cloud,
    input,
    call,
    rejected,
    pair,
    approve,
    inspect,
    catalog,
  } = await setup(t);
  const a = await pair();
  const stale = await pair();
  const first = approve(a.challenge);
  const b1 = { attemptId: first.attemptId, proof: a.proof };
  await call("claim_task", b1);
  const wrong = { ...b1, summary: "34", evidence: "3+5+7+9+11" };
  const message = await call("complete_task", wrong);
  await rejected("register_session", catalog);
  assert.throws(() => dot.read(sid, input));
  const { db, runs, reviewer, requestId } = p;
  const job = runs.take(reviewer);
  db.claim(runs.identity(job, true), job.attemptId);
  runs.ready(job, "ses_trial", job.model, "medium");
  runs.next(job);
  db.finish(runs.identity(job), job.attemptId, "completed", "18", "4+6+8");
  assert.throws(() => dot.read(sid, input));
  runs.endDelivery(job, "end_turn");
  runs.close(job, "end_turn");
  assert.throws(() => dot.read(cloud, input));
  const reject = {
    ...input,
    messageId: message.messageId,
    decision: "requeue",
    reason: "The five terms total 35, not 34.",
  };
  assert.throws(() => dot.decide(sid, reject));
  const [local, bad] = dot.read(sid, input).reports;
  assert.equal(bad.id, message.messageId);
  assert.throws(() => dot.decide(cloud, reject));
  assert.throws(() => dot.decide(sid, { ...reject, reason: "" }));
  assert.throws(() => dot.decide(sid, { ...reject, reason: input.proof }));
  const accept = (id) =>
    dot.decide(sid, {
      ...input,
      messageId: id,
      decision: "accept",
      reason: "Checked the sum.",
    });
  accept(local.id);
  dot.decide(sid, reject);
  assert.equal(inspect(requestId).final, null);
  assert.throws(() => dot.finish(sid, { ...input, total: 52 }));
  await rejected("complete_task", wrong);
  await rejected("register_session", catalog, randomUUID());
  assert.throws(() => approve(stale.challenge));
  const retry = await pair();
  assert.throws(() => approve(retry.challenge, { threadId: randomUUID() }));
  const second = approve(retry.challenge);
  assert.notEqual(second.attemptId, first.attemptId);
  await rejected("claim_task", { ...b1, attemptId: second.attemptId });
  const b2 = { attemptId: second.attemptId, proof: retry.proof };
  await call("claim_task", b2);
  const fixed = await call("complete_task", {
    ...b2,
    summary: "35",
    evidence: wrong.evidence,
  });
  assert.throws(() => accept(fixed.messageId));
  dot.read(sid, input);
  assert.throws(() =>
    dot.decide(sid, { ...reject, messageId: fixed.messageId }),
  );
  accept(fixed.messageId);
  assert.throws(() => dot.finish(cloud, { ...input, total: 53 }));
  assert.throws(() => dot.finish(sid, { ...input, total: 52 }));
  dot.finish(sid, { ...input, total: 53 });
  assert.throws(() => dot.finish(sid, { ...input, total: 53 }));
  const result = inspect(requestId);
  assert.equal(result.final.body, "53");
  assert.deepEqual(result.final.accepted, [local.id, fixed.messageId]);
  assert.deepEqual(
    result.reports.map((r) => [r.label, r.answer, r.decision]),
    [
      ["A", "18", "accept"],
      ["B", "34", "requeue"],
      ["B", "35", "accept"],
    ],
  );
  assert.equal(db.one("SELECT count(*) n FROM acp_runs").n, 1);
  assert.equal(
    db.one("SELECT count(*) n FROM cloud_routes WHERE approved=1").n,
    0,
  );
  assert.equal(db.one("SELECT count(*) n FROM messages").n, 4);
  assert.deepEqual(db.all("PRAGMA foreign_key_check"), []);
});
