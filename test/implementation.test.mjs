import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { z } from "zod";
import { pollDesktop } from "../dist/desktop-delivery.js";
import { dispatch } from "../dist/dispatcher.js";
import { digest, git } from "../dist/workspace-files.js";
import { connect } from "../scripts/acp-fixture.mjs";
import { hours, independentCheck } from "../scripts/hours-fixture.mjs";
import {
  allowApplication,
  grant,
  request,
  revoke,
} from "../scripts/implementation-channel.mjs";
import { ImplementationBoard } from "../scripts/implementation-review.mjs";
import { fixture, workerClient } from "../scripts/research-fixture.mjs";

const denied = { state: "unavailable" },
  attention = { state: "needs_attention" };
const read = (root, file = "duration.mjs") =>
  readFileSync(join(root, file), "utf8");

function setup(t, pair, shared) {
  // Failure-path teardown only. The passing replay uses product retirement.
  const boards = [];
  t.after(() => {
    for (const board of boards) board.db.close();
    for (const { location } of db.all(
      "SELECT location FROM workspaces UNION SELECT location FROM integrations",
    ))
      if (location && existsSync(location))
        rmSync(location, { recursive: true, force: true });
  });
  const f = fixture(t);
  const { root, scope, objective } = shared ?? hours(f.dir, pair);
  const db = f.open(root);
  db.register(f.reviewer, undefined, "Coordinator");
  const key = randomUUID(),
    id = randomUUID();
  grant(db, f.reviewer, key, scope);
  const envelope = { version: 1, kind: "implementation", id };
  const submit = { ...envelope, op: "submit", objective, ...scope };
  const status = { ...envelope, op: "status" };
  const ask = (msg = status, lost = false) => request(f.path, key, msg, lost);
  const board = (actor = f.reviewer, dir = root) => {
    const connection = new ImplementationBoard(f.path, dir, actor);
    boards.push(connection);
    return connection;
  };
  const env = {
    PATH: process.env.PATH,
    COORDINATOR_DB: f.path,
    COORDINATOR_WORKSPACE_ROOT: root,
    CODEX_THREAD_ID: f.reviewer,
  };
  const command = (...args) =>
    JSON.parse(
      execFileSync(
        process.execPath,
        ["scripts/implementation-review.mjs", ...args],
        { env, encoding: "utf8" },
      ),
    );
  return {
    ...f,
    db,
    root,
    scope,
    objective,
    id,
    submit,
    status,
    ask,
    board,
    command,
    env,
    original: read(root),
  };
}

test("a separately granted implementation survives a lost submission reply", (t) => {
  const f = setup(t);
  const { db, submit, status, ask, board } = f;
  assert.deepEqual(ask(), denied);
  for (const change of [
    { reviewer: f.reviewer },
    { worker: f.worker },
    { requester: randomUUID() },
    { grant: true },
    { version: 2 },
    { kind: "catalog" },
    { repository: "other" },
    { base: "b".repeat(40) },
    { paths: ["duration.test.mjs"] },
    { paths: ["../duration.mjs"] },
    { check: ["node", "--test", "other.test.mjs"] },
    { application: "elsewhere" },
    { allow_apply: true },
    { objective: " " },
    { op: "apply" },
  ])
    assert.deepEqual(ask({ ...submit, ...change }), denied);
  assert.equal(
    db.one("SELECT request FROM implementation_grant").request,
    null,
  );
  ask(submit, true);
  assert.deepEqual(ask(submit), { state: "submitted" });
  assert.deepEqual(ask({ ...submit, objective: "Different" }), denied);
  assert.deepEqual(ask({ ...submit, id: randomUUID() }), denied);
  assert.deepEqual(request(f.path, randomUUID(), status), denied);
  assert.deepEqual(request(f.path, randomUUID(), submit), denied);
  assert.throws(() => board(randomUUID()).pending(), /inspection/);
  assert.throws(() => board(f.reviewer, f.dir).pending(), /inspection/);
  assert.deepEqual(f.command("pending"), submit);
  assert.equal(db.all("SELECT * FROM tasks").length, 0);
});

