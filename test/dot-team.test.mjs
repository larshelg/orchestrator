import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { randomUUID } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { z } from "zod";
import { AcpRuns, models } from "../dist/acp-runs.js";
import { cloudCatalog } from "../dist/cloud-catalog.js";
import { RequestBoard } from "../dist/dot-requests.js";
import { fixtureApproval } from "../scripts/acp-fixture.mjs";
import { connectTrialWorker } from "../scripts/dot-mixed.mjs";
import { pollInbox } from "../dist/dispatcher.js";
import { followReview } from "../scripts/dot-recovery.mjs";
import { reviewHost } from "../scripts/dot-test-host.mjs";

const revision = "6ad8de366c952a929327e5be0accb0b989d62018";
const delivery = {
  title: "How long are a reminder lease and its first retry delay?",
  path: "src/dispatcher.ts",
  local: ["The lease lasts 30 seconds.", 9, /leaseMs = 30_000/],
  cloud: ["The first retry delay is 120 seconds.", 10, /retryMs = \[120_000,/],
};
const access = {
  title: "How long do registration and approved cloud access last?",
  path: "src/cloud-grants.ts",
  local: ["Registration lasts five minutes.", 6, /pendingMs = 5 \* 60_000/],
  cloud: ["Approval lasts fifteen minutes.", 7, /grantMs = 15 \* 60_000/],
};
function report(spec, role) {
  const [summary, line] = spec[role];
  return { summary, evidence: JSON.stringify([{ path: spec.path, line }]) };
}

async function fixture(t, spec, reviewer = randomUUID()) {
  let now = Date.now();
  const dir = mkdtempSync(join(tmpdir(), "coord-mixed-"));
  const path = join(dir, "board.sqlite");
  const db = new RequestBoard(path, "create", () => now);
  t.after(() => {
    db.db.close();
    rmSync(dir, { recursive: true, force: true });
  });
  const owner = randomUUID(),
    operator = randomUUID(),
    requester = randomUUID(),
    id = randomUUID();
  const brief = {
    title: spec.title,
    project: "coordinator",
    revision,
    inputs: [spec.path],
    criteria: "Report both durations with a file and line for each.",
    workers: 2,
    corrections: 1,
    expiresAt: now + 3600000,
    stopWhen: "Stop on a checkout mismatch or an uncertain send.",
  };
  db.register(owner, undefined, "Owner");
  db.approveRequest({ id, owner, operator, requester, reviewer, brief });
  const ask = db.requester(operator, requester);
  ask({ op: "submit", id, brief });
  const pair = db.pairReviewer(id, reviewer);
  const pilot = pair.confirm(operator, pair.challenge);
  const { team } = pilot;
  const local = db.create(reviewer, "First duration", brief.title).taskId;
  const cloud = db.create(reviewer, "Second duration", brief.title).taskId;
  const runs = new AcpRuns(db);
  runs.setEnabled(reviewer, true);
  runs.approve(
    reviewer,
    fixtureApproval([local], {
      model: models[1],
      efforts: ["medium"],
      requests: 2,
      expiresAt: brief.expiresAt,
    }),
  );
  const session = randomUUID(),
    thread = randomUUID();
  team.bind({
    local,
    cloud,
    session,
    thread,
    model: models[1],
    effort: "medium",
  });
  const worker = await connectTrialWorker({ pilot, auth: team.auth });
  t.after(() => worker.close());
  const catalog = await cloudCatalog("private");
  assert.deepEqual(worker.tools, catalog.tools);
  assert.deepEqual(
    worker.tools.map((tool) => tool.name),
    JSON.parse(readFileSync("scripts/cloud-tools.json", "utf8")),
  );
  async function call(name, args, sid = session) {
    const result = await worker.call(sid, name, args);
    if (result.isError) throw Error("Worker denied");
    return z
      .record(z.string(), z.unknown())
      .parse(JSON.parse(result.content[0].text));
  }
  const register = (sid) =>
    call("register_session", { catalog: catalog.id }, sid);
  const credentials = { proof: pair.proof, queue: pilot.queue };
  const approve = (challenge, changes, caller = reviewer) =>
    team.approve(caller, {
      ...credentials,
      reference: team.launch,
      thread,
      revision,
      challenge,
      ...changes,
    });
  function localTurn() {
    const job = runs.take(reviewer);
    db.claim(runs.identity(job, true), job.attemptId);
    runs.ready(job, "ses_mixed", job.model, "medium");
    const turn = runs.next(job);
    const confirm = runs.reserve(job, turn.request, {
      effort: "medium",
      inputBytes: 20,
      outputTokens: 10,
    });
    return { job, confirm };
  }
  function localReport() {
    const { job, confirm } = localTurn();
    const { summary, evidence } = report(spec, "local");
    const { messageId } = db.finish(
      runs.identity(job),
      job.attemptId,
      "completed",
      summary,
      evidence,
    );
    return {
      messageId,
      confirm,
      close() {
        runs.endDelivery(job, "end_turn");
        runs.close(job, "end_turn");
      },
    };
  }
  const status = (board = db) =>
    board.requester(operator, requester)({ op: "status", id });
  const finding = [spec.local[0], spec.cloud[0]].join(" ");
  return {
    db,
    owner,
    reviewer,
    requester,
    path,
    brief,
    pilot,
    thread,
    session,
    credentials,
    call,
    register,
    approve,
    localReport,
    localTurn,
    operator,
    pair,
    status,
    finding,
    advance(ms) {
      now += ms;
    },
  };
}

async function start(f) {
  const { proof, challenge } = await f.register();
  const { attemptId } = f.approve(challenge);
  const input = { attemptId, proof };
  await f.call("claim_task", input);
  return input;
}

test("revision, current challenge, intended native task and session fence both assignments", async (t) => {
  const f = await fixture(t, delivery);
  const { db, register, reviewer, approve, call, session, pilot } = f;
  await assert.rejects(register(reviewer));
  await assert.rejects(register(randomUUID()));
  const old = await register();
  f.advance(300000);
  assert.throws(() => approve(old.challenge));
  const { challenge, proof } = await register();
  await assert.rejects(call("claim_task", { attemptId: 2, proof }));
  assert.throws(() => approve(randomUUID()));
  assert.throws(() => approve(challenge, { revision: "b".repeat(40) }));
  assert.throws(() => approve(challenge, { thread: randomUUID() }));
  assert.throws(() => approve(challenge, { proof }));
  assert.throws(() => approve(challenge, {}, session));
  assert.equal(db.one("SELECT count(*) n FROM attempts").n, 1);
  assert.equal(db.one("SELECT count(*) n FROM acp_runs").n, 0);
  const { attemptId } = approve(challenge);
  assert.throws(() => approve(challenge));
  await assert.rejects(call("claim_task", { attemptId, proof }, randomUUID()));
  await assert.rejects(
    call("claim_task", { attemptId, proof: f.credentials.proof }),
  );
  assert.throws(() => db.claim(f.thread, attemptId));
  pilot.revoke();
  await assert.rejects(call("claim_task", { attemptId, proof }));
});

function verifyResult(f, spec, local, cloud) {
  const { db, owner, requester, path, status } = f;
  const messages = db.inbox(owner);
  assert.equal(messages.length, 1);
  const receipt = {
    finding: f.finding,
    sources: [spec.local, spec.cloud].map(([, line]) => ({
      path: spec.path,
      line,
    })),
    reports: [local, cloud],
  };
  assert.deepEqual(JSON.parse(messages[0].evidence), receipt);
  assert.deepEqual(status(), { state: "review", decision: null });
  for (const [i, source] of receipt.sources.entries()) {
    const line = readFileSync(source.path, "utf8").split("\n")[source.line - 1];
    assert.match(line, [spec.local, spec.cloud][i][2]);
  }
  db.acknowledge(owner, messages[0].id, "accept", "Verified both cited lines.");
  const reader = new RequestBoard(path, "existing");
  try {
    assert.deepEqual(status(reader), {
      state: "done",
      decision: "accept",
      evidence: receipt,
    });
    assert.equal(reader.session(requester), undefined);
    assert.equal(
      reader.one(
        "SELECT count(*) n FROM messages WHERE recipient=? AND kind='completed'",
        owner,
      ).n,
      1,
    );
    assert.equal(reader.one("SELECT count(*) n FROM acp_runs").n, 1);
    assert.equal(
      reader.one("SELECT count(*) n FROM cloud_routes WHERE approved=1").n,
      0,
    );
    assert.deepEqual(reader.all("PRAGMA foreign_key_check"), []);
    assert.equal(reader.one("PRAGMA integrity_check").integrity_check, "ok");
  } finally {
    reader.db.close();
  }
}

test("one watch serves local-first and cloud-first briefs with separate authority and accepted citations", async (t) => {
  const reviewer = randomUUID();
  const a = await fixture(t, delivery, reviewer);
  const host = await reviewHost(t, a.pilot, reviewer, {
    queue: randomUUID(),
    challenge: randomUUID(),
  });
  const sub = await host.subscribe();
  assert.throws(() => host.replace(a.pilot));
  const read = (input, sid) => host.tool("read_trial_reports", input, sid);
  const decide = (input, messageId, decision = "accept", reason, sid) =>
    host.tool(
      "review_trial_report",
      { ...input, messageId, decision, reason },
      sid,
    );
  const wake = async (f) => {
    assert((await host.listener.publish()).sent);
    const { event, sub: id } = host.received.at(-1);
    assert.equal(id, sub.id);
    return { ...f.credentials, reference: event.data.reference };
  };
  const { tools } = await host.call("tools/list", {});
  assert.deepEqual(tools.map((tool) => tool.name).sort(), [
    "answer_trial_blocker",
    "read_trial_reports",
    "review_trial_report",
  ]);
  const first = await start(a);
  const localA = a.localReport();
  localA.confirm(true);
  localA.close();
  const inputA = await wake(a);
  const initial = await read(inputA);
  assert.deepEqual(initial.brief, a.brief);
  assert.deepEqual(initial.reports, [
    { id: localA.messageId, worker: "local", ...report(delivery, "local") },
  ]);
  await decide(inputA, localA.messageId);
  const finishA = () =>
    a.pilot.dot.finish(reviewer, { ...inputA, finding: a.finding });
  assert.throws(finishA);
  const cloudA = await a.call("complete_task", {
    ...first,
    ...report(delivery, "cloud"),
  });
  assert.deepEqual((await read(inputA)).reports, [
    { id: cloudA.messageId, worker: "cloud", ...report(delivery, "cloud") },
  ]);
  await decide(inputA, cloudA.messageId);
  await assert.rejects(decide(inputA, cloudA.messageId));
  finishA();
  assert.throws(finishA);
  verifyResult(a, delivery, localA.messageId, cloudA.messageId);

  const b = await fixture(t, access, reviewer);
  assert.throws(() => host.replace({ ...b.pilot, reviewer: randomUUID() }));
  host.replace(b.pilot);
  const stale = await b.register();
  const firstB = await start(b);
  await assert.rejects(
    b.call("update_progress", {
      ...firstB,
      proof: first.proof,
      detail: "Wrong job",
    }),
  );
  const bad = await b.call("complete_task", {
    ...firstB,
    summary: access.cloud[0],
    evidence: "[]",
  });
  const inputB = await wake(b);
  assert.notEqual(inputA.queue, inputB.queue);
  assert.notEqual(inputA.reference, inputB.reference);
  assert.notEqual(inputA.proof, inputB.proof);
  for (const input of [
    inputA,
    { ...inputB, proof: inputA.proof },
    { ...inputB, reference: inputA.reference },
    { ...inputB, queue: inputA.queue },
  ]) {
    await assert.rejects(read(input));
    await assert.rejects(
      decide(input, bad.messageId, "requeue", "Missing citation"),
    );
  }
  for (const sid of [b.session, b.thread]) {
    await assert.rejects(read(inputB, sid));
    await assert.rejects(
      decide(inputB, bad.messageId, "requeue", "Missing citation", sid),
    );
    assert.throws(() =>
      b.pilot.dot.finish(sid, { ...inputB, finding: b.finding }),
    );
  }
  const early = await read(inputB);
  assert.deepEqual(early.brief, b.brief);
  assert.deepEqual(
    early.reports.map((r) => r.worker),
    ["cloud"],
  );
  await assert.rejects(decide(inputB, bad.messageId));
  const localB = b.localReport();
  localB.confirm(true);
  localB.close();
  assert.deepEqual(
    (await read(inputB)).reports.map((r) => r.worker),
    ["cloud", "local"],
  );
  await assert.rejects(
    decide(inputB, localB.messageId, "requeue", "Repeat local work"),
  );
  await decide(inputB, localB.messageId);
  for (const reason of [undefined, " ", inputB.proof])
    await assert.rejects(decide(inputB, bad.messageId, "requeue", reason));
  const reason = "Cite the approved grant lifetime with its file and line.";
  await decide(inputB, bad.messageId, "requeue", reason);
  const finishB = () =>
    b.pilot.dot.finish(reviewer, { ...inputB, finding: b.finding });
  assert.throws(finishB);
  assert.deepEqual(b.db.inbox(b.owner), []);
  await assert.rejects(b.register(randomUUID()));
  assert.throws(() => b.approve(stale.challenge));
  const fresh = await b.register();
  assert.throws(() => b.approve(fresh.challenge, { thread: randomUUID() }));
  assert.throws(() => b.approve(fresh.challenge, { revision: "b".repeat(40) }));
  const { attemptId, reason: correction } = b.approve(fresh.challenge);
  assert.equal(correction, reason);
  const retry = { attemptId };
  assert.notEqual(retry.attemptId, firstB.attemptId);
  await assert.rejects(b.call("claim_task", { ...retry, proof: firstB.proof }));
  const corrected = { ...retry, proof: fresh.proof };
  await b.call("claim_task", corrected);
  const good = await b.call("complete_task", {
    ...corrected,
    ...report(access, "cloud"),
  });
  assert.deepEqual((await read(inputB)).reports, [
    { id: good.messageId, worker: "cloud", ...report(access, "cloud") },
  ]);
  await assert.rejects(decide(inputB, good.messageId, "requeue", reason));
  await decide(inputB, good.messageId);
  assert.throws(() =>
    b.pilot.dot.finish(b.session, { ...inputB, finding: b.finding }),
  );
  assert.throws(() =>
    b.pilot.dot.finish(reviewer, { ...inputA, finding: a.finding }),
  );
  assert.throws(() =>
    b.pilot.dot.finish(reviewer, { ...inputB, finding: inputB.proof }),
  );
  finishB();
  assert.throws(finishB);
  verifyResult(b, access, localB.messageId, good.messageId);
  const history = b.db.all(
    "SELECT a.task_id,a.worker,m.decision,m.note FROM attempts a JOIN messages m ON m.attempt_id=a.id WHERE a.worker=? ORDER BY a.id",
    b.thread,
  );
  assert.deepEqual(
    history.map((r) => r.decision),
    ["requeue", "accept"],
  );
  assert.equal(history[0].task_id, history[1].task_id);
  assert.equal(history[0].note, reason);
  await host.unsubscribe();
  assert.equal(host.received.length, 3);
  assert.notEqual(host.received[1].id, host.received[2].id);
});

async function acceptedPair(t) {
  const f = await fixture(t, delivery);
  const grant = await start(f);
  const cloud = await f.call("complete_task", {
    ...grant,
    ...report(delivery, "cloud"),
  });
  const local = f.localReport();
  const input = { ...f.credentials, ...f.pilot.reviewNotice() };
  const { dot } = f.pilot;
  for (const messageId of [cloud.messageId, local.messageId]) {
    dot.decide(f.reviewer, { ...input, messageId, decision: "accept" });
  }
  const finish = () => dot.finish(f.reviewer, { ...input, finding: f.finding });
  return { f, cloud, local, finish };
}

for (const held of ["local exit", "provider response"]) {
  test(`two accepted reports still need the ${held}`, async (t) => {
    const { f, local, cloud, finish } = await acceptedPair(t);
    const exit = () => local.close();
    const response = () => local.confirm(true);
    const [first, last] =
      held === "local exit" ? [response, exit] : [exit, response];
    first();
    assert.throws(finish, /Request unavailable/);
    assert.deepEqual(f.db.inbox(f.owner), []);
    last();
    finish();
    verifyResult(f, delivery, local.messageId, cloud.messageId);
  });
}

test("the requester withholds a manually approved receipt with mismatched report IDs", async (t) => {
  const { f, local } = await acceptedPair(t);
  local.confirm(true);
  local.close();
  // Bypass the scoped submission as the trusted host. Even owner acceptance
  // cannot make two copies of the local report count as both Workers.
  const { attempt } = f.db.one("SELECT attempt FROM dot_requests");
  const receipt = f.db.finish(
    f.reviewer,
    attempt,
    "completed",
    f.finding,
    JSON.stringify({
      finding: f.finding,
      sources: [delivery.local, delivery.cloud].map(([, line]) => ({
        path: delivery.path,
        line,
      })),
      reports: [local.messageId, local.messageId],
    }),
  );
  f.db.acknowledge(f.owner, receipt.messageId, "accept", "Manual acceptance");
  assert.deepEqual(f.status(), {
    state: "needs_attention",
    decision: "accept",
  });
});

test("a citation outside the approved inputs cannot be accepted", async (t) => {
  const f = await fixture(t, delivery);
  const grant = await start(f);
  const { messageId } = await f.call("complete_task", {
    ...grant,
    ...report(access, "cloud"),
  });
  const input = { ...f.credentials, ...f.pilot.reviewNotice(), messageId };
  assert.throws(
    () => f.pilot.dot.decide(f.reviewer, { ...input, decision: "accept" }),
    /Request unavailable/,
  );
  assert.equal(f.db.inbox(f.reviewer)[0].decision, null);
});

// Count all prepared statements while the host waits. Advance the board and
// its single timeout together without sleeping or polling the listener.
function monitor(t, f, host) {
  let timer,
    state,
    reads = 0;
  const sql = f.db.db;
  const prepare = sql.prepare.bind(sql);
  sql.prepare = (...args) => {
    reads++;
    return prepare(...args);
  };
  const clock = {
    setTimeout(fn, ms) {
      assert.equal(timer, undefined);
      assert(ms > 0);
      timer = { fn, ms };
      return timer;
    },
    clearTimeout() {
      timer = undefined;
    },
  };
  const observer = followReview(
    host.listener,
    (s) => {
      state = s;
    },
    clock,
  );
  t.after(observer.stop);
  return {
    async signal() {
      await observer.signal();
      return state;
    },
    async due(ms) {
      assert.equal(timer.ms, ms);
      const before = reads;
      f.advance(ms - 1);
      await new Promise((resolve) => setImmediate(resolve));
      assert.equal(reads, before);
      f.advance(1);
      await timer.fn();
      assert(reads > before);
      return state;
    },
    idle() {
      assert.equal(timer, undefined);
    },
  };
}

test("a lost callback produces one bounded inspection and a late local result completes the same run", async (t) => {
  const f = await fixture(t, delivery);
  const { pilot, reviewer, db } = f;
  const host = await reviewHost(t, pilot, reviewer, f.pair);
  await host.subscribe();
  const input = await start(f);
  const watch = monitor(t, f, host);
  assert.equal((await watch.signal()).step, "wait");
  const silent = await watch.due(30000);
  assert.equal(silent.step, "inspect missing report");
  assert.equal(silent.delay, 30000);
  assert.deepEqual(
    silent.children.map((c) => c.state),
    ["assigned", "running"],
  );
  assert.equal(host.received.length, 1);
  const cloud = await f.call("complete_task", {
    ...input,
    ...report(delivery, "cloud"),
  });
  const first = await watch.signal();
  assert.equal(first.step, "review");
  assert.equal(first.inbox[0].id, cloud.messageId);
  const auth = {
    ...f.credentials,
    reference: host.received[1].event.data.reference,
  };
  await host.tool("review_trial_report", {
    ...auth,
    messageId: cloud.messageId,
    decision: "accept",
  });
  assert.equal((await watch.signal()).step, "wait");
  const local = f.localReport();
  local.confirm(true);
  local.close();
  // No callback for the committed report. The outstanding timeout notices it.
  const late = await watch.due(30000);
  assert.equal(late.step, "review");
  assert.deepEqual(
    late.inbox.map((m) => m.id),
    [local.messageId],
  );
  assert.equal(host.received.length, 3);
  await host.tool("review_trial_report", {
    ...auth,
    messageId: local.messageId,
    decision: "accept",
  });
  assert.equal((await watch.signal()).step, "submit");
  const receipt = pilot.dot.finish(reviewer, { ...auth, finding: f.finding });
  const done = await watch.signal();
  assert.equal(done.objective.receipt, receipt.messageId);
  assert.equal(done.step, "owner");
  watch.idle();
  verifyResult(f, delivery, local.messageId, cloud.messageId);
  assert.equal(db.one("SELECT count(*) n FROM attempts").n, 3);
});

test("an unconfirmed send and then a stalled ACP lease hold the original attempt", async (t) => {
  const f = await fixture(t, delivery);
  const host = await reviewHost(t, f.pilot, f.reviewer, f.pair);
  await host.subscribe();
  const cloud = await start(f);
  const { job, confirm } = f.localTurn();
  const watch = monitor(t, f, host);
  assert.equal((await watch.signal()).step, "inspect provider send");
  confirm(true);
  assert.equal((await watch.signal()).step, "wait");
  const stalled = await watch.due(15000);
  assert.equal(stalled.step, "inspect local run");
  assert.equal(stalled.children[0].attempt, job.attemptId);
  assert.equal(stalled.children[0].receipt, null);
  assert.equal(stalled.children[0].local, "busy");
  assert.equal(stalled.children[1].attempt, cloud.attemptId);
  assert.equal(stalled.pendingSend, false);
  assert.equal(stalled.delay, 45000);
  assert.equal(f.db.one("SELECT count(*) n FROM acp_sends").n, 1);
  assert.equal(f.db.one("SELECT count(*) n FROM attempts").n, 3);
  assert.equal(host.received.length, 1);
});

test("a rotated watch cannot extend a job or hide awaiting_ack at expiry", async (t) => {
  const f = await fixture(t, delivery);
  const host = await reviewHost(t, f.pilot, f.reviewer, f.pair);
  const sub = await host.subscribe();
  const grant = await start(f);
  const cloud = await f.call("complete_task", {
    ...grant,
    ...report(delivery, "cloud"),
  });
  const watch = monitor(t, f, host);
  assert.equal((await watch.signal()).step, "review");
  const original = host.delivery.secret;
  const refresh = await host.refresh(3600000);
  assert.equal(refresh.id, sub.id);
  assert.notEqual(host.delivery.secret, original);
  assert.equal((await watch.signal()).delay, 60000);
  const check = await watch.due(60000);
  assert.equal(check.inbox[0].tries, 1);
  assert.deepEqual(check.overdue, [check.children[0].attempt]);
  assert.equal(check.delay, 60000);
  await watch.due(60000);
  await watch.due(300000);
  const expired = await watch.due(480000);
  assert.equal(expired.step, "pair");
  assert.equal(expired.inbox[0].id, cloud.messageId);
  assert.equal(expired.inbox[0].state, "awaiting_ack");
  assert.equal(expired.inbox[0].tries, 3);
  watch.idle();
  assert.equal(host.received.length, 4);
  assert(host.received.every((entry) => entry.sub === sub.id));
  assert.equal(new Set(host.received.slice(1).map((n) => n.id)).size, 3);
  await assert.rejects(host.refresh());
  await assert.rejects(
    host.tool("read_trial_reports", {
      ...f.credentials,
      reference: host.received[1].event.data.reference,
    }),
  );
  assert.equal((await host.listener.publish()).sent, false);
  const evidence = JSON.stringify([
    expired,
    ...["events", "messages", "attempts", "deliveries", "dot_requests"].map(
      (table) => f.db.all(`SELECT * FROM ${table}`),
    ),
  ]);
  for (const secret of [host.delivery.url, original, "whsec_", f.pair.proof])
    assert(!evidence.includes(secret));
});

// Kill an entire listener, including its SQLite connection, verified watch
// and in-memory pairing. Only the independent receiver lives through both.
const childSource = `
import {readFileSync} from "node:fs";
import {RequestBoard} from "./dist/dot-requests.js";
import {reviewListener} from "./dist/dot-events.js";
import {reviewRoute} from "./scripts/dot-recovery.mjs";
import {rpc} from "./scripts/dot-test-host.mjs";
const {time,id,operator,reviewer,auth,filter,delivery,point}=JSON.parse(readFileSync(0,"utf8"));
const db=new RequestBoard(process.env.COORDINATOR_DB,"existing",()=>time);
const pair=db.pairReviewer(id,reviewer);
const pilot=pair.confirm(operator,pair.challenge);
const route=reviewRoute(pilot,()=>true);
const publish=route.publish;
route.publish=send=>publish(async notice=>{
  if(point==="before")process.kill(process.pid,"SIGKILL");
  if(await send(notice))process.kill(process.pid,"SIGKILL");
  throw Error("No acceptance");
});
const listener=reviewListener({...filter,subject:auth.extra.subject,callback:delivery.url},route);
await rpc(listener.app,"events/subscribe",{name:"coordinator.attention_required",arguments:filter,delivery},auth);
await listener.publish();
throw Error("Crash point missed");
`;

async function interrupt(f, host, point) {
  const child = spawn(
    process.execPath,
    ["--input-type=module", "-e", childSource],
    {
      env: { COORDINATOR_DB: f.path, SKYBRIDGE_TELEMETRY_DISABLED: "1" },
      timeout: 15000,
    },
  );
  let logs = "";
  for (const stream of [child.stdout, child.stderr])
    stream.on("data", (chunk) => {
      logs += chunk;
    });
  const closed = once(child, "close");
  const { auth, filter, delivery } = host;
  child.stdin.end(
    JSON.stringify({
      time: f.db.now(),
      id: f.pilot.requestId,
      operator: f.operator,
      reviewer: f.reviewer,
      auth,
      filter,
      delivery,
      point,
    }),
  );
  const [, signal] = await closed;
  assert.equal(signal, "SIGKILL");
  for (const sensitive of [delivery.secret, delivery.url, auth.token])
    assert(!logs.includes(sensitive));
}

function reopen(t, f, host) {
  const db = new RequestBoard(f.path, "existing", f.db.now);
  t.after(() => db.db.close());
  const pair = db.pairReviewer(f.pilot.requestId, f.reviewer);
  const pilot = pair.confirm(f.operator, pair.challenge);
  host.restart(pilot);
  return { pilot, proof: pair.proof, queue: pilot.queue };
}

for (const point of ["before", "after"]) {
  test(`full listener loss ${point} webhook acceptance preserves the occurrence and committed reports`, async (t) => {
    const f = await fixture(t, delivery);
    const { db, reviewer, owner } = f;
    const host = await reviewHost(t, f.pilot, reviewer, f.pair);
    const grant = await start(f);
    const local = f.localReport();
    local.confirm(true);
    local.close();
    const cloud = await f.call("complete_task", {
      ...grant,
      ...report(delivery, "cloud"),
    });
    const original = f.pilot.occurrence();
    const stale = { ...f.credentials, ...f.pilot.reviewNotice() };
    await interrupt(f, host, point);
    assert.equal(host.received.length, point === "before" ? 1 : 2);
    assert.equal(
      db.one("SELECT count(*) n FROM deliveries WHERE state='leased'").n,
      2,
    );
    assert.equal(
      db.one("SELECT count(*) n FROM events WHERE kind='reminder_queued'").n,
      0,
    );
    assert.equal(f.pilot.current(), false);
    // Reminders addressed to the owner used to change the retry ID.
    db.send(reviewer, owner, "Unrelated notice");
    await pollInbox(db, owner, async () => true);
    db.acknowledge(owner, db.inbox(owner)[0].id, "ack", "Seen");
    f.advance(29999);
    await assert.rejects(host.subscribe());
    assert.equal((await host.listener.publish()).sent, false);
    const { pilot, queue, proof } = reopen(t, f, host);
    assert.equal((await host.listener.reconcile()).step, "subscribe");
    await host.subscribe();
    assert.equal((await host.listener.reconcile()).delay, 1);
    f.advance(1);
    const state = await host.listener.reconcile();
    assert.equal(state.step, "review");
    assert.equal(state.delay, 300000);
    const first = host.received.at(-1);
    assert.equal(first.id, original);
    if (point === "after") {
      assert.equal(host.received[1].id, original);
      assert.notEqual(
        host.received[1].event.data.reference,
        first.event.data.reference,
      );
    }
    const read = (event) =>
      host.tool("read_trial_reports", {
        queue,
        proof,
        reference: event.data.reference,
      });
    await assert.rejects(host.tool("read_trial_reports", stale));
    if (point === "after") await assert.rejects(read(host.received[1].event));
    const auth = { queue, proof, reference: first.event.data.reference };
    const decision = {
      ...auth,
      messageId: cloud.messageId,
      decision: "accept",
    };
    await host.tool("review_trial_report", decision);
    f.advance(300000);
    await host.listener.reconcile();
    const later = host.received.at(-1);
    assert.notEqual(later.id, original);
    for (const notice of [later, later, first]) {
      assert.deepEqual(
        (await read(notice.event)).reports.map((r) => r.id),
        [local.messageId],
      );
      await assert.rejects(host.tool("review_trial_report", decision));
    }
    await host.tool("review_trial_report", {
      ...decision,
      messageId: local.messageId,
    });
    pilot.dot.finish(reviewer, { ...auth, finding: f.finding });
    verifyResult(f, delivery, local.messageId, cloud.messageId);
    assert.equal(
      db.one("SELECT count(*) n FROM events WHERE kind='accept'").n,
      3,
    );
    assert.equal(db.one("SELECT count(*) n FROM attempts").n, 3);
  });
}

test("watch expiry, disconnect, unsubscribe and revocation suspend real MCP calls and deliveries", async (t) => {
  const now = Date.now();
  t.mock.timers.enable({ apis: ["Date"], now });
  const f = await fixture(t, delivery);
  const { pilot, db, reviewer } = f;
  const host = await reviewHost(t, pilot, reviewer, f.pair);
  const sub = await host.subscribe({ ttlMs: 60000 });
  const grant = await start(f);
  const cloud = await f.call("complete_task", {
    ...grant,
    ...report(delivery, "cloud"),
  });
  const input = { ...f.credentials, ...pilot.reviewNotice() };
  const read = () => host.tool("read_trial_reports", input);
  const suspended = async (step) => {
    await assert.rejects(read());
    await assert.rejects(
      host.tool("review_trial_report", {
        ...input,
        messageId: cloud.messageId,
        decision: "accept",
      }),
    );
    const state = await host.listener.reconcile();
    assert.equal(state.step, step);
    assert.equal(state.delay, undefined);
    assert.equal(state.inbox[0].tries, 0);
  };
  assert.equal((await read()).reports.length, 1);
  t.mock.timers.tick(60000);
  f.advance(60000);
  await suspended("subscribe");
  for (const stop of [
    () => host.listener.disconnect(),
    () => host.unsubscribe(),
  ]) {
    assert.equal((await host.refresh()).id, sub.id);
    assert.equal((await read()).reports.length, 1);
    await stop();
    await suspended("subscribe");
  }
  await host.refresh();
  db.revokeRequest(f.operator, pilot.requestId);
  await suspended("request revoked");
  await assert.rejects(host.refresh());
  assert.throws(() => db.pairReviewer(pilot.requestId, reviewer));
  assert.equal(host.received.length, 1);
});

test("a replacement pairing holds an active cloud attempt instead of launching a replacement", async (t) => {
  const f = await fixture(t, delivery);
  const host = await reviewHost(t, f.pilot, f.reviewer, f.pair);
  const grant = await start(f);
  reopen(t, f, host);
  await host.subscribe();
  const state = await host.listener.reconcile();
  assert.equal(state.step, "inspect cloud assignment");
  assert.equal(state.children[1].attempt, grant.attemptId);
  await assert.rejects(
    f.call("complete_task", { ...grant, ...report(delivery, "cloud") }),
  );
  assert.equal(f.db.one("SELECT count(*) n FROM attempts").n, 3);
  assert.equal(f.db.one("SELECT count(*) n FROM acp_runs").n, 1);
});

test("reopening a committed requeue preserves the reason and requires explicit correction approval", async (t) => {
  const f = await fixture(t, delivery);
  const { pilot, reviewer } = f;
  const host = await reviewHost(t, pilot, reviewer, f.pair);
  const grant = await start(f);
  const { messageId } = await f.call("complete_task", {
    ...grant,
    summary: "Incomplete",
    evidence: "[]",
  });
  const local = f.localReport();
  local.confirm(true);
  local.close();
  const input = { ...f.credentials, ...pilot.reviewNotice() };
  pilot.dot.decide(reviewer, {
    ...input,
    messageId: local.messageId,
    decision: "accept",
  });
  const reason = "Supply the missing citation.";
  pilot.dot.decide(reviewer, {
    ...input,
    messageId,
    decision: "requeue",
    reason,
  });
  const fresh = reopen(t, f, host);
  await host.subscribe();
  const state = await host.listener.reconcile();
  assert.equal(state.step, "approve correction");
  const [kept, queued] = state.children;
  assert.equal(queued.attempt, grant.attemptId);
  assert.equal(queued.receipt, messageId);
  assert.equal(queued.decision, "requeue");
  assert.equal(kept.decision, "accept");
  const { team, db } = fresh.pilot;
  assert.equal(db.one("SELECT count(*) n FROM attempts").n, 3);
  team.bind({
    local: kept.id,
    cloud: queued.id,
    thread: f.thread,
    session: f.session,
    model: models[1],
    effort: "medium",
  });
  const { challenge, proof } = team.auth.register(f.session);
  const approval = {
    queue: fresh.queue,
    proof: fresh.proof,
    reference: team.launch,
    thread: f.thread,
    revision,
    challenge,
  };
  assert.throws(() =>
    team.approve(reviewer, { ...approval, thread: randomUUID() }),
  );
  const next = team.approve(reviewer, approval);
  assert.equal(next.reason, reason);
  const worker = team.auth.identity(f.session, proof);
  db.claim(worker, next.attemptId);
  const fixed = report(delivery, "cloud");
  const result = db.finish(
    worker,
    next.attemptId,
    "completed",
    fixed.summary,
    fixed.evidence,
  );
  await host.listener.reconcile();
  const auth = {
    queue: fresh.queue,
    proof: fresh.proof,
    reference: host.received.at(-1).event.data.reference,
  };
  await host.tool("review_trial_report", {
    ...auth,
    messageId: result.messageId,
    decision: "accept",
  });
  fresh.pilot.dot.finish(reviewer, { ...auth, finding: f.finding });
  verifyResult(f, delivery, local.messageId, result.messageId);
});

test("a fresh reviewer pairing can finish a fully decided team without a pending reminder", async (t) => {
  const { f, cloud, local } = await acceptedPair(t);
  local.confirm(true);
  local.close();
  const host = await reviewHost(t, f.pilot, f.reviewer, f.pair);
  const { pilot, proof, queue } = reopen(t, f, host);
  await host.subscribe();
  const state = await host.listener.reconcile();
  assert.equal(state.step, "submit");
  assert.deepEqual(state.inbox, []);
  assert.equal(host.received.length, 1);
  const auth = { proof, queue, reference: state.reference };
  const read = () => host.tool("read_trial_reports", auth);
  await assert.rejects(host.tool("read_trial_reports", auth, f.session));
  await assert.rejects(
    host.tool("read_trial_reports", { ...auth, proof: f.credentials.proof }),
  );
  const { reports, accepted } = await read();
  assert.deepEqual(reports, []);
  assert.deepEqual(accepted, [
    { id: local.messageId, worker: "local", ...report(delivery, "local") },
    { id: cloud.messageId, worker: "cloud", ...report(delivery, "cloud") },
  ]);
  const finding = accepted.map((r) => r.summary).join(" ");
  pilot.dot.finish(f.reviewer, { ...auth, finding });
  await assert.rejects(read());
  verifyResult(f, delivery, local.messageId, cloud.messageId);
});
