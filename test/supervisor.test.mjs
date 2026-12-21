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
import { deliverDesktop } from "../dist/desktop-delivery.js";
import { git } from "../dist/workspace-files.js";
import { connect } from "../scripts/acp-fixture.mjs";
import { integrity } from "../scripts/concurrency/fixture.mjs";
import { hours } from "../scripts/hours-fixture.mjs";
import { grant, request, revoke } from "../scripts/implementation-channel.mjs";
import { ImplementationBoard } from "../scripts/implementation-review.mjs";
import { authorize } from "../scripts/implementation-supervisor.mjs";
import { fixture, workerClient } from "../scripts/research-fixture.mjs";
import { simulatedQueue } from "../scripts/research-reconcile.mjs";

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

function setup(t) {
  const children = [];
  t.after(async () => {
    for (const { child, exited } of children) {
      if (child.exitCode === null && child.signalCode === null)
        child.kill("SIGKILL");
      await exited;
    }
    queue.close();
    // Failure cleanup for integration checkouts created by the MCP server
    // outside the supervisor's private TMPDIR.
    for (const { location } of db.all(
      "SELECT location FROM integrations WHERE retired IS NULL",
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
  const key = authorize(db, reviewer, id, worker);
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
