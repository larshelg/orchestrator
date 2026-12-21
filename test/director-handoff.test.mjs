// Experiment 3. A disposable, trusted requester channel. No product tools or migrations.
import assert from "node:assert/strict";
import { fork } from "node:child_process";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { z } from "zod";
import { visibleTo } from "../dist/desktop-catalog.js";
import { dispatch } from "../dist/dispatcher.js";
import { connect } from "../scripts/acp-fixture.mjs";
import {
  assignResearch,
  channel,
  createRequests,
} from "../scripts/research-channel.mjs";
import {
  fixture,
  promptFor,
  workerClient,
} from "../scripts/research-fixture.mjs";
import {
  deliveryKey,
  inspectDelivery,
  reconcileDelivery,
  simulatedQueue,
} from "../scripts/research-reconcile.mjs";
import { resumeRequest } from "../scripts/research-restart.mjs";
import tools from "../scripts/tools.json" with { type: "json" };

const denied = { state: "unavailable" };
function setup(t) {
  const f = fixture(t);
  const db = f.open();
  createRequests(db);
  db.db.exec(`CREATE TABLE pilot_decisions(
   attempt INTEGER REFERENCES attempts(id), generation INTEGER NOT NULL, reviewer TEXT NOT NULL,
   ticket TEXT NOT NULL UNIQUE, decision TEXT NOT NULL, PRIMARY KEY(attempt,generation))`);
  return { ...f, db };
}

async function delegate(f, lead, id) {
  const assignment = await assignResearch(f, lead, id);
  if (!assignment) return;
  const { attemptId } = assignment;
  const { db, reviewer, worker } = f;
  const prompts = [];
  await resumeRequest(
    db,
    reviewer,
    id,
    async (to, text) => prompts.push({ to, text }),
    attemptId,
  );
  if (!prompts.length) return;
  assert.equal(prompts.length, 1);
  assert.equal(prompts[0].to, worker);
  return prompts[0].text;
}

async function research(f, prompt) {
  const match =
    /^Check your read-only Coordinator research assignment\. Attempt (\d+)\. No file edits\.$/.exec(
      prompt,
    );
  assert.ok(match);
  const { client, call } = await workerClient(f);
  assert(!(await call("register_session")).isError);
  const attemptId = Number(match[1]);
  const result = await call("claim_task", { attemptId });
  assert.match(
    result.structuredContent.criteria,
    /Report the sorted Worker catalog/,
  );
  const evidence = (await client.listTools()).tools
    .map((tool) => tool.name)
    .sort()
    .join(", ");
  const report = await call("complete_task", {
    attemptId,
    summary: "Private Worker summary",
    evidence,
  });
  assert(!report.isError);
}

async function review(lead, worker) {
  const { messages } = await lead("get_inbox");
  assert.equal(messages.length, 1);
  const [mail] = messages;
  assert.equal(mail.sender, worker);
  assert.deepEqual(
    mail.evidence.split(", "),
    tools.filter((tool) => visibleTo("worker", tool)).sort(),
  );
  await lead("review_result", {
    messageId: mail.id,
    decision: "accept",
    note: "Private reviewer note",
  });
}

test("the Director reconnects to one reviewed answer without joining or acknowledging the board", async (t) => {
  const f = setup(t);
  const { db, clients, path, reviewer, worker, open } = f;
  const lead = await connect(clients, path, reviewer);
  await lead("register_session");
  const director = randomUUID(),
    id = randomUUID();
  const question = {
    op: "submit",
    id,
    check: ["claim_task", "review_result", "apply_integration"],
  };
  const status = { op: "status", id };
  const ask = channel(db, reviewer, director);
  await ask(question, true); // disconnect before the first response
  const resume = channel(open(), reviewer, director);
  assert.deepEqual(await resume(question), { state: "submitted" });
  assert.deepEqual(
    await resume({ ...question, check: ["complete_task"] }),
    denied,
  );
  assert.equal(db.all("SELECT * FROM tasks").length, 0);
  const prompt = await delegate(f, lead, id);
  assert.equal(await delegate(f, lead, id), undefined);
  assert.deepEqual(await resume(status), { state: "in_progress" });
  await research(f, prompt);
  const reminders = [];
  await dispatch(db, reviewer, async (to) => reminders.push(to));
  assert.deepEqual(reminders, [reviewer]);
  assert.deepEqual(await resume(status), { state: "awaiting_review" });
  await review(lead, worker);
  const reconnected = channel(open(), reviewer, director);
  const expected = {
    state: "accepted",
    evidence: [
      { tool: "claim_task", visible: true },
      { tool: "review_result", visible: false },
      { tool: "apply_integration", visible: false },
    ],
  };
  assert.deepEqual(await reconnected(status), expected);
  assert.deepEqual(await reconnected(question), expected);
  assert.deepEqual(await channel(db, reviewer, randomUUID())(status), denied);
  assert.deepEqual(
    db.all("SELECT role FROM sessions ORDER BY role").map((row) => row.role),
    ["coordinator", "worker"],
  );
  assert.equal(db.session(director), undefined);
  for (const table of [
    "pilot_requests",
    "tasks",
    "attempts",
    "desktop_sends",
    "messages",
  ])
    assert.equal(db.all(`SELECT 1 FROM ${table}`).length, 1, table);
  assert.equal(db.one("SELECT state FROM deliveries").state, "acknowledged");
  assert.equal(db.all("SELECT * FROM workspaces").length, 0);
  assert.equal(db.one("PRAGMA integrity_check").integrity_check, "ok");
  assert.deepEqual(db.all("PRAGMA foreign_key_check"), []);
});