function assign(f) {
  f.ask(f.submit, true);
  assert.deepEqual(f.ask(f.submit), { state: "submitted" });
  const pending = f.command("pending");
  assert.deepEqual(pending, f.submit);
  const { id } = z.object({ id: z.uuid() }).parse(pending);
  // A separate Coordinator process commits allocation. Discard its answer.
  execFileSync(
    process.execPath,
    ["scripts/implementation-review.mjs", "assign", id, f.worker],
    { env: f.env, stdio: "ignore" },
  );
  const ref = f.board().assignRequest(id, f.worker);
  assert.deepEqual(
    {
      ...f.db.one(
        "SELECT task AS taskId,attempt AS attemptId FROM implementation_grant",
      ),
    },
    ref,
  );
  assert.throws(
    () => f.board().assignRequest(f.id, randomUUID()),
    /inspection/,
  );
  return ref;
}

async function candidate(t, broken = false, pair = false, shared) {
  const f = setup(t, pair, shared);
  const { db, reviewer, worker, clients, path, root, scope } = f;
  const lead = await connect(clients, path, reviewer, root);
  const { session } = await lead("register_session");
  assert.equal(session.role, "coordinator");
  const baseline = spawnSync(process.execPath, scope.check.slice(1), {
    cwd: root,
    env: { PATH: process.env.PATH },
    encoding: "utf8",
  });
  assert.equal(baseline.status, 1);
  assert.match(baseline.stdout, /pass 2/);
  assert.match(baseline.stdout, /fail 1/);
  const { attemptId } = assign(f);
  assert.deepEqual(f.ask(), { state: "in_progress" });
  const prompts = [];
  for (const store of [db, f.open(root)])
    await pollDesktop(
      store,
      { reviewer, worker, attempt: attemptId, reply: false },
      async (to, text) => prompts.push({ to, text }),
    );
  assert.deepEqual(prompts, [
    {
      to: worker,
      text: `Check your Coordinator assignment. Attempt ${attemptId}.`,
    },
  ]);
  const { call } = await workerClient(f);
  async function act(name, args) {
    const result = await call(name, args);
    assert.ok(!result.isError, result.content[0]?.text);
    return result.structuredContent;
  }
  const registration = await act("register_session");
  assert.equal(registration.session.role, "worker");
  const claim = await act("claim_task", {
    attemptId: Number(prompts[0].text.match(/(\d+)\.$/)[1]),
  });
  assert.equal(claim.reviewer, reviewer);
  assert.deepEqual(JSON.parse(claim.criteria), {
    objective: f.submit.objective,
    paths: scope.paths,
    check: scope.check,
  });
  assert.equal(claim.workspace.base, scope.base);
  assert.deepEqual(claim.workspace.paths, scope.paths);
  const dir = claim.workspace.directory;
  assert.notEqual(dir, root);
  let solution = read(dir)
    .replace("[sm]", "[smh]")
    .replace(
      'input.endsWith("m")',
      'input.endsWith("h") ? 3600 : input.endsWith("m")',
    );
  if (broken) solution = solution.replace("3600", "360");
  writeFileSync(join(dir, "duration.mjs"), solution);
  if (pair) writeFileSync(join(dir, "notes.txt"), "new\n");
  if (!broken)
    assert.match(
      execFileSync(process.execPath, scope.check.slice(1), {
        cwd: dir,
        env: { PATH: process.env.PATH },
        encoding: "utf8",
      }),
      /pass 3/,
    );
  await act("collect_changes", { attemptId, final: true });
  await act("complete_task", {
    attemptId,
    summary: "Private report",
    evidence: "Passed. All writers stopped.",
  });
  const reminders = [];
  await dispatch(db, reviewer, async (to) => reminders.push(to));
  assert.deepEqual(reminders, [reviewer]);
  const { messages } = await lead("get_inbox");
  assert.equal(messages.length, 1);
  const review = (decision = "accept") =>
    lead("review_result", {
      messageId: messages[0].id,
      decision,
      note: "Private decision",
    });
  const inspected = await lead("inspect_workspace", {
    attemptId,
    includeContents: true,
  });
  assert.deepEqual(inspected.changes, [
    { path: "duration.mjs", content: solution },
    ...(pair ? [{ path: "notes.txt", content: "new\n" }] : []),
  ]);
  const integration = await lead("prepare_integration", {
    attemptIds: [attemptId],
  });
  const { integrationId, digest: hash } = integration;
  assert.equal(hash, inspected.submission.digest);
  const publish = () => f.board().publish(f.id, integrationId, hash);
  const verify = () => f.board().check(f.id, integrationId);
  return {
    ...f,
    lead,
    attemptId,
    integrationId,
    hash,
    solution,
    dir,
    candidateDir: integration.directory,
    review,
    publish,
    verify,
  };
}

