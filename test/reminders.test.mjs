import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { defaultPath } from "../dist/database.js";
import { dispatch, reminder } from "../dist/dispatcher.js";
import { Store } from "../dist/store.js";
import { activate, install, releaseDir } from "../scripts/installation.mjs";
import { boardPath } from "../scripts/board.mjs";

function fixture(t) {
  const project = mkdtempSync(join(tmpdir(), "coordinator reminders-"));
  const path = join(project, "trial.sqlite");
  const owner = randomUUID(),
    team = randomUUID(),
    worker = randomUUID();
  let now = 1000;
  const db = new Store(path, () => now);
  t.after(() => {
    db.db.close();
    rmSync(project, { recursive: true, force: true });
  });
  db.register(owner, undefined, "Owner");
  const objective = db.delegate(
    owner,
    "Review",
    "local",
    "proof",
    team,
    "Team",
  );
  db.claim(team, objective.attemptId);
  const { taskId } = db.create(team, "Greeting", "Check view");
  const { attemptId } = db.assign(team, taskId, worker, "Alice");
  db.claim(worker, attemptId);
  const { messageId } = db.finish(
    worker,
    attemptId,
    "completed",
    "Private report",
    "1 passed",
  );
  return {
    path,
    owner,
    team,
    worker,
    db,
    messageId,
    project,
    pending: (reviewer) =>
      db
        .board(reviewer)
        .deliveries.filter(
          (row) => row.recipient === reviewer && row.state !== "acknowledged",
        ),
    advance: (ms) => {
      now += ms;
    },
  };
}

test("retired polling commands fail before opening a board", (t) => {
  const { project, team, worker } = fixture(t);
  const file = join(project, "unused.sqlite");
  for (const args of [
    ["dispatch", team, "--once"],
    ["dispatch-team", team, worker],
  ]) {
    const child = spawnSync(process.execPath, ["dist/cli.mjs", ...args], {
      env: {
        COORDINATOR_DB: file,
        COORDINATOR_WORKSPACE_ROOT: project,
        PATH: project,
      },
      encoding: "utf8",
      timeout: 5000,
    });
    assert.equal(child.status, 1, child.stderr);
    assert(!existsSync(file));
  }
  assert.equal(boardPath, defaultPath);
});

test("delivery grants require a registered reviewer, an existing board and an explicit stop", (t) => {
  const { project, path, owner, team, worker, db } = fixture(t);
  const build = install("dist", project);
  activate(build, process.execPath, project);
  const env = {
    NODE_ENV: "production",
    COORDINATOR_BUILD: build,
    COORDINATOR_PROJECT_ROOT: project,
    HOME: project,
    PATH: project,
  };
  function invoke(board, ...args) {
    const child = spawnSync(
      process.execPath,
      [join(releaseDir(build, project), "cli.mjs"), "delivery", ...args],
      {
        cwd: project,
        env: { ...env, COORDINATOR_DB: board },
        encoding: "utf8",
        timeout: 5000,
      },
    );
    if (child.status !== 0) throw Error(child.stderr || "Command refused");
    return JSON.parse(child.stdout);
  }
  const missing = join(project, "unknown.sqlite");
  assert.throws(() => invoke(missing, "allow", team, "--inbox"));
  assert(!existsSync(missing));
  for (const who of [randomUUID(), worker])
    assert.throws(() => invoke(path, "allow", who, "--inbox"));
  assert.throws(() => invoke(path, "allow", team, "--inbox", worker));
  assert.throws(() => invoke(path, "allow", team, "--research", worker));
  for (const who of [owner, team]) {
    const scope = invoke(path, "allow", who, "--inbox");
    assert.equal(scope.reviewer, who);
    assert.equal(scope.mode, "inbox");
    assert.deepEqual(scope.workers, []);
    assert.throws(() => invoke(path, "allow", who, "--inbox"));
  }
  assert.equal(invoke(path, "off", team).active, false);
  assert.throws(() => invoke(path, "allow", owner, "--inbox"));
  assert.equal(invoke(path, "off", owner).active, false);
  assert.equal(db.one("SELECT tries FROM deliveries").tries, 0);
});