test("another requester, spoofed scope and a superseded attempt cannot disclose a report", async (t) => {
  const f = setup(t);
  const { db, clients, path, reviewer } = f;
  const lead = await connect(clients, path, reviewer);
  await lead("register_session");
  const id = randomUUID(),
    director = randomUUID();
  const ask = channel(db, reviewer, director),
    other = channel(db, reviewer, randomUUID());
  const question = { op: "submit", id, check: ["complete_task"] };
  const status = { op: "status", id };
  assert.deepEqual(await ask({ ...question, worker: f.worker }), denied);
  assert.deepEqual(
    await ask({ op: "review_result", id, decision: "accept" }),
    denied,
  );
  assert.deepEqual(await ask({ op: "get_board", id }), denied);
  assert.deepEqual(await ask(status), denied);
  assert.deepEqual(await ask(question), { state: "submitted" });
  assert.deepEqual(await other(question), denied);
  assert.deepEqual(await other({ ...status, requester: director }), denied);
  assert.deepEqual(await other(status), denied);
  assert.deepEqual(await channel(db, randomUUID(), director)(status), denied);
  await research(f, await delegate(f, lead, id));
  const [mail] = (await lead("get_inbox")).messages;
  await lead("review_result", {
    messageId: mail.id,
    decision: "requeue",
    note: "Request a fresh check",
  });
  assert.deepEqual(await ask(status), { state: "needs_attention" });
  assert.deepEqual(await ask(question), { state: "needs_attention" });
  assert.equal(await delegate(f, lead, id), undefined);
  assert.equal(db.all("SELECT * FROM attempts").length, 1);
});

async function interruptedAssignment(t, cut = "after-assignment") {
  const f = setup(t);
  const { db, clients, path, reviewer } = f;
  const lead = await connect(clients, path, reviewer);
  await lead("register_session");
  const director = randomUUID(),
    id = randomUUID();
  const question = { op: "submit", id, check: ["claim_task"] };
  await channel(db, reviewer, director)(question);
  const interrupted = async (name, args) => {
    if (cut === "before-assignment" && name === "assign_task")
      throw Error("Simulated interruption");
    const result = await lead(name, args);
    if (
      (cut === "after-assignment" && name === "assign_task") ||
      (cut === "after-creation" && name === "create_task")
    )
      throw Error("Simulated interruption");
    return result;
  };
  await assert.rejects(delegate(f, interrupted, id), /Simulated interruption/);
  await clients.shift().close();
  return { ...f, id, director, question };
}

test("losing the assignment response stops replay and leaves one attempt for inspection", async (t) => {
  const f = await interruptedAssignment(t);
  const { clients, path, reviewer, open, id, director, question } = f;
  const next = await connect(clients, path, reviewer);
  const reopened = open();
  const resume = channel(reopened, reviewer, director);
  assert.deepEqual(await resume(question), { state: "needs_attention" });
  assert.deepEqual(await resume({ op: "status", id }), {
    state: "needs_attention",
  });
  assert.equal(await delegate({ ...f, db: reopened }, next, id), undefined);
  assert.equal(reopened.all("SELECT * FROM tasks").length, 1);
  assert.equal(reopened.all("SELECT * FROM attempts").length, 1);
  assert.equal(reopened.one("SELECT state FROM tasks").state, "assigned");
  assert.equal(reopened.all("SELECT * FROM desktop_sends").length, 0);
  assert.equal(reopened.all("SELECT * FROM messages").length, 0);
});