test("one accepted, verified application survives disconnect and workspace retirement", async (t) => {
  const f = await candidate(t);
  const {
    db,
    id,
    root,
    scope,
    ask,
    command,
    attemptId,
    integrationId,
    hash,
    lead,
    publish,
  } = f;
  const tests = git(root, "show", "HEAD:duration.test.mjs");
  assert.deepEqual(ask(), { state: "awaiting_review" });
  const verified = command("verify", id, String(integrationId));
  const proof = z
    .object({
      exitCode: z.literal(0),
      result: z.literal("passed"),
      cleanup: z.literal("confirmed"),
      candidate: z.string(),
      inputs: z.array(z.object({ attemptId: z.number(), digest: z.string() })),
    })
    .parse(JSON.parse(verified.verification));
  assert.equal(proof.candidate, hash);
  assert.deepEqual(proof.inputs, [{ attemptId, digest: hash }]);
  assert.throws(publish, /inspection/);
  await f.review();
  assert.deepEqual(ask(), { state: "awaiting_authorization" });
  assert.throws(publish, /inspection/);
  await assert.rejects(
    lead("apply_integration", { integrationId, digest: hash }),
    /permit/,
  );
  assert.equal(read(root), f.original);
  allowApplication(db);
  assert.deepEqual(ask(), { state: "awaiting_application" });
  assert.throws(
    () => f.board().publish(id, integrationId, "0".repeat(64)),
    /inspection/,
  );
  assert.equal(read(root), f.original);
  execFileSync(
    process.execPath,
    [
      "scripts/implementation-review.mjs",
      "apply",
      id,
      String(integrationId),
      hash,
    ],
    { env: f.env, stdio: "ignore" },
  );
  for (const ref of [{ attemptId }, { integrationId }])
    await lead("cleanup_workspace", { ...ref, writersStopped: true });
  assert(!existsSync(f.dir) && !existsSync(f.candidateDir));
  assert.equal(
    git(root, "worktree", "list", "--porcelain").match(/^worktree /gm).length,
    1,
  );
  const events = db.all("SELECT id,detail FROM events WHERE kind='applied'");
  assert.equal(events.length, 1);
  assert.equal(events[0].detail, `${integrationId} ${hash}`);
  const expected = {
    state: "applied",
    evidence: {
      base: scope.base,
      attemptId,
      integrationId,
      digest: hash,
      check: scope.check,
      result: "passed",
      receipt: events[0].id,
      file: { path: "duration.mjs", sha256: digest(f.solution) },
    },
  };
  assert.deepEqual(ask(), expected);
  assert.deepEqual(ask(f.submit), expected);
  assert.deepEqual(request(f.path, randomUUID(), f.status), denied);
  assert.throws(publish, /inspection/);
  assert.equal(read(root), f.solution);
  assert.equal(read(root, "duration.test.mjs"), tests);
  assert.match(
    execFileSync(process.execPath, scope.check.slice(1), {
      cwd: root,
      env: { PATH: process.env.PATH },
      encoding: "utf8",
    }),
    /pass 3/,
  );
  assert.equal(await independentCheck(root), 390);
  assert.deepEqual(
    db.all("SELECT role FROM sessions ORDER BY role").map((r) => r.role),
    ["coordinator", "worker"],
  );
  for (const table of [
    "tasks",
    "attempts",
    "messages",
    "workspaces",
    "integrations",
    "desktop_sends",
  ])
    assert.equal(db.all(`SELECT * FROM ${table}`).length, 1, table);
  assert.equal(db.one("SELECT state FROM desktop_sends").state, "received");
  assert.equal(db.one("SELECT state FROM deliveries").state, "acknowledged");
  assert.equal(db.one("PRAGMA integrity_check").integrity_check, "ok");
  assert.deepEqual(db.all("PRAGMA foreign_key_check"), []);
  writeFileSync(join(root, "duration.mjs"), "subsequent edit");
  assert.deepEqual(ask(), attention);
  assert.throws(publish, /inspection/);
  assert.equal(read(root), "subsequent edit");
});

