import { fixtureApproval } from "../scripts/acp-fixture.mjs";
import assert from "node:assert/strict";
import { test } from "node:test";
import { randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import {
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
  symlinkSync,
  linkSync,
  unlinkSync,
} from "node:fs";
import { Store } from "../dist/store.js";
import { AcpRuns, initAcp, models } from "../dist/acp-runs.js";
import { openAcp } from "../dist/acp-worker.js";
import { runOne } from "../dist/acp-driver.js";

function setup(t, { withRoot = false, flash = false } = {}) {
  const file = initAcp();
  let now = Date.now();
  const root = join(dirname(file), "repo");
  const db = new Store(file, () => now, withRoot ? root : "");
  t.after(() => {
    db.db.close();
    rmSync(dirname(file), { recursive: true, force: true });
  });
  const runs = new AcpRuns(db);
  const owner = randomUUID();
  db.register(owner, undefined, "Test");
  runs.setEnabled(owner, true);
  const { taskId } = db.create(owner, "Find even values", "Count once");
  const second = db.create(owner, "Another", "Check").taskId;
  if (!withRoot)
    runs.approve(
      owner,
      fixtureApproval([taskId, second], {
        followUps: true,
        ...(flash ? { model: models[1], efforts: ["medium", "high"] } : {}),
      }),
    );
  const launch = { taskId, requestId: randomUUID(), model: models[0] };
  return {
    file,
    db,
    runs,
    owner,
    launch,
    second,
    advance: () => {
      now += 60000;
    },
  };
}
function start(t) {
  const f = setup(t);
  const { runs, owner, launch, db } = f;
  const run = runs.launch(owner, launch);
  const job = runs.take(owner);
  db.claim(runs.identity(job, true), run.attemptId);
  runs.ready(job, "ses_test", job.model, "none");
  const turn = runs.next(job);
  return { ...f, run, job, turn };
}

test("reviewer opt-in never widens delegation or effort scope", (t) => {
  const { db, runs, owner, launch } = setup(t);
  const team = randomUUID();
  const { attemptId } = db.delegate(
    owner,
    "Objective",
    "test",
    "verify",
    team,
    "Team",
    { min: "medium", max: "high" },
  );
  db.claim(team, attemptId);
  const { taskId } = db.create(team, "test", "test");
  assert.throws(() => runs.launch(team, { ...launch, taskId }), /disabled/);
  runs.setEnabled(team, true);
  runs.approve(
    team,
    fixtureApproval([taskId], { model: models[1], efforts: ["medium"] }),
  );
  assert.throws(() => runs.launch(team, launch), /scope/);
  assert.throws(() => runs.launch(team, { ...launch, taskId }), /range/);
  assert.throws(
    () => runs.launch(team, { ...launch, taskId, effort: "medium" }),
    /Unsupported/,
  );
  assert.equal(db.board(owner).workers.length, 0);
  const good = { ...launch, taskId, model: models[1], effort: "medium" };
  const run = runs.launch(team, good);
  assert.equal(run.effort, "medium");
  assert.equal(db.inspectAttempt(team, run.attemptId).delivery, undefined);
  assert.equal(db.inspectAttempt(team, run.attemptId).runId, run.runId);
  assert.throws(() => runs.status(owner, run.runId), /assigned reviewer/);
  assert.throws(() => runs.stop(owner, run.runId), /assigned reviewer/);
  assert.throws(
    () => runs.message(owner, run.runId, randomUUID(), "hi"),
    /assigned reviewer/,
  );
  assert.throws(() => db.register(run.workerId, undefined, "Fake"), /reserved/);
  assert.throws(() => db.claim(run.workerId, run.attemptId), /scoped/);
  assert.throws(() => runs.launch(run.workerId, launch));
  assert.equal(runs.take(owner), undefined);
  assert.equal(runs.stop(team, run.runId).state, "stopped");
  assert.equal(runs.take(team), undefined);
  db.cancel(team, taskId);
  assert.equal(runs.launch(team, good).state, "stopped");
});

test("a reviewed Flash retry inherits effort, with separate guidance and receipts", (t) => {
  const { runs, owner, launch, db } = setup(t, { flash: true });
  function attempt(input, level) {
    const run = runs.launch(owner, input);
    const job = runs.take(owner);
    assert.equal(job.effort, level);
    db.claim(runs.identity(job, true), run.attemptId);
    runs.ready(job, `ses_${level}`, job.model, level);
    const turn = runs.next(job);
    assert.match(turn.text, /Find even values\nCount once/);
    assert(
      turn.text.includes(
        `bound to attempt ${run.attemptId}. Omit the optional attemptId`,
      ),
    );
    assert(turn.text.includes(input.instructions));
    assert(!turn.text.includes("private review"));
    assert.equal(
      db.one("SELECT body FROM acp_turns WHERE request=?", turn.request).body,
      null,
    );
    db.finish(
      runs.identity(job),
      run.attemptId,
      "completed",
      level,
      "Evidence",
    );
    runs.end(job, turn.request, "end_turn", 1);
    runs.close(job, "end_turn");
    return runs.status(owner, run.runId);
  }
  const first = attempt(
    {
      ...launch,
      model: models[1],
      effort: "medium",
      instructions: "Checkpoint only",
    },
    "medium",
  );
  db.acknowledge(
    owner,
    first.receipt.messageId,
    "requeue",
    "private review of missing count",
    "high",
  );
  const retry = {
    ...launch,
    requestId: randomUUID(),
    model: models[1],
    instructions: "Include the missing count",
  };
  assert.throws(
    () => runs.launch(owner, { ...retry, effort: "medium" }),
    /previous review/,
  );
  const second = attempt(retry, "high");
  assert.equal(second.observedEffort, "high");
  assert.notEqual(first.sessionId, second.sessionId);
  assert.notEqual(first.receipt.messageId, second.receipt.messageId);
  assert.equal(runs.status(owner, first.runId).receipt.decision, "requeue");
  assert.throws(
    () => runs.launch(owner, { ...retry, instructions: "Changed" }),
    /Conflicting/,
  );
  assert.equal(runs.launch(owner, retry).turns.length, 1);
});

test("reviewer and runner reconnects cannot duplicate a prompt or a follow-up", (t) => {
  const { db, file, owner, run, job, runs, turn, launch } = start(t);
  const next = openAcp(file);
  t.after(() => next.db.db.close());
  assert.equal(next.launch(owner, launch).sessionId, "ses_test");
  assert.equal(next.take(owner), undefined);
  assert.throws(
    () => next.launch(owner, { ...launch, model: models[1] }),
    /Conflicting/,
  );
  assert.throws(
    () => next.launch(owner, { ...launch, requestId: randomUUID() }),
    /queued/,
  );
  assert.throws(
    () => next.message(owner, run.runId, randomUUID(), "busy"),
    /idle/,
  );
  assert.throws(() => runs.next(job));
  assert.throws(
    () =>
      db.finish(
        runs.identity({ ...job, lease: randomUUID() }),
        run.attemptId,
        "completed",
        "A",
        "B",
      ),
    /lease/,
  );
  assert.throws(
    () => db.progress(runs.identity(job), run.attemptId + 1, "other"),
    /denied/,
  );
  db.progress(runs.identity(job), run.attemptId, "Missing input", true);
  assert.equal(runs.end(job, turn.request, "end_turn", 44), true);
  const send = [owner, run.runId, randomUUID(), "answer"];
  next.message(...send);
  assert.throws(
    () => runs.message(...send.slice(0, 3), "wrong"),
    /Conflicting/,
  );
  const second = runs.next(job);
  assert.equal(second.text, "answer");
  assert.equal(runs.message(...send).turns.length, 2);
  assert.equal(
    db.one("SELECT count(*) n FROM acp_turns WHERE body IS NOT NULL").n,
    0,
  );
  db.finish(runs.identity(job), run.attemptId, "completed", "OK", "Evidence");
  assert.equal(runs.end(job, second.request, "end_turn", 51), false);
  runs.close(job, "end_turn");
  const status = next.launch(owner, launch);
  assert.equal(status.receipt.kind, "completed");
  assert.equal(status.state, "finished");
  assert.equal(status.turns.length, 2);
  assert(!JSON.stringify(status).includes(job.lease));
  assert.throws(
    () => next.message(owner, run.runId, randomUUID(), "again"),
    /idle/,
  );
  assert.throws(
    () =>
      db.finish(
        runs.identity(job),
        run.attemptId,
        "completed",
        "OK",
        "Evidence",
      ),
    /lease/,
  );
});

for (const first of ["stop", "report"])
  test(`cancellation race, ${first} commits first`, (t) => {
    const { runs, run, db, owner, job, launch } = start(t);
    const submit = () =>
      db.finish(
        runs.identity(job),
        run.attemptId,
        "completed",
        "result",
        "checked",
      );
    if (first === "report") {
      const { messageId } = submit();
      assert.throws(
        () => db.acknowledge(owner, messageId, "requeue", "Try again"),
        /verify its exit/,
      );
    }
    assert.throws(
      () => db.cancel(owner, launch.taskId),
      first === "report" ? /not cancellable/ : /verify its exit/,
    );
    runs.stop(owner, run.runId);
    assert.equal(runs.canSend(job), false);
    assert.equal(runs.stop(owner, run.runId).state, "stopping");
    assert.throws(submit, /denied/);
    assert(!runs.renew(job));
    runs.close(job, "cancelled");
    const result = runs.status(owner, run.runId);
    assert.equal(result.state, "stopped");
    if (first === "report") {
      assert.equal(result.taskState, "review");
      const accept = () =>
        db.acknowledge(owner, result.receipt.messageId, "accept", "verified");
      assert.deepEqual(accept(), accept());
      assert.equal(db.one("select count(*) n from messages").n, 1);
    } else {
      assert.equal(result.receipt, null);
      assert.equal(result.taskState, "running");
      db.cancel(owner, launch.taskId);
    }
  });

test("runner process exits after simulated delivery, expired turns require inspected recovery", (t) => {
  const { file, db, owner, runs, launch, advance } = setup(t);
  const run = runs.launch(owner, launch);
  const job = JSON.parse(
    execFileSync(
      process.execPath,
      [
        "--input-type=module",
        "-e",
        `
 import {openAcp} from "./dist/acp-worker.js"
 import {runOne} from "./dist/acp-driver.js"
 import {writeSync} from "node:fs"
 const r=openAcp()
 await runOne(r,process.env.REVIEWER,async j=>({
   start:async()=>({session:"ses_interrupted",model:j.model,effort:"none"}),
   alive:()=>true,
   prompt:async text=>{
     if(!text.includes("Count once"))throw Error()
     writeSync(1,JSON.stringify(j))
     process.exit(0)
   }
 }),new AbortController().signal)
 `,
      ],
      { env: { COORDINATOR_DB: file, REVIEWER: owner }, encoding: "utf8" },
    ),
  );
  const recover = () =>
    db.recoverAttempt(owner, {
      attemptId: run.attemptId,
      observedEventId: db.inspectAttempt(owner, run.attemptId).observedEventId,
      workerStopped: true,
      inspection: "Runner exited",
      partialWork: "No files",
      sideEffects: "none",
    });
  assert.throws(recover, /verify its exit/);
  advance();
  assert.equal(runs.launch(owner, launch).state, "interrupted");
  const interrupted = runs.status(owner, run.runId);
  assert.equal(runs.canSend(job), false);
  runs.activity(job, "completed");
  runs.close(job, "stale");
  assert.deepEqual(runs.status(owner, run.runId), interrupted);
  assert.equal(runs.take(owner), undefined);
  assert(!runs.renew(job));
  assert.throws(
    () => db.progress(runs.identity(job), run.attemptId, "late"),
    /lease/,
  );
  assert.equal(recover().disposition, "requeued");
  const replacement = runs.launch(owner, {
    ...launch,
    requestId: randomUUID(),
  });
  assert.notEqual(replacement.workerId, run.workerId);
  assert.equal(runs.launch(owner, launch).taskState, null);
  assert.equal(runs.take(owner).runId, replacement.runId);
});

test("a pending tool can time out after completed exchanges without a report or an automatic retry", async (t) => {
  const { runs, db, owner, launch } = setup(t, { flash: true });
  const request = { ...launch, model: models[1], effort: "medium" };
  const first = runs.launch(owner, request);
  const pending = Promise.withResolvers();
  const cancelled = Promise.withResolvers();
  let exited = false;
  // Advance only the driver's prompt deadline. The fixture clock keeps the
  // lease and approval valid so neither can account for the cancellation.
  t.mock.timers.enable({ apis: ["Date", "setInterval"], now: Date.now() });
  const running = runOne(
    runs,
    owner,
    async (job, activity, canSend, reserve) => ({
      start: async () => ({
        session: randomUUID(),
        model: job.model,
        effort: job.effort,
      }),
      alive: () => !exited,
      prompt: async () => {
        for (const status of ["completed", "pending"]) {
          const complete = reserve(canSend(), {
            effort: job.effort,
            inputBytes: 100,
            outputTokens: 4096,
          });
          complete();
          activity(status);
        }
        pending.resolve();
        return cancelled.promise;
      },
      cancel: () => cancelled.resolve({ reason: "cancelled", tokens: null }),
      close: async () => {
        exited = true;
      },
    }),
    new AbortController().signal,
  );
  await Promise.race([pending.promise, running]);
  const busy = runs.status(owner, first.runId);
  assert.equal(busy.lastActivity, "pending");
  assert.equal(busy.provider.unconfirmed, 0);
  assert.equal(busy.provider.remaining.requests, 10);
  t.mock.timers.tick(180000);
  assert(await running);
  assert(exited);
  const stopped = runs.launch(owner, request);
  assert.equal(stopped.closeReason, "timeout");
  assert.equal(stopped.state, "stopped");
  assert.equal(stopped.receipt, null);
  assert.equal(runs.take(owner), undefined);
  const seen = db.inspectAttempt(owner, first.attemptId);
  const result = db.recoverAttempt(owner, {
    attemptId: first.attemptId,
    observedEventId: seen.observedEventId,
    workerStopped: true,
    inspection: "Agent exited after timeout",
    partialWork: "No receipt or files",
    sideEffects: "reconciled",
  });
  assert.equal(result.disposition, "requeued");
  assert.equal(runs.take(owner), undefined);
  const next = runs.launch(owner, { ...request, requestId: randomUUID() });
  assert.equal(next.effort, "medium");
  assert.equal(next.provider.id, first.provider.id);
  assert.deepEqual(next.provider.remaining, busy.provider.remaining);
  assert.notEqual(next.attemptId, first.attemptId);
  assert.equal(runs.status(owner, first.runId).outcome, "abandoned");
});

test("runner rejects a settings mismatch and preserves a report across a lost prompt response", async (t) => {
  const { runs, owner, launch, db } = setup(t);
  const run = runs.launch(owner, launch);
  let sent = 0;
  const factory = async (job) => ({
    start: async () => ({
      session: randomUUID(),
      model: job.model,
      effort: "none",
    }),
    alive: () => true,
    prompt: async () => {
      sent++;
      db.finish(
        runs.identity(job),
        job.attemptId,
        "completed",
        "answer",
        "checked",
      );
      throw Error("lost response");
    },
    close: async () => {},
    cancel: () => {},
  });
  const signal = new AbortController().signal;
  await runOne(runs, owner, factory, signal);
  assert.equal(runs.status(owner, run.runId).receipt.kind, "completed");
  assert.equal(runs.status(owner, run.runId).turns[0].reason, "disconnected");
  assert.equal(await runOne(runs, owner, factory, signal), false);
  runs.revoke(owner, run.provider.id);
  const { taskId } = db.create(owner, "Another", "check");
  runs.approve(
    owner,
    fixtureApproval([taskId], { model: models[1], efforts: ["high"] }),
  );
  const mismatch = runs.launch(owner, {
    taskId,
    requestId: randomUUID(),
    model: models[1],
    effort: "high",
  });
  await runOne(runs, owner, factory, signal);
  assert.equal(runs.status(owner, mismatch.runId).state, "failed");
  assert.equal(sent, 1);
});

function worktreeTrial(t) {
  const f = setup(t, { withRoot: true });
  const { db, runs, owner, launch } = f;
  const root = db.workspaces.root;
  mkdirSync(root);
  const git = (...args) =>
    execFileSync(
      "git",
      ["-C", root, "-c", "core.hooksPath=/dev/null", ...args],
      { encoding: "utf8" },
    ).trim();
  git("init", "-q");
  for (const path of ["a", "b"]) writeFileSync(join(root, path), "base");
  git("add", ".");
  git(
    "-c",
    "user.name=Test",
    "-c",
    "user.email=pilot@example.invalid",
    "-c",
    "commit.gpgsign=false",
    "commit",
    "-qm",
    "base",
  );
  const base = git("rev-parse", "HEAD");
  runs.approve(
    owner,
    fixtureApproval([launch.taskId, f.second], {
      data: { base, paths: ["a", "b"] },
    }),
  );
  const jobs = [];
  function create(path) {
    const taskId = jobs.length ? f.second : launch.taskId;
    const input = {
      ...launch,
      taskId,
      requestId: randomUUID(),
      workspace: { base, paths: [path] },
    };
    const run = runs.launch(owner, input);
    const job = runs.take(owner);
    runs.prepare(job);
    const dir = db.workspaces.inspect(owner, run.attemptId).directory;
    jobs.push(dir);
    db.claim(runs.identity(job, true), run.attemptId);
    runs.ready(job, randomUUID(), job.model, "none");
    runs.next(job);
    const identity = runs.identity(job);
    return {
      input,
      dir,
      job,
      run,
      identity,
      read: (p) => db.workspaces.readAcp(identity, run.attemptId, p),
      submit: (files) =>
        db.workspaces.submitAcp(identity, run.attemptId, files),
    };
  }
  t.after(() => {
    for (const dir of jobs) rmSync(dir, { recursive: true, force: true });
  });
  return { ...f, root, base, create };
}
test("ACP pins the source, base and file set before claim and rejects a text-only attachment", (t) => {
  const { owner, db, base, launch, runs, second } = worktreeTrial(t);
  assert.throws(
    () =>
      runs.launch(owner, { ...launch, workspace: { base, paths: ["../a"] } }),
    /Unsafe/,
  );
  for (const workspace of [
    { base: "0".repeat(40), paths: ["a"] },
    { base, paths: ["c"] },
  ])
    assert.throws(
      () => runs.launch(owner, { ...launch, workspace }),
      workspace.base === base ? /Workspace outside MiniMax/ : /base mismatch/,
    );
  assert.equal(db.board(owner).attempts.length, 0);
  const workspace = { base, paths: ["a"] };
  const a = runs.launch(owner, { ...launch, workspace });
  assert.throws(
    () => runs.launch(owner, { ...launch, workspace: { base, paths: ["b"] } }),
    /Conflicting/,
  );
  const j = runs.take(owner);
  assert.throws(() => db.claim(runs.identity(j, true), a.attemptId), /denied/);
  assert.throws(
    () =>
      db.workspaces.prepare(owner, {
        kind: "local_worktree",
        paths: ["b"],
        attemptId: a.attemptId,
      }),
    /outside ACP/,
  );
  const other = openAcp(db.db.location());
  try {
    assert.throws(() => other.prepare(j), /mismatch/);
  } finally {
    other.db.db.close();
  }
  const taskId = second;
  const text = runs.launch(owner, {
    ...launch,
    requestId: randomUUID(),
    taskId,
  });
  assert.throws(
    () =>
      db.workspaces.prepare(owner, {
        kind: "local_worktree",
        paths: ["a"],
        attemptId: text.attemptId,
      }),
    /outside ACP/,
  );
});
test("two ACP attempts can only read, submit and report their own work", (t) => {
  const { create, db, owner, root, advance } = worktreeTrial(t);
  const a = create("a"),
    b = create("b");
  assert.notEqual(a.dir, b.dir);
  assert.equal(a.read("a").content, "base");
  assert.throws(() => a.read("b"), /Outside/);
  assert.throws(() => a.submit([{ path: "b", content: "wrong" }]), /outside/);
  assert.throws(() => b.submit([{ path: "../a", content: "bad" }]), /Unsafe/);
  assert.throws(
    () =>
      db.workspaces.submitAcp(a.identity, b.run.attemptId, [
        { path: "b", content: "invalid" },
      ]),
    /denied/,
  );
  assert.throws(
    () => db.finish(a.identity, b.run.attemptId, "completed", "wrong", "wrong"),
    /denied/,
  );
  assert.throws(
    () =>
      db.finish(a.identity, a.run.attemptId, "completed", "early", "missing"),
    /Seal/,
  );
  const patch = [{ path: "a", content: "verified" }];
  db.db.exec(
    "CREATE TRIGGER fail_patch BEFORE INSERT ON submissions BEGIN SELECT RAISE(ABORT,'Simulated failure'); END",
  );
  assert.throws(() => a.submit(patch), /Simulated/);
  assert.equal(a.read("a").content, "base");
  db.db.exec("DROP TRIGGER fail_patch");
  const receipt = a.submit(patch);
  assert.deepEqual(a.submit(patch), receipt);
  assert.throws(() => a.submit([{ path: "a", content: "replacement" }]));
  assert.equal(readFileSync(join(b.dir, "a"), "utf8"), "base");
  assert.equal(readFileSync(join(root, "a"), "utf8"), "base");
  assert.deepEqual(
    db.workspaces.inspect(owner, a.run.attemptId, true).changes,
    patch,
  );
  db.finish(a.identity, a.run.attemptId, "completed", "ok", "result");
  assert.throws(
    () => db.workspaces.cleanup(owner, { attemptId: a.run.attemptId }, true),
    /exit/,
  );
  advance();
  assert.throws(() => b.submit([{ path: "b", content: "late" }]), /lease/);
  assert.equal(readFileSync(join(b.dir, "b"), "utf8"), "base");
  assert.equal(db.workspaces.inspect(owner, b.run.attemptId).submission, null);
});
test("a bundled ACP report and seal commit together or restore the file", (t) => {
  const { create, db, owner, runs } = worktreeTrial(t);
  const a = create("a");
  const id = a.run.attemptId;
  const patch = [{ path: "a", content: "result" }];
  const submit = () =>
    db.workspaces.submitAcp(a.identity, id, patch, {
      summary: "done",
      evidence: "a",
    });
  db.db.exec(
    "CREATE TRIGGER reject_report BEFORE INSERT ON messages BEGIN SELECT RAISE(ABORT,'No receipt'); END",
  );
  assert.throws(submit, /No receipt/);
  assert.equal(a.read("a").content, "base");
  assert.equal(db.workspaces.inspect(owner, id).submission, null);
  assert.equal(runs.status(owner, a.job.runId).receipt, null);
  db.db.exec("DROP TRIGGER reject_report");
  const result = submit();
  assert.equal(result.final, true);
  assert.equal(
    result.messageId,
    runs.status(owner, a.job.runId).receipt.messageId,
  );
  assert.deepEqual(db.workspaces.inspect(owner, id, true).changes, patch);
  assert.throws(submit, /Inactive/);
  assert.equal(
    db.finish(a.identity, id, "completed", "done", "a").messageId,
    result.messageId,
  );
  assert.equal(db.inbox(owner).length, 1);
});

test("ACP rejects linked files, changed checkouts and writes after stop", (t) => {
  const { root, create, runs, owner } = worktreeTrial(t);
  const a = create("a"),
    file = join(a.dir, "a");
  const patch = [{ path: "a", content: "no" }];
  for (const link of [symlinkSync, linkSync]) {
    unlinkSync(file);
    link(join(root, "b"), file);
    assert.throws(() => a.read("a"));
    assert.throws(() => a.submit(patch));
  }
  unlinkSync(file);
  writeFileSync(file, "base");
  writeFileSync(join(a.dir, "b"), "drift");
  assert.throws(() => a.submit(patch), /outside/);
  runs.stop(owner, a.run.runId);
  assert.throws(() => a.read("a"), /denied/);
  assert.throws(() => a.submit(patch), /denied/);
  assert.equal(readFileSync(join(root, "b"), "utf8"), "base");
});

test("revocation fences current leases and queued jobs across connections without granting a retry", (t) => {
  const { runs, owner, job, run, db, file, launch, second } = start(t);
  const operator = openAcp(file);
  t.after(() => operator.db.db.close());
  const taskId = second;
  const queued = runs.launch(owner, {
    ...launch,
    taskId,
    requestId: randomUUID(),
  });
  assert.throws(
    () => operator.setEnabled(run.workerId, true),
    /Coordinator role/,
  );
  assert(runs.canSend(job));
  operator.setEnabled(owner, false);
  operator.setEnabled(owner, false);
  assert.equal(runs.status(owner, run.runId).state, "stopping");
  assert.equal(runs.status(owner, queued.runId).state, "stopped");
  assert.equal(runs.status(owner, queued.runId).turns[0].started, null);
  assert.equal(runs.canSend(job), false);
  assert.equal(runs.renew(job), false);
  assert.throws(() => runs.take(owner), /disabled/);
  assert.throws(
    () => runs.message(owner, run.runId, randomUUID(), "no"),
    /disabled/,
  );
  assert.throws(
    () =>
      db.finish(runs.identity(job), job.attemptId, "completed", "late", "late"),
    /denied/,
  );
  assert.throws(
    () => db.register(run.workerId, undefined, "Desktop"),
    /reserved/,
  );
  assert.throws(
    () =>
      db.run(
        "INSERT INTO acp_turns(request,run,fingerprint) VALUES(?,?,?)",
        randomUUID(),
        queued.runId,
        "no",
      ),
    /Unauthorized OpenCode/,
  );
  operator.setEnabled(owner, true);
  assert.equal(runs.take(owner), undefined);
  assert.equal(runs.canSend(job), false);
  runs.close(job, "cancelled");
  assert.equal(runs.status(owner, run.runId).state, "stopped");
  assert.equal(db.inbox(owner).length, 0);
});

test("disabled boards keep Codex delivery and refuse OpenCode before assignment or startup", async (t) => {
  const { file, owner, launch } = setup(t);
  const path = join(dirname(file), "board.sqlite");
  const db = new Store(path);
  t.after(() => db.db.close());
  const runs = new AcpRuns(db);
  db.register(owner, undefined, "Owner");
  const { taskId } = db.create(owner, "Task", "Verify");
  const before = db.board(owner);
  assert.throws(() => runs.launch(owner, { ...launch, taskId }), /disabled/);
  let calls = 0;
  await assert.rejects(
    runOne(
      runs,
      owner,
      async () => {
        calls++;
        throw Error("unexpected");
      },
      new AbortController().signal,
    ),
    /disabled/,
  );
  assert.equal(calls, 0);
  assert.equal(db.all("SELECT * FROM acp_runs").length, 0);
  assert.deepEqual(db.board(owner).attempts, before.attempts);
  const worker = randomUUID();
  const { attemptId } = db.assign(owner, taskId, worker, "Codex");
  assert.throws(
    () =>
      db.run(
        "INSERT INTO acp_runs(id,reviewer,worker,attempt,model,state,updated) VALUES(?,?,?,?,?,'queued',0)",
        randomUUID(),
        owner,
        worker,
        attemptId,
        models[0],
      ),
    /Unauthorized ACP launch grant/,
  );
  db.claim(worker, attemptId);
  const { messageId } = db.finish(
    worker,
    attemptId,
    "completed",
    "done",
    "verified",
  );
  db.acknowledge(owner, messageId, "accept", "checked");
  assert.equal(db.board(owner).tasks[0].state, "done");
});

test("queued ACP scope reserves exact files before pickup and blocks duplicate launches", (t) => {
  const { db, owner, launch, runs, second, base } = worktreeTrial(t);
  const input = { ...launch, workspace: { base, paths: ["a"] } };
  const first = runs.launch(owner, input);
  const plan = {
    ...input.workspace,
    kind: "local_worktree",
    sharedPaths: ["a"],
  };
  assert.equal(db.workspaces.preflight(owner, plan).issues[0].code, "overlap");
  assert.throws(
    () =>
      runs.launch(owner, { ...input, requestId: randomUUID(), taskId: second }),
    /overlap/,
  );
  assert.equal(db.board(owner).attempts.length, 1);
  assert.equal(runs.launch(owner, input).attemptId, first.attemptId);
  assert(
    db.workspaces.preflight(owner, { kind: "local_worktree", paths: ["b"] })
      .ready,
  );
});