// Release all readers together after every process has scanned the same board.
async function reboot(
  f,
  { copies = 1, interrupt = "", pending = 1, approval, beforeRelease } = {},
) {
  let sends = 0;
  const children = Array.from({ length: copies }, () => {
    const child = fork(
      new URL(
        approval
          ? "../scripts/research-reconcile.mjs"
          : "../scripts/research-restart.mjs",
        import.meta.url,
      ),
      [],
      {
        cwd: f.dir,
        execArgv: [],
        env: {
          REVIEWER: f.reviewer,
          INTERRUPT: interrupt,
          ...(approval ? { REQUEST: f.id } : {}),
        },
      },
    );
    child.on("message", (message) => {
      if (message === "retry") sends++;
    });
    const exited = once(child, "exit");
    const ready = Promise.race([
      once(child, "message"),
      exited.then(() => [null]),
    ]);
    return { child, ready, exited };
  });
  let expired = false;
  const timeout = setTimeout(() => {
    expired = true;
    for (const { child } of children) child.kill("SIGKILL");
  }, 10000);
  try {
    for (const { ready } of children) assert.equal((await ready)[0], pending);
    beforeRelease?.();
    for (const { child } of children) child.send(approval ?? "start");
    for (const { exited } of children)
      assert.deepEqual(await exited, interrupt ? [null, "SIGKILL"] : [0, null]);
    assert(!expired, "Restart watchdog fired");
    return sends;
  } finally {
    clearTimeout(timeout);
    for (const { child } of children)
      if (child.connected) child.kill("SIGKILL");
    await Promise.all(children.map(({ exited }) => exited));
  }
}
function effects({ dir }) {
  const file = join(dir, "effects.jsonl");
  return existsSync(file)
    ? readFileSync(file, "utf8")
        .trim()
        .split("\n")
        .map((line) =>
          z
            .strictObject({ to: z.uuid(), text: z.string() })
            .parse(JSON.parse(line)),
        )
    : [];
}
function status(f) {
  return channel(f.db, f.reviewer, f.director)({ op: "status", id: f.id });
}

test("two recovering Coordinators discover one lost assignment and finish one reviewed request", async (t) => {
  const f = await interruptedAssignment(t);
  const { db, reviewer, worker, clients, path } = f;
  assert.deepEqual(await status(f), { state: "needs_attention" });
  await reboot(f, { copies: 2 });
  await reboot(f, { pending: 0 });
  assert.equal(effects(f).length, 1);
  const [effect] = effects(f);
  assert.equal(effect.to, worker);
  assert.deepEqual(await status(f), { state: "in_progress" });
  await research(f, effect.text);
  assert.deepEqual(await status(f), { state: "awaiting_review" });
  const lead = await connect(clients, path, reviewer);
  await review(lead, worker);
  assert.deepEqual(await status(f), {
    state: "accepted",
    evidence: [{ tool: "claim_task", visible: true }],
  });
  assert.equal(db.session(f.director), undefined);
  for (const table of [
    "pilot_requests",
    "tasks",
    "attempts",
    "desktop_sends",
    "messages",
  ])
    assert.equal(db.one(`SELECT count(*) n FROM ${table}`).n, 1);
  assert.equal(db.one("SELECT state FROM desktop_sends").state, "received");
  assert.equal(db.one("PRAGMA integrity_check").integrity_check, "ok");
  assert.deepEqual(db.all("PRAGMA foreign_key_check"), []);
});

for (const interrupt of ["before-send", "after-send"]) {
  test(`a crashed sender (${interrupt}) never resends without evidence`, async (t) => {
    const f = await interruptedAssignment(t);
    const { db } = f;
    await reboot(f, { interrupt });
    db.run("UPDATE desktop_sends SET updated_at=updated_at-61000");
    await reboot(f, { copies: 2, pending: 0 });
    assert.deepEqual(await status(f), { state: "needs_attention" });
    assert.deepEqual(
      { ...db.one("SELECT state,generation FROM desktop_sends") },
      { state: "sending", generation: 1 },
    );
    assert.equal(effects(f).length, interrupt === "after-send" ? 1 : 0);
    if (interrupt === "after-send") {
      const [effect] = effects(f);
      assert.equal(effect.to, f.worker);
      await research(f, effect.text);
      assert.equal(db.one("SELECT state FROM desktop_sends").state, "received");
      assert.deepEqual(await status(f), { state: "awaiting_review" });
    }
  });
}