test("failed allocation rolls back the task, assignment and worktree together", (t) => {
  const f = setup(t);
  f.ask(f.submit);
  f.db.db.exec(`CREATE TRIGGER fail_attach BEFORE INSERT ON workspaces
    BEGIN SELECT RAISE(ABORT,'stop allocation'); END`);
  assert.throws(
    () => f.board().assignRequest(f.id, f.worker),
    /stop allocation/,
  );
  assert.deepEqual(f.ask(), { state: "submitted" });
  for (const table of ["tasks", "attempts", "workspaces"])
    assert.equal(f.db.all(`SELECT * FROM ${table}`).length, 0);
  assert.equal(
    git(f.root, "worktree", "list", "--porcelain").match(/^worktree /gm).length,
    1,
  );
  f.db.db.exec("DROP TRIGGER fail_attach");
  const { attemptId } = assign(f);
  assert.equal(
    f.db.workspaces.inspect(f.reviewer, attemptId).base,
    f.scope.base,
  );
});

test("revocation stops delivery and a fresh Worker claim", async (t) => {
  const f = setup(t);
  const { attemptId } = assign(f);
  revoke(f.db);
  let sends = 0;
  await assert.rejects(
    pollDesktop(
      f.db,
      {
        worker: f.worker,
        reviewer: f.reviewer,
        attempt: attemptId,
        reply: false,
      },
      async () => {
        sends++;
      },
    ),
    /Inactive/,
  );
  assert.equal(sends, 0);
  assert.throws(() => f.db.claim(f.worker, attemptId), /Inactive/);
  assert.throws(() => f.board().assignRequest(f.id, f.worker), /inspection/);
  assert.deepEqual(f.ask(f.submit), attention);
  assert.equal(read(f.root), f.original);
});

test("no resend or replacement after a lost assignment send reply", async (t) => {
  const f = setup(t);
  const { attemptId } = assign(f);
  let sends = 0;
  for (const store of [f.db, f.open(f.root)])
    await pollDesktop(
      store,
      {
        worker: f.worker,
        reviewer: f.reviewer,
        attempt: attemptId,
        reply: false,
      },
      async () => {
        sends++;
        throw Error("lost reply");
      },
    );
  assert.equal(sends, 1);
  assert.deepEqual(f.ask(), attention);
  assert.deepEqual(f.ask(f.submit), attention);
  assert.equal(f.db.one("SELECT state FROM desktop_sends").state, "uncertain");
  assert.equal(f.db.all("SELECT * FROM attempts").length, 1);
});

