import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import {
  existsSync,
  linkSync,
  rmSync,
  readFileSync,
  symlinkSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { test } from "node:test";
import { readBoard } from "../dist/board-page.js";
import { visibleTo } from "../dist/desktop-catalog.js";
import { deliverDesktop } from "../dist/desktop-delivery.js";
import { Store } from "../dist/store.js";
import { git } from "../dist/workspace-files.js";
import { connect } from "../scripts/acp-fixture.mjs";
import { integrity } from "../scripts/concurrency/fixture.mjs";
import { hours } from "../scripts/hours-fixture.mjs";
import { grant, request, revoke } from "../scripts/implementation-channel.mjs";
import { recovery } from "../scripts/implementation-recovery.mjs";
import { ImplementationBoard } from "../scripts/implementation-review.mjs";
import {
  installWorkers,
  startWorker,
} from "../scripts/implementation-worker.mjs";
import { pollInbox, reminder } from "../dist/dispatcher.js";
import {
  authorize,
  scheduler,
  supervise,
} from "../scripts/implementation-supervisor.mjs";
import { fixture, workerClient } from "../scripts/research-fixture.mjs";
import { simulatedQueue } from "../scripts/research-reconcile.mjs";
import tools from "../scripts/tools.json" with { type: "json" };

const prompt = (id) => `Check your Coordinator assignment. Attempt ${id}.`;
const options = { timeout: 30000 };
const interrupted = `
  import {supervise} from "./scripts/implementation-supervisor.mjs";
  import {installFault} from "./scripts/concurrency/faults.mjs";
  await supervise(process.env,(stage,db)=>{
    const [at,fault] = process.argv[1].split("-");
    if(stage!==at) return;
    if(stage==="accepted") process.kill(process.pid,"SIGKILL");
    else installFault(db,{fault});
  });
`;

function setup(t, supervised = true) {
  const children = [];
  t.after(async () => {
    for (const { child, exited } of children) {
      if (child.exitCode === null && child.signalCode === null)
        child.kill("SIGKILL");
      await exited;
    }
    queue.close();
    // Failure cleanup for checkouts created by direct clients
    // outside the supervisor's private TMPDIR.
    for (const { location } of db.all(
      "SELECT location FROM integrations WHERE retired IS NULL UNION ALL SELECT location FROM workspaces WHERE retired IS NULL",
    )) {
      if (location && existsSync(location))
        rmSync(location, { recursive: true, force: true });
    }
  });
  const f = fixture(t);
  const { dir, path, reviewer, worker } = f;
  const { root, scope, objective } = hours(dir);
  const db = f.open(root);
  db.register(reviewer, undefined, "Reviewer");
  const requester = randomUUID(),
    id = randomUUID();
  grant(db, reviewer, requester, scope);
  const submit = {
    version: 1,
    kind: "implementation",
    op: "submit",
    id,
    objective,
    ...scope,
  };
  assert.deepEqual(request(path, requester, submit), { state: "submitted" });
  const queue = simulatedQueue(dir, true, prompt);
  const key = supervised ? authorize(db, reviewer, id, worker) : undefined;
  const alias = join(dir, "alias");
  symlinkSync(path, alias);
  const start = async (env = {}, cut) => {
    const child = spawn(
      process.execPath,
      cut
        ? ["--input-type=module", "-e", interrupted, cut]
        : ["scripts/implementation-supervisor.mjs"],
      {
        env: {
          PATH: process.env.PATH,
          HOME: dir,
          TMPDIR: dir,
          COORDINATOR_DB: path,
          COORDINATOR_WORKSPACE_ROOT: root,
          REVIEWER: reviewer,
          PILOT_SUPERVISOR_KEY: key,
          ...env,
        },
      },
    );
    const exited = once(child, "close");
    children.push({ child, exited });
    let error = "";
    child.stderr.on("data", (chunk) => {
      error += chunk;
    });
    const lines = createInterface({ input: child.stdout })[
      Symbol.asyncIterator
    ]();
    const next = async () => (await lines.next()).value;
    const state = await next();
    if (cut) {
      assert.deepEqual(await exited, [null, "SIGKILL"], error);
      return;
    }
    if (!state) {
      assert.deepEqual(await exited, [1, null], error);
      return { state: error.trim() };
    }
    async function stop(signal = "SIGTERM") {
      child.kill(signal);
      assert.deepEqual(
        await exited,
        signal === "SIGKILL" ? [null, signal] : [0, null],
        error,
      );
    }
    return { state, next, stop, exited };
  };
  const row = () => db.one("SELECT * FROM implementation_grant");
  const ticket = (generation = 1) => {
    const { attempt, task } = row();
    return JSON.stringify([
      path,
      id,
      reviewer,
      worker,
      task,
      attempt,
      "assignment",
      generation,
      prompt(attempt),
    ]);
  };
  const trees = () =>
    git(root, "worktree", "list", "--porcelain").match(/^worktree .+$/gm);
  const count = (table) => db.one(`SELECT count(*) n FROM ${table}`).n;
  function check(state, generation = 1) {
    const { task, attempt } = row();
    for (const table of ["tasks", "attempts", "workspaces"])
      assert.equal(count(table), 1, table);
    assert.equal(
      db.one("SELECT attempt_id FROM tasks WHERE id=?", task).attempt_id,
      attempt,
    );
    assert.equal(trees().length, 2 + count("integrations"));
    const sends = db
      .all("SELECT attempt_id,state,generation FROM desktop_sends")
      .map((r) => ({ ...r }));
    assert.deepEqual(
      sends,
      state ? [{ attempt_id: attempt, state, generation }] : [],
    );
    const file = join(dir, "calls.jsonl");
    const calls = existsSync(file)
      ? readFileSync(file, "utf8")
          .trim()
          .split("\n")
          .map((line) => JSON.parse(line))
      : [];
    const sent = state === "queued" || state === "received";
    assert.deepEqual(
      calls,
      sent
        ? [{ to: worker, text: prompt(attempt), key: ticket(generation) }]
        : [],
    );
    assert.deepEqual(
      queue.prompts().map((r) => ({ ...r })),
      sent ? [{ prompt: prompt(attempt), ticket: ticket(generation) }] : [],
    );
    integrity(db);
  }
  function cleanup() {
    const { task, attempt } = row();
    db.cancel(reviewer, task);
    db.workspaces.cleanup(reviewer, { attemptId: attempt }, true);
    assert.equal(trees().length, 1);
    integrity(db);
  }
  return {
    ...f,
    root,
    db,
    id,
    alias,
    queue,
    submit,
    requester,
    start,
    row,
    ticket,
    trees,
    check,
    count,
    cleanup,
  };
}

test(
  "one alias wins while direct MCP clients claim, report and review",
  options,
  async (t) => {
    const f = setup(t);
    const { path, reviewer, root, clients, db } = f;
    const lead = await connect(clients, path, reviewer, root);
    await lead("register_session");
    const pair = await Promise.all([
      f.start(),
      f.start({ COORDINATOR_DB: f.alias }),
    ]);
    assert.deepEqual(pair.map((p) => p.state).sort(), ["Busy", "queued"]);
    const owner = pair.find((p) => p.state === "queued");
    assert.equal(await owner.next(), "assigned");
    f.check("queued");
    const attemptId = f.row().attempt;
    assert.equal((await lead("get_board")).tasks[0].state, "assigned");
    const { call } = await workerClient(f);
    assert.equal(
      (await call("register_session")).structuredContent.session.role,
      "worker",
    );
    assert((await call("get_board")).isError);
    const claim = (await call("claim_task", { attemptId })).structuredContent;
    assert.equal(claim.reviewer, reviewer);
    assert.equal(await owner.next(), "running");
    assert.equal((await f.start()).state, "Busy");
    const file = join(claim.workspace.directory, "duration.mjs");
    const solution = readFileSync(file, "utf8")
      .replace("[sm]", "[smh]")
      .replace(
        'input.endsWith("m")',
        'input.endsWith("h") ? 3600 : input.endsWith("m")',
      );
    writeFileSync(file, solution);
    assert(
      !(await call("collect_changes", { attemptId, final: true })).isError,
    );
    const report = {
      attemptId,
      summary: "Added whole hours",
      evidence: "Sealed. Writers stopped.",
    };
    const receipt = (await call("complete_task", report)).structuredContent;
    assert.equal(await owner.next(), "review");
    assert.deepEqual(
      (await call("complete_task", report)).structuredContent,
      receipt,
    );
    const { messages } = await lead("get_inbox");
    assert.equal(messages.length, 1);
    assert.equal(messages[0].id, receipt.messageId);
    const inspected = await lead("inspect_workspace", {
      attemptId,
      includeContents: true,
    });
    assert.deepEqual(inspected.changes, [
      { path: "duration.mjs", content: solution },
    ]);
    const { integrationId } = await lead("prepare_integration", {
      attemptIds: [attemptId],
    });
    const board = new ImplementationBoard(path, root, reviewer);
    try {
      const verified = await board.check(f.id, integrationId);
      assert.partialDeepStrictEqual(JSON.parse(verified.verification), {
        result: "passed",
        exitCode: 0,
        cleanup: "confirmed",
      });
    } finally {
      board.db.close();
    }
    await lead("review_result", {
      messageId: receipt.messageId,
      decision: "accept",
      note: "Verified on candidate.",
    });
    assert.equal(await owner.next(), "done");
    assert.equal(f.count("deliveries"), 1);
    assert.equal(db.one("SELECT state FROM deliveries").state, "acknowledged");
    assert.equal(f.count("integrations"), 1);
    f.check("received");
    await owner.stop("SIGKILL");
    const fresh = await f.start();
    assert.equal(fresh.state, "done");
    assert.deepEqual(request(path, f.requester, f.submit), {
      state: "awaiting_authorization",
    });
    f.check("received");
    for (const ref of [{ attemptId }, { integrationId }])
      await lead("cleanup_workspace", { ...ref, writersStopped: true });
    await fresh.stop();
    assert.equal(f.trees().length, 1);
    integrity(db);
  },
);

test(
  "requester, wrong reviewer, aliases with hard links and revoked authority cannot execute",
  options,
  async (t) => {
    const f = setup(t);
    const link = join(f.dir, "link");
    const refused = async (env) =>
      assert.equal((await f.start(env)).state, "Inspection required");
    await refused({ PILOT_SUPERVISOR_KEY: "" });
    await refused({ PILOT_SUPERVISOR_KEY: f.requester });
    await refused({ REVIEWER: randomUUID() });
    await refused({ COORDINATOR_WORKSPACE_ROOT: f.dir });
    linkSync(f.path, link);
    await refused({ COORDINATOR_DB: link });
    unlinkSync(link);
    revoke(f.db);
    await refused();
    assert.equal(f.count("tasks"), 0);
    assert.equal(f.count("desktop_sends"), 0);
    assert.equal(f.trees().length, 1);
    assert.deepEqual(f.queue.prompts(), []);
    integrity(f.db);
  },
);

test(
  "a precommit allocation crash leaves a real checkout on hold",
  options,
  async (t) => {
    const f = setup(t);
    await f.start({}, "allocating-before");
    assert.deepEqual(request(f.path, f.requester, f.submit), {
      state: "needs_attention",
    });
    const manual = new ImplementationBoard(f.path, f.root, f.reviewer);
    try {
      assert.throws(() => manual.assignRequest(f.id, f.worker), /inspection/);
    } finally {
      manual.db.close();
    }
    const before = f.trees();
    assert.equal(before.length, 2);
    const fresh = await f.start();
    assert.equal(fresh.state, "inspect_checkout");
    await fresh.stop();
    assert.deepEqual(f.trees(), before);
    for (const table of ["tasks", "attempts", "workspaces", "desktop_sends"])
      assert.equal(f.count(table), 0);
    assert.deepEqual(f.queue.prompts(), []);
    const checkout = before[1].slice("worktree ".length);
    assert(checkout.startsWith(`${f.dir}/coordinator-ws-`));
    assert.equal(git(checkout, "status", "--porcelain"), "");
    git(f.root, "worktree", "remove", checkout);
    assert.equal(f.trees().length, 1);
    integrity(f.db);
  },
);

for (const cut of ["allocating-after", "reserving-before", "accepted"]) {
  test(
    `supervisor restart after ${cut} preserves one assignment and one effect`,
    options,
    async (t) => {
      const f = setup(t);
      await f.start({}, cut);
      const { task, attempt } = f.row();
      assert(attempt && task);
      if (cut === "accepted") {
        assert.equal(
          f.db.one("SELECT state FROM desktop_sends").state,
          "sending",
        );
        assert.equal(f.queue.inspect(f.ticket()), "queued");
      } else f.check(null);
      const fresh = await f.start();
      assert.equal(fresh.state, cut === "accepted" ? "reconciled" : "queued");
      assert.equal(f.row().attempt, attempt);
      assert.equal(f.row().task, task);
      f.check("queued");
      await fresh.stop("SIGKILL");
      const next = await f.start();
      assert.equal(next.state, "queued");
      await next.stop();
      f.check("queued");
      f.cleanup();
    },
  );
}

test(
  "an unknown send stays held until permanent rejection and one exact retry approval",
  options,
  async (t) => {
    const f = setup(t);
    await f.start({}, "reserving-after");
    f.check("sending");
    const original = f.ticket();
    async function held(PILOT_RETRY) {
      const owner = await f.start({ PILOT_RETRY });
      assert.equal(owner.state, "inspect_send");
      await owner.stop();
      f.check("sending");
    }
    await held(original);
    assert(f.queue.sealAbsent(original));
    await held("");
    await held(f.ticket(2));
    assert.equal(
      (await f.start({ PILOT_RETRY: original })).state,
      "Inspection required",
    );
    f.db.run("UPDATE desktop_sends SET updated_at=updated_at-61000");
    const race = await Promise.all([
      f.start({ PILOT_RETRY: original }),
      f.start({ PILOT_RETRY: original, COORDINATOR_DB: f.alias }),
    ]);
    assert.deepEqual(race.map((result) => result.state).sort(), [
      "Busy",
      "queued",
    ]);
    await race.find((result) => result.state === "queued").stop();
    assert.equal(f.queue.accept(original, prompt(f.row().attempt)), false);
    const fresh = await f.start({ PILOT_RETRY: original });
    assert.equal(fresh.state, "queued");
    await fresh.stop();
    f.check("queued", 2);
    f.cleanup();
  },
);

test(
  "direct clients can settle an unconfirmed send while the owner is down",
  options,
  async (t) => {
    const f = setup(t);
    await f.start({}, "accepted");
    const { attempt: attemptId } = f.row();
    const { call } = await workerClient(f);
    assert(!(await call("register_session")).isError);
    assert(!(await call("claim_task", { attemptId })).isError);
    const owner = await f.start({ PILOT_RETRY: f.ticket() });
    assert.equal(owner.state, "running");
    f.check("received");
    await owner.stop();
    f.cleanup();
  },
);

test(
  "revocation after assignment prevents recovery from dispatching it",
  options,
  async (t) => {
    const f = setup(t);
    await f.start({}, "allocating-after");
    revoke(f.db);
    assert.equal((await f.start()).state, "Inspection required");
    f.check(null);
    f.cleanup();
  },
);

test(
  "a direct dispatcher cannot take the supervised send after a crash",
  options,
  async (t) => {
    const f = setup(t);
    await f.start({}, "allocating-after");
    const target = {
      reviewer: f.reviewer,
      worker: f.worker,
      attempt: f.row().attempt,
      reply: false,
    };
    let calls = 0;
    await assert.rejects(
      deliverDesktop(f.db, target, async () => {
        calls++;
      }),
      /supervisor/,
    );
    assert.equal(calls, 0);
    f.check(null);
    const owner = await f.start();
    assert.equal(owner.state, "queued");
    await owner.stop();
    f.check("queued");
    f.cleanup();
  },
);

async function checkViews(f, lead, messageId) {
  const { db, path, reviewer } = f;
  const version = () => db.one("PRAGMA data_version").data_version;
  const before = version();
  const query = { section: "events", limit: 1 };
  const first = await lead("get_board", query);
  assert(first.page.nextCursor);
  const next = { ...query, cursor: first.page.nextCursor };
  const second = await lead("show_board", next);
  assert.notEqual(first.events[0].id, second.events[0].id);
  assert.deepEqual(second.events, (await lead("get_board", next)).events);

  // The status CLI opens this way. A paired Coordinator has wider authority.
  const status = new Store(path, Date.now, "", "readonly");
  try {
    assert.deepEqual(
      readBoard(status, reviewer, next).events.map((row) => ({ ...row })),
      second.events,
    );
    assert.throws(
      () => status.acknowledge(reviewer, messageId, "requeue", "Retry"),
      /readonly/,
    );
  } finally {
    status.db.close();
  }
  assert.equal(version(), before);
  assert.deepEqual(
    (await lead("get_inbox")).messages.map((m) => m.id),
    [messageId],
  );
}

for (const mode of ["direct", "supervised", "restarted"]) {
  test(
    `9.4 stdio compatibility with ${mode} assignment`,
    options,
    async (t) => {
      const f = setup(t, mode !== "direct");
      const { path, reviewer, worker, root, clients, db } = f;
      const checkCatalog = async (client, role) => {
        const names = (await client.listTools()).tools
          .map((tool) => tool.name)
          .sort();
        assert.deepEqual(
          names,
          tools.filter((name) => visibleTo(role, name)),
        );
      };
      const lead = await connect(clients, path, reviewer, root);
      await lead("register_session");
      const reviewerClient = clients.at(-1);
      const work = await connect(clients, path, worker, root);
      const client = clients.at(-1);
      await checkCatalog(client, undefined);

      let owner;
      if (mode === "direct") {
        const board = new ImplementationBoard(path, root, reviewer);
        try {
          board.assignRequest(f.id, worker);
        } finally {
          board.db.close();
        }
        const attempt = f.row().attempt;
        const sent = await deliverDesktop(
          db,
          { reviewer, worker, attempt, reply: false },
          async (to, text) =>
            assert.deepEqual([to, text], [worker, prompt(attempt)]),
        );
        assert.equal(sent.state, "queued");
      } else {
        owner = await f.start();
        assert.equal(owner.state, "queued");
      }
      const { task: taskId, attempt: attemptId } = f.row();
      await checkCatalog(reviewerClient, "coordinator");
      await checkCatalog(client, "worker");
      assert.equal((await work("register_session")).session.role, "worker");
      await assert.rejects(work("cancel_task", { taskId }), /role/);
      await assert.rejects(work("get_board"), /role/);
      const changed = await client.callTool({
        name: "get_board",
        arguments: {},
        _meta: { "codex/threadId": reviewer },
      });
      assert(changed.isError);
      assert.match(changed.content[0].text, /Thread changed/);
      assert.equal(
        (await work("claim_task", { attemptId })).reviewer,
        reviewer,
      );
      if (mode === "restarted") await owner.stop("SIGKILL");

      const report = {
        attemptId,
        summary: "Check failed",
        evidence: "No files changed",
      };
      await work("fail_task", report); // Discard confirmation after commit.
      await clients.pop().close();
      if (mode === "restarted") {
        owner = await f.start();
        assert.equal(owner.state, "failed");
      }
      const resumed = await connect(clients, path, worker, root);
      await checkCatalog(clients.at(-1), "worker");
      const { receipt } = await resumed("inspect_attempt", { attemptId });
      assert.equal(receipt.kind, "failed");
      assert.equal(receipt.acknowledged_at, null);
      const { messageId } = receipt;
      assert.equal((await resumed("fail_task", report)).messageId, messageId);
      if (owner) f.check("received");
      await checkViews(f, lead, messageId);

      const review = { messageId, decision: "requeue", note: "Retry" };
      await assert.rejects(
        lead("review_result", { ...review, decision: "accept" }),
        /Only successful/,
      );
      await lead("review_result", review); // Lose this confirmation too.
      await reviewerClient.close();
      const reopened = await connect(clients, path, reviewer, root);
      await reopened("review_result", review);
      await assert.rejects(
        resumed("update_progress", { attemptId, detail: "Late" }),
        /Superseded/,
      );
      const board = await reopened("get_board");
      assert.equal(board.tasks[0].state, "queued");
      assert.equal(board.events.filter((e) => e.kind === "requeue").length, 1);
      assert.equal(f.count("deliveries"), 1);
      assert.equal(
        db.one("SELECT state FROM deliveries").state,
        "acknowledged",
      );
      if (owner) await owner.stop();
      assert.equal(f.count("attempts"), 1);
      assert.equal(f.count("desktop_sends"), 1);
      await reopened("cleanup_workspace", { attemptId, writersStopped: true });
      assert.equal(f.trees().length, 1);
      integrity(db);
    },
  );
}

function listen(f, schedule) {
  return supervise(
    {
      COORDINATOR_DB: f.path,
      COORDINATOR_WORKSPACE_ROOT: f.root,
      REVIEWER: f.reviewer,
    },
    undefined,
    schedule,
  );
}

for (const missed of [false, true]) {
  test(
    `9.5 assignment and reminder with ${missed ? "missed" : "immediate"} wake`,
    options,
    async (t) => {
      const f = setup(t, false);
      const { db, reviewer, worker, id } = f;
      const calls = [];
      const schedule = scheduler(
        async (to, text) => {
          calls.push([to, text]);
          const { attempt } = f.row();
          if (to === worker) {
            assert.equal(
              db.one("SELECT state FROM desktop_sends").state,
              "sending",
            );
            db.claim(worker, attempt);
            assert.throws(() => db.claim(worker, attempt), /no longer/);
            db.finish(worker, attempt, "failed", "Stopped", "No changes");
          } else {
            const delivery = db.one("SELECT * FROM deliveries");
            assert.equal(delivery.state, "leased");
            db.acknowledge(
              reviewer,
              delivery.message_id,
              "escalate",
              "Inspect",
            );
            schedule.stop();
          }
        },
        missed ? 25 : 60000,
      );
      const running = listen(f, schedule);
      try {
        assert.equal(f.count("tasks"), 0);
        authorize(
          db,
          reviewer,
          id,
          worker,
          missed ? { key: schedule.key, wake() {} } : schedule,
        );
        await running;
        assert.deepEqual(calls, [
          [worker, prompt(f.row().attempt)],
          [reviewer, reminder],
        ]);
        assert.equal(
          db.one("SELECT state FROM desktop_sends").state,
          "received",
        );
        assert.equal(
          db.one("SELECT state FROM deliveries").state,
          "acknowledged",
        );
        assert.equal(f.count("attempts"), 1);
        db.workspaces.cleanup(reviewer, { attemptId: f.row().attempt }, true);
        integrity(db);
      } finally {
        schedule.stop();
      }
    },
  );
}

for (const scenario of ["lost assignment", "lost reminder", "revoked"]) {
  test(`9.5 holds after ${scenario}`, options, async (t) => {
    const f = setup(t, false);
    const { db, reviewer, worker, id } = f;
    const calls = [];
    const schedule = scheduler(async (to) => {
      calls.push(to);
      if (scenario === "lost assignment") {
        schedule.stop();
        throw Error("Missing reply");
      }
      if (to === worker) {
        const { attempt } = f.row();
        db.claim(worker, attempt);
        db.finish(worker, attempt, "failed", "Stopped", "No changes");
        if (scenario === "revoked") revoke(db);
      } else throw Error("Missing reply");
    });
    authorize(db, reviewer, id, worker, schedule);
    if (scenario === "lost assignment") await listen(f, schedule);
    else
      await assert.rejects(listen(f, schedule), /inspection|Inspect reminder/);
    db.run("UPDATE deliveries SET next_at=0");
    db.run("UPDATE desktop_sends SET updated_at=0");
    const fresh = scheduler(async (to) => calls.push(to), 20, schedule.key);
    if (scenario === "revoked")
      await assert.rejects(listen(f, fresh), /inspection/);
    else {
      const run = listen(f, fresh);
      await new Promise((resolve) => setTimeout(resolve, 80));
      fresh.stop();
      await run;
    }
    assert.deepEqual(
      calls,
      scenario === "lost reminder" ? [worker, reviewer] : [worker],
    );
    if (scenario === "lost assignment") {
      assert.equal(
        db.one("SELECT state FROM desktop_sends").state,
        "uncertain",
      );
      f.cleanup();
    } else {
      assert.equal(
        db.one("SELECT tries FROM deliveries").tries,
        scenario === "revoked" ? 0 : 1,
      );
      db.workspaces.cleanup(reviewer, { attemptId: f.row().attempt }, true);
    }
    integrity(db);
  });
}

test(
  "9.5 finds a report committed during downtime and excludes a competing dispatcher",
  options,
  async (t) => {
    const f = setup(t, false);
    const { db, reviewer, worker, id } = f;
    const first = scheduler(async () => first.stop());
    authorize(db, reviewer, id, worker, first);
    await listen(f, first);
    const { attempt } = f.row();
    db.claim(worker, attempt);
    const { messageId } = db.finish(
      worker,
      attempt,
      "failed",
      "Stopped",
      "No files",
    );
    const calls = [];
    await assert.rejects(
      pollInbox(db, reviewer, async (to) => calls.push(to)),
      /supervisor/,
    );
    assert.equal(db.one("SELECT tries FROM deliveries").tries, 0);
    const next = scheduler(
      async (to, text) => {
        calls.push([to, text]);
        next.stop();
      },
      1000,
      first.key,
    );
    await listen(f, next);
    assert.deepEqual(calls, [[reviewer, reminder]]);
    assert.equal(db.one("SELECT state FROM deliveries").state, "awaiting_ack");
    db.acknowledge(reviewer, messageId, "escalate", "Inspect");
    db.workspaces.cleanup(reviewer, { attemptId: attempt }, true);
    integrity(db);
  },
);

// The synthetic provider is the only writer. It signals a partial edit and
// waits for the controller, without receiving a lease or database path.
const provider = `
  require("node:fs").appendFileSync("duration.mjs", "\\n// checkpoint\\n");
  process.send("written");
  process.on("message", (action) => {
    if(action==="finish") process.send("response",()=>process.exit(0));
    else process.exit(0);
  });
`;

async function withWorker(t, check) {
  const f = setup(t, false);
  const { db, worker, reviewer, id } = f;
  installWorkers(db);
  let error,
    launched = 0;
  const schedule = scheduler(async (to) => {
    const attempt = f.row().attempt;
    const start = (key) => startWorker(db, key, reviewer, worker, attempt);
    let runner;
    try {
      assert.equal(to, worker);
      assert.throws(() => start(randomUUID()), /inspection/);
      runner = start(schedule.key);
      launched++;
      assert.throws(() => start(schedule.key), /inspection/);
      await check(f, runner);
    } catch (e) {
      error = e;
    } finally {
      runner?.close();
      schedule.stop();
    }
  });
  authorize(db, reviewer, id, worker, schedule);
  await listen(f, schedule);
  if (error) throw error;
  assert.equal(launched, 1);
  assert.equal(f.count("pilot_worker"), 1);
  assert.equal(db.one("SELECT state FROM desktop_sends").state, "received");
  f.cleanup();
}

for (const scenario of ["handover", "revoked", "expired", "lost response"]) {
  test(
    `9.6 managed Worker: ${scenario} after checkpoint`,
    options,
    async (t) => {
      await withWorker(t, async (f, runner) => {
        const { db, reviewer } = f;
        const { attempt } = f.row();
        let child;
        const finished = runner.run((cwd) => {
          child = spawn(process.execPath, ["-e", provider], {
            cwd,
            env: {},
            stdio: ["ignore", "ignore", "ignore", "ipc"],
          });
          return child;
        });
        try {
          assert.equal((await once(child, "message"))[0], "written");
          const saved = runner.write("collect_changes", { final: false });
          const detail = { detail: "follow-up" };
          assert.throws(() => runner.handover(), /inspection/);
          await assert.rejects(
            runner.run(() => assert.fail("second charge")),
            /inspection/,
          );
          const previous = runner.write;
          if (scenario === "lost response") {
            child.send("silent");
            assert.equal((await finished).code, 0);
          } else if (scenario === "handover") {
            child.send("finish");
            assert.equal((await finished).code, 0);
            const follow = runner.handover();
            assert.throws(
              () => previous("update_progress", detail),
              /Inactive|closed|not open/,
            );
            follow("update_progress", detail);
            assert.equal(
              db.one("SELECT progress FROM attempts").progress,
              detail.detail,
            );
          } else {
            if (scenario === "expired")
              db.run("UPDATE pilot_worker SET expires=0");
            else revoke(db);
            for (const [op, args] of [
              ["update_progress", detail],
              ["collect_changes", { final: true }],
              ["fail_task", { summary: "late", evidence: "late" }],
            ])
              assert.throws(() => previous(op, args), /Inactive Worker lease/);
            assert.throws(() => runner.handover(), /inspection/);
            assert.equal((await finished).signal, "SIGKILL");
          }
          const status = f.open(f.root).one("SELECT * FROM pilot_worker");
          if (scenario !== "handover") {
            const resumed = recovery(f.open(f.root), reviewer);
            assert.equal(resumed.state, "unknown");
            assert.equal(resumed.reviewer, reviewer);
            assert.equal(resumed.checkpoint.digest, saved.digest);
            assert.equal(resumed.worker.stopped, status.stopped);
            assert.equal(resumed.worker.responded, null);
            assert.match(resumed.action, /Keep the reservation/);
            assert.equal(resumed.send.state, "received");
          }
          assert(status.reserved && status.stopped >= status.reserved);
          assert.equal(status.responded !== null, scenario === "handover");
          await assert.rejects(
            runner.run(() => assert.fail("second charge")),
            /inspection/,
          );
          assert.equal(f.count("submissions"), 1);
          const inspected = db.workspaces.inspect(reviewer, attempt, true);
          assert.equal(inspected.submission.digest, saved.digest);
          assert.match(inspected.changes[0].content, /checkpoint/);
          assert.equal(f.count("messages"), 0);
        } finally {
          if (child?.exitCode === null && child.signalCode === null)
            child.kill("SIGKILL");
          await finished;
        }
      });
    },
  );
}
test(
  "9.6 revocation before launch leaves no reservation",
  options,
  async (t) => {
    await withWorker(t, async ({ db }, runner) => {
      revoke(db);
      await assert.rejects(
        runner.run(() => assert.fail("revoked launch")),
        /inspection/,
      );
      assert.equal(db.one("SELECT reserved FROM pilot_worker").reserved, null);
    });
  },
);

test(
  "9.6 closing the controller invalidates a deferred launch and handover",
  options,
  async (t) => {
    await withWorker(t, async ({ db }, runner) => {
      runner.close();
      await assert.rejects(
        runner.run(() => assert.fail("closed launch")),
        /inspection/,
      );
      assert.throws(() => runner.handover(), /inspection/);
      assert.equal(db.one("SELECT reserved FROM pilot_worker").reserved, null);
    });
  },
);

test(
  "9.7 reviewer polling distinguishes a lost assignment from a confirmed Worker failure",
  options,
  async (t) => {
    const f = setup(t);
    await f.start({}, "reserving-after");
    const { attempt } = f.row();
    const { db, reviewer, worker } = f;
    const poll = () => recovery(db, reviewer);
    const lost = poll();
    assert.equal(lost.state, "unknown");
    assert.equal(lost.send.state, "sending");
    assert.match(lost.action, /Do not resend/);
    assert.throws(() => recovery(db, worker), /role/);
    db.claim(worker, attempt);
    const { messageId } = db.finish(
      worker,
      attempt,
      "failed",
      "Stopped",
      "No files",
    );
    const before = db.inbox(reviewer);
    const status = poll();
    assert.equal(status.state, "failed");
    assert.equal(status.report.id, messageId);
    assert.match(status.action, /inbox/);
    assert.deepEqual(poll(), status);
    assert.deepEqual(db.inbox(reviewer), before);
    assert.equal(f.count("deliveries"), 1);
    db.acknowledge(reviewer, messageId, "escalate", "Inspect");
    assert.equal(poll().report.decision, "escalate");
    db.workspaces.cleanup(reviewer, { attemptId: attempt }, true);
    integrity(db);
  },
);