test("recovery refuses revoked scope, changed criteria, wrong Worker and a same-Worker replacement", async (t) => {
  const f = await interruptedAssignment(t);
  const { db, worker, reviewer } = f;
  const { task, mode } = db.one("SELECT task,mode FROM pilot_requests");
  const { criteria, attempt_id: attempt } = db.one(
    "SELECT criteria,attempt_id FROM tasks",
  );
  const refused = async () => {
    await reboot(f);
    assert.deepEqual(effects(f), []);
    assert.deepEqual(await status(f), { state: "needs_attention" });
    assert.equal(db.one("SELECT count(*) n FROM desktop_sends").n, 0);
  };
  db.run("UPDATE pilot_requests SET mode=NULL");
  await refused();
  db.run("UPDATE pilot_requests SET mode=?", mode);
  db.run("UPDATE tasks SET criteria='changed'");
  await refused();
  db.run("UPDATE tasks SET criteria=?", criteria);
  db.run("UPDATE pilot_requests SET worker=?", randomUUID());
  await refused();
  db.run("UPDATE pilot_requests SET worker=?", worker);
  db.claim(worker, attempt);
  const { messageId } = db.finish(
    worker,
    attempt,
    "completed",
    "manual",
    "manual",
  );
  db.acknowledge(reviewer, messageId, "requeue", "Fresh review needed");
  assert.notEqual(
    db.assign(reviewer, task, worker, "Research").attemptId,
    attempt,
  );
  await refused();
});

test("an interrupted binding rolls back its send reservation before recovery", async (t) => {
  const f = await interruptedAssignment(t);
  const { db, reviewer, id } = f;
  db.db.exec(`CREATE TRIGGER break_binding BEFORE UPDATE OF attempt ON pilot_requests
 BEGIN SELECT RAISE(ABORT,'interrupted binding'); END`);
  let sent = 0;
  await assert.rejects(
    resumeRequest(db, reviewer, id, async () => {
      sent++;
    }),
    /interrupted binding/,
  );
  assert.equal(sent, 0);
  assert.equal(db.one("SELECT count(*) n FROM desktop_sends").n, 0);
  assert.equal(db.one("SELECT attempt FROM pilot_requests").attempt, null);
  db.db.exec("DROP TRIGGER break_binding");
  await reboot(f);
  assert.equal(effects(f).length, 1);
});

test("a missing task reference or unassigned task cannot authorize new work on restart", async (t) => {
  for (const cut of ["after-creation", "before-assignment"]) {
    const f = await interruptedAssignment(t, cut);
    await reboot(f, { pending: cut === "after-creation" ? 0 : 1 });
    assert.deepEqual(await status(f), { state: "needs_attention" });
    assert.deepEqual(effects(f), []);
    assert.equal(f.db.one("SELECT count(*) n FROM tasks").n, 1);
    assert.equal(f.db.one("SELECT count(*) n FROM attempts").n, 0);
    assert.equal(f.db.one("SELECT count(*) n FROM desktop_sends").n, 0);
  }
});

// Experiment 5. Lose the reply at the queue boundary, after binding the
// original attempt. The test observes both databases independently.
async function interruptedDelivery(t, mode = "unknown") {
  const f = await interruptedAssignment(t);
  const { db, id, reviewer, worker } = f;
  const queue = simulatedQueue(f.dir, true);
  t.after(() => queue.close());
  const { taskId, attemptId } = db.one(
    "SELECT id AS taskId,attempt_id AS attemptId FROM tasks",
  );
  const ticket = deliveryKey(id, { ...f, taskId, attemptId }, 1);
  const prompt = promptFor(attemptId);
  if (mode === "crash") await reboot(f, { interrupt: "before-send" });
  else
    await resumeRequest(db, reviewer, id, async (to, text) => {
      if (mode === "queued" && to === worker && text === prompt)
        queue.accept(ticket, text);
      throw Error("No response from sender");
    });
  const inspect = () => inspectDelivery(db, reviewer, id, queue);
  const receipt = () => ({
    ...db.one("SELECT generation,state FROM desktop_sends"),
  });
  const decisions = () =>
    db
      .all("SELECT decision FROM pilot_decisions ORDER BY generation")
      .map((r) => r.decision);
  const calls = [];
  const settle = (
    observation,
    approval,
    send = (key, text) => calls.push({ key, text }),
  ) => reconcileDelivery(db, reviewer, queue, observation, approval, send);
  assert.equal(inspect().ticket, ticket);
  assert.deepEqual(receipt(), {
    state: mode === "crash" ? "sending" : "uncertain",
    generation: 1,
  });
  return {
    ...f,
    queue,
    ticket,
    prompt,
    taskId,
    attemptId,
    inspect,
    settle,
    receipt,
    decisions,
    calls,
  };
}

