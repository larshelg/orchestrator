import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import {
  existsSync,
  mkdtempSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { z } from "zod";
import { defaultPath } from "../dist/database.js";
import { dispatch, reminder } from "../dist/dispatcher.js";
import { Store } from "../dist/store.js";
import { activate, install, releaseDir } from "../scripts/installation.mjs";
import { boardPath, manage } from "../scripts/reminders.mjs";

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
  const jobs = new Map();
  const system = {
    domain: "gui/501",
    print(target) {
      return jobs.get(target) ?? null;
    },
    bootstrap(domain, job) {
      const target = `${domain}/${job.Label}`;
      assert.equal(jobs.has(target), false);
      jobs.set(
        target,
        `state = running\npid = 42\n${job.ProgramArguments.join("\n")}`,
      );
    },
    stop(target) {
      assert.ok(jobs.delete(target));
    },
    codex: () => "/test tools/bin/codex",
  };
  return {
    path,
    owner,
    team,
    worker,
    db,
    messageId,
    project,
    jobs,
    system,
    run: (...args) => manage(args, path, project, system),
    advance: (ms) => {
      now += ms;
    },
  };
}

test("session jobs use the selected CLI and isolate reviewers, databases and shutdown", (t) => {
  const { db, project, owner, team, run, jobs, path, system } = fixture(t);
  assert.equal(boardPath, defaultPath);
  const build = install("dist", project);
  activate(build, process.execPath, project, true);
  const initial = db.board(owner);
  const launch = t.mock.method(system, "bootstrap");
  const first = run("start", team);
  assert.equal(first.job.build, build);
  assert.equal(first.job.pid, 42);
  assert.equal(first.deliveries.length, 1);
  assert.equal(first.role, "orchestrator");
  assert.deepEqual(run("start", team), first);
  assert.equal(run("status", owner).job.loaded, false);
  const second = run("start", owner);
  assert.equal(second.deliveries.length, 0);
  assert.notEqual(first.target, second.target);
  assert.equal(jobs.size, 2);
  assert.equal(launch.mock.callCount(), 2);
  const job = z
    .looseObject({
      ProgramArguments: z.array(z.string()),
      KeepAlive: z.boolean(),
      EnvironmentVariables: z.record(z.string(), z.string()),
    })
    .parse(launch.mock.calls[0].arguments[1]);
  assert.deepEqual(job.ProgramArguments, [
    process.execPath,
    join(releaseDir(build, project), "cli.mjs"),
    "dispatch",
    team,
  ]);
  assert.equal(job.KeepAlive, true);
  assert.equal(job.EnvironmentVariables.COORDINATOR_DB, path);
  assert.equal(job.EnvironmentVariables.COORDINATOR_WORKSPACE_ROOT, undefined);
  assert.equal(job.EnvironmentVariables.CODEX_THREAD_ID, undefined);
  assert.doesNotMatch(JSON.stringify(job), /Private report/);
  assert.deepEqual(db.board(owner), initial);
  // macOS can still report the job as terminating just after bootout.
  const originalStop = system.stop;
  const originalPrint = system.print;
  let terminating = false;
  system.stop = (target) => {
    originalStop(target);
    terminating = true;
  };
  system.print = (target) => {
    if (!terminating) return originalPrint(target);
    terminating = false;
    return "state = SIGTERMed";
  };
  assert.equal(run("stop", owner).job.loaded, false);
  system.stop = originalStop;
  system.print = originalPrint;
  assert.equal(run("stop", owner).job.loaded, false);
  assert.equal(run("status", team).job.loaded, true);
  const otherPath = join(project, "other.sqlite");
  const other = new Store(otherPath);
  other.register(team, undefined, "Other");
  other.db.close();
  assert.equal(
    manage(["status", team], otherPath, project, system).job.loaded,
    false,
  );
  renameSync(path, join(project, "moved.sqlite"));
  assert.equal(run("stop", team).job.loaded, false);
  assert.equal(jobs.size, 0);
  assert.equal(existsSync(path), false);
});

