import assert from "node:assert/strict";
import { fork } from "node:child_process";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { connect } from "../scripts/acp-fixture.mjs";
import { fixture, poll, workerClient } from "../scripts/research-fixture.mjs";
import { wake } from "../scripts/research-wakeup.mjs";

async function setup(t) {
  const f = fixture(t);
  const { worker, reviewer, path, clients, dir } = f;
  const db = f.open();
  const lead = await connect(clients, path, reviewer);
  await lead("register_session");
  const { taskId } = await lead("create_task", {
    title: "Duplicate wake-up",
    criteria: "Record one synthetic action.",
  });
  const assign = async (worker) => {
    const { attemptId } = await lead("assign_task", {
      taskId,
      workerId: worker,
      label: "Research",
    });
    const route = { worker, reviewer };
    const prompts = [];
    await poll(
      db,
      route,
      { ...route, mode: "read-only-research", path, taskId, attemptId },
      async (to, text) => prompts.push({ to, text }),
    );
    assert.equal(prompts.length, 1);
    assert.equal(prompts[0].to, worker);
    return { ...route, attemptId, prompt: prompts[0].text };
  };
  const original = await assign(worker);
  const file = join(dir, "actions");
  const count = () =>
    existsSync(file) ? readFileSync(file, "utf8").trim().split("\n").length : 0;
  const execute = () => {
    // This append has no deduplication. Every execution leaves a separate line.
    appendFileSync(file, "action\n");
    return "One recorded action";
  };
  const openTurn = async (assignment = original) => {
    const { call, client } = await workerClient({
      ...f,
      worker: assignment.worker,
    });
    return { ...assignment, execute, call, client };
  };
  const events = (kind) =>
    db.one(
      "SELECT count(*) n FROM events WHERE task_id=? AND kind=?",
      taskId,
      kind,
    ).n;
  const inspect = () =>
    lead("inspect_attempt", { attemptId: original.attemptId });
  const accept = async (attemptId) => {
    const { messages } = await lead("get_inbox");
    assert.equal(messages.length, 1);
    const { receipt } = await lead("inspect_attempt", { attemptId });
    assert.equal(receipt.messageId, messages[0].id);
    await lead("review_result", {
      messageId: receipt.messageId,
      decision: "accept",
      note: "Validated action count",
    });
    assert.equal(db.one("SELECT state FROM tasks").state, "done");
    assert.equal(events("accept"), 1);
    assert.equal(db.one("PRAGMA integrity_check").integrity_check, "ok");
    assert.deepEqual(db.all("PRAGMA foreign_key_check"), []);
  };
  return {
    ...f,
    db,
    lead,
    original,
    events,
    inspect,
    count,
    assign,
    openTurn,
    accept,
  };
}

test("two Worker processes that both observe assigned make one successful claim and one action", async (t) => {
  const f = await setup(t);
  const turns = await Promise.all([f.openTurn(), f.openTurn()]);
  const both = Promise.withResolvers();
  let waiting = 0;
  const ready = () => {
    if (++waiting === 2) both.resolve();
    return both.promise;
  };
  const timer = setTimeout(
    () => both.reject(Error("Both turns must reach the claim barrier")),
    5000,
  );
  try {
    const outcomes = await Promise.all(
      turns.map((turn) => wake({ ...turn, ready })),
    );
    assert.deepEqual(outcomes.sort(), ["claim_denied", "reported_now"]);
  } finally {
    clearTimeout(timer);
  }
  assert.equal(waiting, 2);
  assert.equal(f.events("claimed"), 1);
  assert.equal(f.count(), 1);
  assert.equal(f.events("completed"), 1);
  assert.equal(f.db.one("SELECT state FROM desktop_sends").state, "received");
  await f.accept(f.original.attemptId);
});

test("a duplicate after reporting and after acceptance leaves the same receipt and one action", async (t) => {
  const f = await setup(t);
  const first = await f.openTurn();
  assert.equal(await wake(first), "reported_now");
  const before = await f.inspect();
  assert.equal(before.taskState, "review");
  const second = await f.openTurn();
  assert.equal(await wake(second), "reported");
  assert.deepEqual((await f.inspect()).receipt, before.receipt);
  await f.accept(first.attemptId);
  assert.equal(await wake(await f.openTurn()), "reported");
  const after = await f.inspect();
  assert.equal(after.receipt.messageId, before.receipt.messageId);
  assert.equal(after.receipt.decision, "accept");
  assert.equal(f.count(), 1);
  assert.equal(f.events("claimed"), 1);
  assert.equal(f.events("completed"), 1);
});