for (const fault of [
  "requeue",
  "revoked",
  "stale",
  "superseded",
  "before",
  "after",
]) {
  test(`publication checks the original decision, source and receipt across ${fault}`, async (t) => {
    const f = await candidate(t);
    const { db, root, ask, publish, integrationId, hash, review, verify } = f;
    allowApplication(db);
    const first = await verify();
    assert.throws(publish, /inspection/);
    await review(fault === "requeue" ? "requeue" : "accept");
    if (fault === "requeue") {
      assert.throws(
        () => f.board().assignRequest(f.id, f.worker),
        /inspection/,
      );
    } else if (fault === "revoked") {
      revoke(db);
      assert.throws(() => allowApplication(db), /inspection/);
    } else if (fault === "stale") {
      git(
        root,
        "-c",
        "user.name=Trial",
        "-c",
        "user.email=trial@example.invalid",
        "-c",
        "commit.gpgsign=false",
        "commit",
        "--allow-empty",
        "-qm",
        "Moved HEAD",
      );
    } else if (fault === "superseded") {
      await verify();
      db.run(
        "UPDATE integrations SET verification=? WHERE id=?",
        first.verification,
        integrationId,
      );
      assert.equal(db.workspaces.verified(integrationId), false);
    } else {
      // Stage 8.9 fault injection kills the actual publisher on either side
      // of COMMIT. The earlier intent is a separate autocommitted statement.
      const child = spawnSync(
        process.execPath,
        [
          "--input-type=module",
          "-e",
          `
        import {installFault} from "./scripts/concurrency/faults.mjs";
        import {ImplementationBoard} from "./scripts/implementation-review.mjs";
        const {COORDINATOR_DB,COORDINATOR_WORKSPACE_ROOT,CODEX_THREAD_ID}=process.env;
        const board=new ImplementationBoard(COORDINATOR_DB,COORDINATOR_WORKSPACE_ROOT,CODEX_THREAD_ID);
        installFault(board,{fault:process.argv[1]});
        board.publish(process.argv[2],Number(process.argv[3]),process.argv[4]);
      `,
          fault,
          f.id,
          String(integrationId),
          hash,
        ],
        { env: f.env, encoding: "utf8" },
      );
      assert.equal(child.signal, "SIGKILL", child.stderr);
      assert.equal(read(root), f.solution);
      assert.equal(db.one("SELECT permit FROM implementation_grant").permit, 0);
    }
    if (fault === "before" || fault === "after") {
      const recovered = f.command("recovery");
      assert.equal(recovered.state, fault === "after" ? "applied" : "unknown");
      assert.equal(recovered.destinationHeld, true);
      assert.equal(recovered.files[0].match, "reviewed");
    }
    if (fault === "after") {
      assert.equal(ask().state, "applied");
      assert.equal(
        db.all("SELECT * FROM events WHERE kind='applied'").length,
        1,
      );
      db.run("UPDATE implementation_grant SET receipt=NULL");
    } else {
      assert.equal(
        db.all("SELECT * FROM events WHERE kind='applied'").length,
        0,
      );
      assert.equal(db.one("SELECT applied FROM integrations").applied, null);
      if (fault !== "before") assert.equal(read(root), f.original);
    }
    const before = read(root);
    assert.deepEqual(ask(), attention);
    assert.deepEqual(ask(f.submit), attention);
    assert.throws(
      publish,
      fault === "stale" ? /Destination moved/ : /inspection/,
    );
    assert.equal(read(root), before);
    if (fault === "before") {
      // Even restoring the exact baseline must not silently clear the hold.
      writeFileSync(join(root, "duration.mjs"), f.original);
      assert.throws(publish, /inspection/);
      assert.throws(
        () => db.workspaces.apply(f.reviewer, integrationId, hash),
        /permit/,
      );
      assert.deepEqual(ask(), attention);
      assert.equal(read(root), f.original);
    }
  });
}

test("acceptance alone cannot override a failed approved check", async (t) => {
  const f = await candidate(t, true);
  allowApplication(f.db);
  await assert.rejects(f.verify);
  assert.equal(
    f.db.one("SELECT count(*) n FROM events WHERE kind='verification_failed'")
      .n,
    1,
  );
  await f.review();
  assert.deepEqual(f.ask(), attention);
  assert.throws(f.publish, /inspection/);
  assert.equal(read(f.root), f.original);
});

test("portable Worker discovery uses list-tools and leaves the attempt unclaimed", (t) => {
  const f = setup(t);
  const { attemptId } = assign(f);
  const run = (name) =>
    spawnSync(process.execPath, ["scripts/call.mjs", "--worker", name], {
      env: { ...f.env, COORDINATOR_CANDIDATE: "1", CODEX_THREAD_ID: f.worker },
      encoding: "utf8",
    });
  const call = (name) => {
    const result = run(name);
    assert.equal(result.status, 0, result.stderr);
    return JSON.parse(result.stdout);
  };
  call("register_session");
  const wrong = run("list");
  assert.equal(wrong.status, 1);
  assert.match(wrong.stdout, /Unavailable on Worker connection/);
  const names = z.array(z.string()).parse(call("list-tools"));
  assert(names.includes("claim_task") && names.includes("collect_changes"));
  assert(!names.includes("review_result"));
  call("get_server_info");
  assert.equal(
    f.db.one("SELECT started_at FROM attempts WHERE id=?", attemptId)
      .started_at,
    null,
  );
});