test("startup rejects missing, unverified or incompatible boards and invalid recipients", (t) => {
  const { project, db, team, worker, run, jobs, system } = fixture(t);
  assert.throws(() => run("start"), /Usage/);
  assert.throws(() => run("start", "whole board"), /Usage/);
  assert.throws(() => run("start", worker), /registered/);
  assert.throws(() => run("start", randomUUID()), /registered/);
  assert.throws(() => run("start", team), /verified project release/);
  const missing = join(project, "missing.sqlite");
  assert.throws(() => manage(["start", team], missing, project, system));
  assert.equal(existsSync(missing), false);
  const build = install("dist", project);
  activate(build, process.execPath, project);
  db.db.exec("PRAGMA user_version=7");
  assert.equal(run("status", team).schema, 7);
  assert.throws(() => run("start", team), /schemas differ/);
  assert.equal(db.one("PRAGMA user_version").user_version, 7);
  db.db.exec("PRAGMA user_version=8");
  assert.equal(run("status", team).schema, 8);
  assert.throws(() => run("start", team), /schemas differ/);
  assert.equal(db.one("PRAGMA user_version").user_version, 8);
  db.db.exec("PRAGMA user_version=9");
  assert.throws(() => run("start", team), /schemas differ/);
  db.db.exec("PRAGMA user_version=10");
  assert.throws(() => run("start", team), /schemas differ/);
  db.db.exec("PRAGMA user_version=11");
  assert.throws(() => run("start", team), /schemas differ/);
  db.db.exec("PRAGMA user_version=12");
  assert.throws(() => run("start", team), /schemas differ/);
  db.db.exec("PRAGMA user_version=13");
  assert.throws(() => run("start", team), /schemas differ/);
  db.db.exec("PRAGMA user_version=14");
  assert.throws(() => run("start", team), /schemas differ/);
  db.db.exec("PRAGMA user_version=15");
  assert.throws(() => run("start", team), /schemas differ/);
  db.db.exec("PRAGMA user_version=16");
  writeFileSync(join(releaseDir(build, project), "cli.mjs"), "changed");
  assert.throws(() => run("start", team), /contents/);
  db.db.exec("PRAGMA user_version=6");
  assert.throws(() => run("status", team), /schema/);
  assert.throws(() => run("start", team), /schema/);
  assert.equal(db.one("PRAGMA user_version").user_version, 6);
  assert.equal(jobs.size, 0);
});

test("a dispatcher exits after queueing, a replacement waits for lease expiry and duplicate reminders yield one decision", async (t) => {
  const { db, path, team, messageId, advance, run } = fixture(t);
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
  assert.equal(run("status", team).deliveries[0].state, "leased");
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
    assert.equal(run("status", team).deliveries.length, 0);
  } finally {
    reopened.db.close();
  }
});

test("offline CLI failures survive restarts, surface in status, and allow one scoped retry", async (t) => {
  const { db, path, team, owner, messageId, run, advance } = fixture(t);
  // An empty PATH makes a real CLI invocation fail without contacting Desktop.
  for (let attempt = 1; attempt <= 3; attempt++) {
    const child = spawnSync(
      process.execPath,
      ["dist/cli.mjs", "dispatch", team, "--once"],
      {
        env: { COORDINATOR_DB: path, PATH: join(path, "no-programs") },
        encoding: "utf8",
        timeout: 10000,
      },
    );
    assert.equal(child.status, 1, child.stderr);
    const delivery = run("status", team).deliveries[0];
    assert.equal(delivery.tries, attempt);
    assert.match(delivery.last_error, /EXECUTABLE_MISSING/);
    assert.equal(delivery.state, attempt === 3 ? "needs_attention" : "pending");
    if (attempt < 3)
      db.run("UPDATE deliveries SET next_at=0 WHERE message_id=?", messageId);
  }
  assert.deepEqual(run("status", owner).deliveries, []);
  assert.throws(() => db.retry(owner, messageId), /No failed/);
  const reopened = new Store(path, db.now);
  try {
    assert.equal(reopened.inbox(team)[0].id, messageId);
    reopened.retry(team, messageId);
    assert.throws(() => db.retry(team, messageId), /No failed/);
    const reset = run("status", team).deliveries[0];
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
    assert.equal(run("status", team).deliveries[0].state, "needs_attention");
    reopened.acknowledge(team, messageId, "accept", "Verified after reopening");
    assert.deepEqual(run("status", team).deliveries, []);
    assert.throws(() => db.retry(team, messageId), /No failed/);
  } finally {
    reopened.db.close();
  }
});