test("queue acceptance after a lost reply settles without retry and only claim confirms receipt", async (t) => {
  const f = await interruptedDelivery(t, "queued");
  const evidence = f.inspect();
  assert.equal(evidence.outcome, "queued");
  assert.equal(f.queue.sealAbsent(f.ticket), false);
  await f.settle(evidence);
  await f.settle(evidence, f.ticket);
  assert.deepEqual(f.calls, []);
  assert.deepEqual(f.decisions(), ["confirmed_queue"]);
  assert.deepEqual(f.receipt(), { state: "queued", generation: 1 });
  assert.equal(f.queue.prompts().length, 1);
  await research(f, f.queue.prompts()[0].prompt);
  assert.deepEqual(f.receipt(), { state: "received", generation: 1 });
  assert.deepEqual(await status(f), { state: "awaiting_review" });
});

test("silence, a fabricated outcome, stale approval and even a closed key within the guard cannot trigger a retry", async (t) => {
  const f = await interruptedDelivery(t, "crash");
  const unknown = f.inspect();
  assert.equal(f.queue.accept(f.ticket, "different prompt"), false);
  assert.equal(unknown.outcome, "unknown");
  await f.settle({ ...unknown, outcome: "closed" }, f.ticket);
  assert(f.queue.sealAbsent(f.ticket));
  const closed = f.inspect();
  await f.settle(closed, f.ticket);
  assert.deepEqual(f.decisions(), []);
  f.db.run("UPDATE desktop_sends SET updated_at=updated_at-61000");
  await f.settle(unknown, f.ticket);
  await f.settle(closed);
  await f.settle(closed, "another delivery");
  await f.settle({ ...closed, ticket: "unrelated" }, "unrelated");
  assert.equal(inspectDelivery(f.db, randomUUID(), f.id, f.queue), undefined);
  assert.deepEqual(f.calls, []);
  assert.deepEqual(f.decisions(), []);
  assert.deepEqual(f.receipt(), { state: "sending", generation: 1 });
  assert.deepEqual(await status(f), { state: "needs_attention" });
});

test("two reviewer processes authorize one retry after a definitive rejection and the original sender cannot enqueue late", async (t) => {
  const f = await interruptedDelivery(t, "crash");
  f.db.run("UPDATE desktop_sends SET updated_at=updated_at-61000");
  const unknown = f.inspect();
  await f.settle(unknown, f.ticket);
  assert.deepEqual(f.calls, []);
  assert(f.queue.sealAbsent(f.ticket));
  const closed = f.inspect();
  const sends = await reboot(f, { copies: 2, approval: f.ticket });
  assert.equal(sends, 1);
  assert.equal(f.queue.accept(f.ticket, f.prompt), false);
  await f.settle(closed, f.ticket);
  assert.deepEqual(f.calls, []);
  assert.deepEqual(f.decisions(), ["approved_retry"]);
  assert.deepEqual(f.receipt(), { state: "queued", generation: 2 });
  const [entry] = f.queue.prompts();
  assert.equal(f.queue.prompts().length, 1);
  assert.equal(entry.ticket, deliveryKey(f.id, f, 2));
  assert.equal(entry.prompt, f.prompt);
  await research(f, entry.prompt);
  await review(await connect(f.clients, f.path, f.reviewer), f.worker);
  assert.deepEqual(await status(f), {
    state: "accepted",
    evidence: [{ tool: "claim_task", visible: true }],
  });
  assert.deepEqual(f.receipt(), { state: "received", generation: 2 });
  assert.equal(f.db.one("SELECT count(*) n FROM attempts").n, 1);
  assert.equal(f.db.one("PRAGMA integrity_check").integrity_check, "ok");
  assert.deepEqual(f.db.all("PRAGMA foreign_key_check"), []);
});

test("a late claim after both reviewers inspect the rejection invalidates both retry decisions", async (t) => {
  const f = await interruptedDelivery(t);
  assert(f.queue.sealAbsent(f.ticket));
  const sends = await reboot(f, {
    copies: 2,
    approval: f.ticket,
    beforeRelease: () => f.db.claim(f.worker, f.attemptId),
  });
  assert.equal(sends, 0);
  assert.deepEqual(f.queue.prompts(), []);
  assert.deepEqual(f.decisions(), []);
  assert.deepEqual(f.receipt(), { state: "received", generation: 1 });
});