test("9.7 a killed two-file publisher leaves a reviewer hold across boards", async (t) => {
  const f = await candidate(t, false, true);
  const other = await candidate(t, false, true, f);
  for (const board of [f, other]) {
    allowApplication(board.db);
    await board.verify();
    await board.review();
  }
  const child = spawnSync(
    process.execPath,
    [
      "--input-type=module",
      "-e",
      `
    import fs from "node:fs";
    import {syncBuiltinESMExports} from "node:module";
    import {join} from "node:path";
    import {ImplementationBoard} from "./scripts/implementation-review.mjs";
    const {COORDINATOR_DB:path,COORDINATOR_WORKSPACE_ROOT:root,CODEX_THREAD_ID:reviewer}=process.env;
    const board=new ImplementationBoard(path,root,reviewer);
    const write=fs.writeFileSync;
    fs.writeFileSync=(file,...args)=>{
      const result=write(file,...args);
      if(file===join(root,"duration.mjs")) process.kill(process.pid,"SIGKILL");
      return result;
    };
    syncBuiltinESMExports();
    board.publish(process.argv[1], Number(process.argv[2]), process.argv[3]);
  `,
      f.id,
      String(f.integrationId),
      f.hash,
    ],
    { env: f.env, encoding: "utf8" },
  );
  assert.equal(child.signal, "SIGKILL", child.stderr);
  const status = f.command("recovery");
  assert.equal(status.state, "mixed");
  assert.equal(status.destinationHeld, true);
  assert.deepEqual(f.command("pending"), { recovery: status });
  assert.equal(status.reviewer, f.reviewer);
  assert.equal(status.receipt, null);
  assert.equal(status.digest, f.hash);
  assert.match(status.action, /Do not replay/);
  assert.deepEqual(
    status.files.map((file) => file.match),
    ["reviewed", "baseline"],
  );
  assert.equal(status.files[0].observed, digest(f.solution));
  assert.equal(status.files[1].observed, digest("old\n"));
  assert.equal(status.files[1].expected, digest("new\n"));
  assert.deepEqual(f.ask(), attention);
  assert.throws(f.publish, /inspection/);
  assert.deepEqual(f.command("recovery"), status);
  assert.throws(() => f.board(other.reviewer).recovery());
  // Remove the content mismatch as a reason to refuse the second publisher.
  writeFileSync(join(f.root, "duration.mjs"), f.original);
  assert.equal(f.command("recovery").state, "unknown");
  assert.match(other.command("recovery").action, /destination hold/);
  assert.throws(other.publish, /EEXIST/);
  for (const board of [f, other]) {
    assert.equal(
      board.db.all("SELECT * FROM events WHERE kind='applied'").length,
      0,
    );
    assert.equal(
      board.db.one("SELECT applied FROM integrations").applied,
      null,
    );
  }
  assert.equal(read(f.root), f.original);
  assert.equal(read(f.root, "notes.txt"), "old\n");
});

test("9.7 a complete two-file receipt must still match both files", async (t) => {
  const f = await candidate(t, false, true);
  allowApplication(f.db);
  await f.verify();
  await f.review();
  f.publish();
  const status = f.command("recovery");
  assert.equal(status.state, "applied");
  assert.equal(status.destinationHeld, false);
  assert.deepEqual(
    status.files.map((file) => file.match),
    ["reviewed", "reviewed"],
  );
  assert.equal(f.ask().evidence.receipt, status.receipt);
  writeFileSync(join(f.root, "notes.txt"), "unrelated");
  assert.deepEqual(f.ask(), attention);
  const changed = f.command("recovery");
  assert.equal(changed.state, "mixed");
  assert.equal(changed.files[1].match, "other");
  assert.throws(f.publish, /inspection/);
  assert.equal(read(f.root, "notes.txt"), "unrelated");
});