test("a sender exits after queueing, a replacement waits for lease expiry and duplicate reminders yield one decision", async (t) => {
  const { db, path, team, messageId, advance, pending } = fixture(t);
  // Commit a real lease, simulate an accepted queue call, then exit before recording its result.
  const child = spawnSync(
    process.execPath,
    [
      "--input-type=module",
      "-e",
      `
    import { writeSync } from "node:fs";
    import { Store } from "./dist/store.js";
    import { dispatch, reminder } from "./dist/dispatcher.js";
    await dispatch(new Store(process.env.COORDINATOR_DB,()=>1000),process.argv[1],async id=>{
      writeSync(1, JSON.stringify([id,reminder]));
      process.exit(17);
    })
  `,
      team,
    ],
    { env: { COORDINATOR_DB: path }, encoding: "utf8", timeout: 10000 },
  );
  assert.equal(child.status, 17, child.stderr);
  const queued = [JSON.parse(child.stdout)];
  assert.equal(pending(team)[0].state, "leased");
  const send = async (id) => {
    queued.push([id, reminder]);
  };
  advance(29999);
  assert.equal((await dispatch(db, team, send)).count, 0);
  advance(1);
  assert.equal((await dispatch(db, team, send)).count, 1);
  assert.deepEqual(queued, [
    [team, "Check your Coordinator inbox."],
    [team, "Check your Coordinator inbox."],
  ]);
  const reopened = new Store(path);
  try {
    assert.equal(reopened.inbox(team)[0].evidence, "1 passed");
    const expected = reopened.acknowledge(team, messageId, "accept", "Checked");
    assert.deepEqual(
      db.acknowledge(team, messageId, "accept", "Checked"),
      expected,
    );
    assert.throws(
      () => db.acknowledge(team, messageId, "requeue", "Different"),
      /Already/,
    );
    assert.equal(reopened.inbox(team).length, 0);
    assert.equal(
      reopened.board(team).events.filter((e) => e.kind === "accept").length,
      1,
    );
    assert.equal(pending(team).length, 0);
  } finally {
    reopened.db.close();
  }
});

test("offline CLI failures survive restarts, surface in status, and allow one scoped retry", async (t) => {
  const { db, path, team, owner, messageId, pending, advance } = fixture(t);
  // An empty PATH makes a real CLI invocation fail without contacting Desktop.
  for (let attempt = 1; attempt <= 3; attempt++) {
    const child = spawnSync(
      process.execPath,
      [
        "--input-type=module",
        "-e",
        `
        import { Store } from "./dist/store.js";
        import { pollInbox } from "./dist/dispatcher.js";
        const db=new Store(process.env.COORDINATOR_DB);
        const result=await pollInbox(db,process.argv[1]);
        db.db.close();
        if(result.error)process.exitCode=1;
      `,
        team,
      ],
      {
        env: { COORDINATOR_DB: path, PATH: join(path, "no-programs") },
        encoding: "utf8",
        timeout: 10000,
      },
    );
    assert.equal(child.status, 1, child.stderr);
    const delivery = pending(team)[0];
    assert.equal(delivery.tries, attempt);
    assert.match(delivery.last_error, /EXECUTABLE_MISSING/);
    assert.equal(delivery.state, attempt === 3 ? "needs_attention" : "pending");
    if (attempt < 3)
      db.run("UPDATE deliveries SET next_at=0 WHERE message_id=?", messageId);
  }
  assert.deepEqual(pending(owner), []);
  assert.throws(() => db.retry(owner, messageId), /No failed/);
  const reopened = new Store(path, db.now);
  try {
    assert.equal(reopened.inbox(team)[0].id, messageId);
    reopened.retry(team, messageId);
    assert.throws(() => db.retry(team, messageId), /No failed/);
    const reset = pending(team)[0];
    assert.equal(reset.tries, 0);
    assert.equal(reset.last_error, null);
    assert.equal(reset.state, "pending");
    const targets = [];
    for (const wait of [0, 120000, 300000, 900000]) {
      advance(wait);
      await dispatch(reopened, team, async (id) => {
        targets.push(id);
      });
    }
    assert.deepEqual(targets, [team, team, team]);
    assert.equal(pending(team)[0].state, "needs_attention");
    reopened.acknowledge(team, messageId, "accept", "Verified after reopening");
    assert.deepEqual(pending(team), []);
    assert.throws(() => db.retry(team, messageId), /No failed/);
  } finally {
    reopened.db.close();
  }
});