test("a claim during retry survives the delayed transport response", async (t) => {
  const f = await interruptedDelivery(t);
  assert(f.queue.sealAbsent(f.ticket));
  const claimed = f.open();
  await f.settle(f.inspect(), f.ticket, (ticket, prompt) => {
    f.queue.accept(ticket, prompt);
    claimed.claim(f.worker, f.attemptId);
    throw Error("late sender failure");
  });
  assert.deepEqual(f.receipt(), { state: "received", generation: 2 });
  assert.equal(f.queue.prompts().length, 1);
  assert.deepEqual(f.decisions(), ["approved_retry"]);
});

test("another lost reply cannot authorize a third generation even with confirmed non-delivery", async (t) => {
  const f = await interruptedDelivery(t);
  assert(f.queue.sealAbsent(f.ticket));
  const first = f.inspect();
  await f.settle(first, f.ticket, () => {
    throw Error("retry uncertain");
  });
  assert.deepEqual(f.receipt(), { state: "uncertain", generation: 2 });
  const second = f.inspect();
  assert.notEqual(second.ticket, first.ticket);
  assert(f.queue.sealAbsent(second.ticket));
  await f.settle(first, first.ticket);
  await f.settle(f.inspect(), second.ticket);
  assert.deepEqual(f.decisions(), ["approved_retry"]);
  assert.deepEqual(f.calls, []);
  assert.deepEqual(f.receipt(), { state: "uncertain", generation: 2 });
  assert.deepEqual(await status(f), { state: "needs_attention" });
});

test("revocation after inspection prevents a previously approved retry", async (t) => {
  const f = await interruptedDelivery(t);
  assert(f.queue.sealAbsent(f.ticket));
  const closed = f.inspect();
  f.db.run("UPDATE pilot_requests SET mode=NULL");
  await f.settle(closed, f.ticket);
  assert.deepEqual(f.calls, []);
  assert.deepEqual(f.decisions(), []);
  assert.deepEqual(f.receipt(), { state: "uncertain", generation: 1 });
});
test("a lost retry reply is reconciled from the second queue record without another send", async (t) => {
  const f = await interruptedDelivery(t);
  assert(f.queue.sealAbsent(f.ticket));
  const first = f.inspect();
  await f.settle(first, f.ticket, (ticket, prompt) => {
    f.queue.accept(ticket, prompt);
    throw Error("Accepted but no reply");
  });
  assert.deepEqual(f.receipt(), { state: "uncertain", generation: 2 });
  await f.settle(first, first.ticket);
  const second = f.inspect();
  assert.equal(second.outcome, "queued");
  await f.settle(second);
  assert.deepEqual(f.decisions(), ["approved_retry", "confirmed_queue"]);
  assert.deepEqual(f.receipt(), { state: "queued", generation: 2 });
  assert.equal(f.queue.prompts().length, 1);
  assert.deepEqual(f.calls, []);
});

test("failure to record the review decision rolls back the retry reservation", async (t) => {
  const f = await interruptedDelivery(t);
  assert(f.queue.sealAbsent(f.ticket));
  f.db.db.exec(`CREATE TRIGGER fail_decision BEFORE INSERT ON pilot_decisions
 BEGIN SELECT RAISE(ABORT,'decision failed'); END`);
  await assert.rejects(f.settle(f.inspect(), f.ticket), /decision failed/);
  assert.deepEqual(f.receipt(), { state: "uncertain", generation: 1 });
  assert.deepEqual(f.decisions(), []);
  assert.deepEqual(f.calls, []);
});

test("the catalog channel rejects implementation requests without creating work", async (t) => {
  const { db, reviewer } = setup(t);
  const ask = channel(db, reviewer, randomUUID());
  const implementation = {
    version: 1,
    op: "submit",
    kind: "implementation",
    id: randomUUID(),
    objective: "Support canonical whole hours.",
    repository: "duration",
    base: "a".repeat(40),
    paths: ["duration.mjs"],
    check: ["node", "--test", "duration.test.mjs"],
    application: "source",
  };
  assert.deepEqual(await ask(implementation), denied);
  assert.deepEqual(
    await ask({ ...implementation, check: ["claim_task"] }),
    denied,
  );
  for (const table of ["pilot_requests", "tasks", "attempts"])
    assert.equal(db.all(`SELECT * FROM ${table}`).length, 0);
});