test("control: a second connection under the same Worker identity can still submit a report after its claim fails", async (t) => {
  const f = await setup(t);
  const original = await f.openTurn(),
    duplicate = await f.openTurn();
  const args = { attemptId: original.attemptId };
  for (const turn of [original, duplicate])
    assert(!(await turn.call("register_session")).isError);
  assert(!(await original.call("claim_task", args)).isError);
  assert((await duplicate.call("claim_task", args)).isError);
  // Deliberately disregard the scripted stop rule on this disposable board.
  const result = await duplicate.call("update_progress", {
    ...args,
    detail: "same identity, different connection",
  });
  assert(!result.isError);
  assert.equal(
    (await f.inspect()).attempt.progress,
    "same identity, different connection",
  );
  const report = await duplicate.call("complete_task", {
    ...args,
    summary: "Synthetic control report",
    evidence: "No action performed",
  });
  assert(!report.isError);
  const state = await f.inspect();
  assert.equal(state.taskState, "review");
  assert.equal(state.receipt.messageId, report.structuredContent.messageId);
  assert.equal(state.receipt.decision, null);
  assert(
    (
      await original.call("complete_task", {
        ...args,
        summary: "Different report",
        evidence: "Different evidence",
      })
    ).isError,
  );
  assert.equal(f.events("completed"), 1);
  assert.equal(f.events("accept"), 0);
  assert.equal(f.events("claimed"), 1);
  assert.equal(f.count(), 0);
});

test("a lost successful claim response cannot start work by replaying the prompt", async (t) => {
  const f = await setup(t);
  const first = await f.openTurn();
  await assert.rejects(
    wake({
      ...first,
      call: async (name, args) => {
        const result = await first.call(name, args);
        if (name === "claim_task" && !result.isError)
          throw Error("lost claim reply");
        return result;
      },
    }),
    /lost claim reply/,
  );
  assert.equal(await wake(await f.openTurn()), "inspect");
  assert.equal((await f.inspect()).taskState, "running");
  assert.equal(f.count(), 0);
  assert.equal(f.events("claimed"), 1);
});
async function crash(f, cut) {
  const { call, client } = await f.openTurn();
  const actor = fork(
    new URL("../scripts/research-interrupt.mjs", import.meta.url),
    [],
    { cwd: f.dir, env: {}, execArgv: [] },
  );
  const exited = once(actor, "exit");
  const methods = [];
  let failure;
  actor.on("message", async ({ name, args }) => {
    try {
      assert(
        ["register_session", "inspect_attempt", "claim_task"].includes(name),
      );
      const result = await call(name, args);
      assert(!result.isError);
      methods.push(name);
      actor.send(result);
    } catch (error) {
      failure = error;
      actor.kill("SIGKILL");
    }
  });
  const timeout = setTimeout(() => {
    failure = Error("Actor timed out");
    actor.kill("SIGKILL");
  }, 10000);
  try {
    actor.send({ ...f.original, cut });
    const exit = await exited;
    if (failure) throw failure;
    assert.deepEqual(exit, [null, "SIGKILL"]);
    assert.deepEqual(methods, [
      "register_session",
      "inspect_attempt",
      "claim_task",
    ]);
  } finally {
    clearTimeout(timeout);
    await client.close();
  }
}

for (const cut of ["after-claim", "after-action"]) {
  test(`a duplicate after a real ${cut} crash waits for reviewer reconciliation`, async (t) => {
    const f = await setup(t);
    await crash(f, cut);
    const before = await f.inspect();
    assert.equal(before.taskState, "running");
    assert.equal(before.receipt, null);
    assert.equal(f.db.one("SELECT state FROM desktop_sends").state, "received");
    assert.equal(f.count(), cut === "after-claim" ? 0 : 1);
    const duplicate = await f.openTurn();
    assert.equal(await wake(duplicate), "inspect");
    assert.equal(f.count(), cut === "after-claim" ? 0 : 1);
    assert.equal((await f.inspect()).observedEventId, before.observedEventId);
    const decision = await f.lead("recover_attempt", {
      attemptId: f.original.attemptId,
      observedEventId: before.observedEventId,
      workerStopped: true,
      inspection: "Child exit verified, MCP connection closed",
      partialWork: "No terminal receipt",
      sideEffects: cut === "after-claim" ? "none" : "uncertain",
    });
    assert.equal(await wake(duplicate), "stale");
    assert(
      (
        await duplicate.call("update_progress", {
          attemptId: f.original.attemptId,
          detail: "late",
        })
      ).isError,
    );
    if (cut === "after-claim") {
      assert.equal(decision.disposition, "requeued");
      const replacement = await f.assign(randomUUID());
      assert.notEqual(replacement.attemptId, f.original.attemptId);
      assert.equal(await wake(duplicate), "stale");
      assert.equal(await wake(await f.openTurn(replacement)), "reported_now");
      await f.accept(replacement.attemptId);
    } else {
      assert.equal(decision.disposition, "escalated");
      assert.equal(f.db.one("SELECT state FROM tasks").state, "blocked");
      await assert.rejects(f.assign(randomUUID()));
      assert.equal(f.db.one("SELECT count(*) n FROM attempts").n, 1);
      assert.equal(f.events("completed"), 0);
      assert.equal(
        (await f.lead("get_inbox")).messages[0].id,
        decision.messageId,
      );
    }
    assert.equal(f.count(), 1);
  });
}
