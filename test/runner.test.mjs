import { dropOperational } from "../scripts/upgrade-fixture.mjs";
import {
  fixtureApproval,
  dropProviderBudgets,
} from "../scripts/acp-fixture.mjs";
import assert from "node:assert/strict";
import { test } from "node:test";
import { randomUUID, createHash } from "node:crypto";
import {
  appendFileSync,
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { AcpRuns, models } from "../dist/acp-runs.js";
import { Store } from "../dist/store.js";
import { probeOpenCode } from "../dist/opencode.js";
import {
  activate,
  checkRelease,
  install,
  pinned,
  releaseDir,
} from "../scripts/installation.mjs";

function folder(t) {
  const dir = mkdtempSync(join(tmpdir(), "coordinator-runner-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

test("release verification covers the runner and still accepts the legacy five-file digest", (t) => {
  const project = folder(t);
  const build = install("dist", project);
  const dir = releaseDir(build, project);
  checkRelease(dir, build);
  const runner = join(dir, "acp.mjs");
  assert(existsSync(runner));
  appendFileSync(runner, "// changed");
  assert.throws(() => activate(build, process.execPath, project), /contents/);
  rmSync(runner);
  assert.throws(() => install("dist", project), /acp.mjs/);
  assert.equal(pinned(project), undefined);
  // Construct the pre-runner format independently of today's digest function.
  writeFileSync(join(dir, "cli.mjs"), "// legacy CLI");
  const sha = (b) => createHash("sha256").update(b).digest("hex");
  writeFileSync(
    join(dir, "assets/show-greeting.html"),
    readFileSync("test/fixtures/show-greeting.html"),
  );
  const files = [
    "desktop.mjs",
    "cli.mjs",
    "assets/show-board.html",
    "assets/show-greeting.html",
    "tools.json",
  ];
  const old = sha(
    files.map((f) => sha(readFileSync(join(dir, f)))).join(""),
  ).slice(0, 12);
  writeFileSync(join(dir, "build-id.txt"), old);
  assert.equal(install(dir, project), old);
  activate(old, process.execPath, project);
  assert.equal(pinned(project), old);
  assert(!existsSync(join(releaseDir(old, project), "acp.mjs")));
});

test("OpenCode requires the qualified v2 CLI and ACP command, with no user catalog", (t) => {
  const file = join(folder(t), "fake");
  const probe = () => probeOpenCode(file, []);
  assert.equal(probe().state, "missing");
  const fake = (help, version = "opencode v2.6.7") =>
    writeFileSync(
      file,
      `#!/bin/sh
if [ "$*" = "--version" ]; then echo "${version}"
elif [ "$*" = "acp --help" ]; then echo "${help}" >&2
else exit 1; fi
`,
      { mode: 0o700 },
    );
  const help = "  opencode acp [flags]";
  for (const version of [
    "1.18.18",
    "opencode v2.6.8",
    "opencode v2.6.7-dev",
    "opencode v3.0.0",
  ]) {
    fake(help, version);
    assert.deepEqual(probe(), { state: "incompatible" });
  }
  fake("--pure --cwd");
  assert.equal(probe().state, "incompatible");
  fake(help);
  assert.deepEqual(probe(), { state: "available", version: "2.6.7" });
});

function fixture(t) {
  const project = folder(t);
  const path = join(project, "board.sqlite");
  let now = 1000;
  const scope = { project, build: "111111111111" };
  const reviewer = randomUUID();
  function connect(target = scope, file = path) {
    const db = new Store(file, () => now);
    t.after(() => db.db.close());
    return new AcpRuns(db, target);
  }
  const a = connect();
  a.db.register(reviewer, undefined, "Test");
  a.setEnabled(reviewer, true);
  const ids = [1, 2].map(
    () => a.db.create(reviewer, "Sum", "Return total").taskId,
  );
  a.approve(reviewer, fixtureApproval(ids));
  const input = () => ({
    taskId: ids.shift(),
    model: models[0],
    requestId: randomUUID(),
  });
  return {
    scope,
    connect,
    a,
    reviewer,
    input,
    advance: () => {
      now += 20000;
    },
  };
}

test("only the correct board, reviewer, project and build can take or stop installed work", (t) => {
  const { scope, connect, a, reviewer, input } = fixture(t);
  assert.equal(a.runnerStatus(reviewer).failure.code, "RUNNER_MISSING");
  const other = connect({ ...scope, build: "222222222222" });
  const elsewhere = connect({
    ...scope,
    project: join(scope.project, "elsewhere"),
  });
  const wrongBoard = connect(scope, join(scope.project, "other.sqlite"));
  const second = randomUUID();
  a.db.register(second, undefined, "Other");
  a.setEnabled(second, true);
  const request = input();
  for (const candidate of [other, elsewhere, new AcpRuns(a.db)]) {
    assert.equal(candidate.providerStatus(reviewer), null);
    assert.throws(
      () => candidate.launch(reviewer, request),
      /approval missing/,
    );
    assert.throws(
      () => candidate.revoke(reviewer, a.providerStatus(reviewer).id),
      /Unknown/,
    );
  }
  const scheduled = a.launch(reviewer, request);
  assert.equal(new AcpRuns(a.db).take(reviewer), undefined);
  assert.throws(() => wrongBoard.startRunner(reviewer), /role/);
  for (const x of [other, elsewhere]) {
    x.startRunner(reviewer);
    assert.equal(x.take(reviewer), undefined);
    x.releaseRunner(reviewer);
  }
  a.startRunner(reviewer);
  other.startRunner(second);
  assert.equal(other.take(second), undefined);
  other.stopRunner(second);
  assert.equal(a.runnerStatus(reviewer).state, "idle");
  for (const x of [other, elsewhere]) {
    assert.equal(x.runnerStatus(reviewer).state, "different_scope");
    assert.throws(() => x.stopRunner(reviewer), /another project or build/);
  }
  const b = connect();
  assert.throws(() => b.startRunner(reviewer), /Another runner/);
  assert.throws(() => b.take(reviewer), /Inactive/);
  const job = a.take(reviewer);
  assert.equal(job.runId, scheduled.runId);
  const next = a.launch(reviewer, input());
  assert.equal(b.runnerStatus(reviewer).active, job.runId);
  assert.equal(b.stopRunner(reviewer).state, "stopping");
  assert.equal(a.renew(job), false);
  assert.throws(
    () => a.db.claim(a.identity(job, true), job.attemptId),
    /denied/,
  );
  a.close(job, "cancelled");
  a.releaseRunner(reviewer);
  b.startRunner(reviewer);
  assert.equal(b.take(reviewer).runId, next.runId);
  assert.equal(a.status(reviewer, scheduled.runId).state, "stopped");
});

test("expiry after delivery fences the old runner and preserves the uncertain attempt across restart", (t) => {
  const { connect, a, reviewer, input, advance } = fixture(t);
  const request = input();
  const first = a.launch(reviewer, request);
  a.startRunner(reviewer);
  const job = a.take(reviewer);
  a.db.claim(a.identity(job, true), job.attemptId);
  a.ready(job, "ses_old", job.model, "none");
  assert.equal(a.next(job).request, request.requestId);
  assert(a.renew(job));
  assert(a.canSend(job));
  const charge = { effort: "none", inputBytes: 200, outputTokens: 15 };
  assert.throws(
    () => connect().reserve(job, request.requestId, charge),
    /Inactive runner/,
  );
  a.reserve(job, request.requestId, charge);
  advance();
  const b = connect();
  assert.equal(b.runnerStatus(reviewer).state, "expired");
  assert.equal(b.providerStatus(reviewer).unconfirmed, 1);
  b.startRunner(reviewer);
  assert.equal(b.take(reviewer), undefined);
  assert.equal(a.renew(job), false);
  assert.equal(a.canSend(job), false);
  assert.throws(
    () =>
      a.db.finish(a.identity(job), job.attemptId, "completed", "late", "late"),
    /lease/,
  );
  a.close(job, "late");
  a.releaseRunner(reviewer);
  assert.equal(b.runnerStatus(reviewer).state, "idle");
  const replay = b.launch(reviewer, request);
  assert.equal(replay.runId, first.runId);
  assert.equal(replay.state, "interrupted");
  assert.equal(replay.turns.length, 1);
  assert.equal(replay.receipt, null);
  assert.equal(b.db.inbox(reviewer).length, 0);
  assert.equal(b.take(reviewer), undefined);
});

test("schema 9 queues survive migration without silently assigning them to an installed release", (t) => {
  const project = folder(t);
  const path = join(project, "board.sqlite");
  const owner = randomUUID();
  const old = new Store(path);
  const legacy = new AcpRuns(old);
  old.register(owner, undefined, "Reviewer");
  legacy.setEnabled(owner, true);
  const { taskId } = old.create(owner, "Test", "Read");
  legacy.approve(owner, fixtureApproval([taskId]));
  const run = legacy.launch(owner, {
    taskId,
    model: models[0],
    requestId: randomUUID(),
  });
  old.db.exec(
    dropOperational +
      dropProviderBudgets +
      "DROP TABLE acp_runners; ALTER TABLE acp_runs DROP COLUMN project; ALTER TABLE acp_runs DROP COLUMN build; PRAGMA user_version=9;",
  );
  old.db.close();
  const db = new Store(path, undefined, undefined, {
    from: 9,
    check: () => {},
  });
  t.after(() => db.db.close());
  assert.equal(db.one("PRAGMA user_version").user_version, 16);
  assert.deepEqual(db.all("PRAGMA foreign_key_check"), []);
  const managed = new AcpRuns(db, { project, build: "111111111111" });
  managed.startRunner(owner);
  assert.equal(managed.take(owner), undefined);
  const dev = new AcpRuns(db);
  assert.deepEqual(dev.status(owner, run.runId), {
    ...run,
    provider: null,
    route: { ...run.route, billing: null },
  });
  dev.approve(owner, fixtureApproval([taskId]));
  assert.equal(dev.take(owner), undefined);
  assert.equal(dev.status(owner, run.runId).providerDenial, "missing");
});

test("idle runner sees new work without renewing and stale reads confer no lease", (t) => {
  const { a, connect, reviewer, input, advance } = fixture(t);
  a.startRunner(reviewer);
  const observer = connect();
  const changes = () => a.db.one("SELECT total_changes() n").n;
  const before = changes();
  assert(a.ownsRunner(reviewer));
  assert(!a.hasQueued(reviewer));
  assert.equal(changes(), before);
  const run = observer.launch(reviewer, input());
  assert(a.hasQueued(reviewer));
  advance();
  observer.startRunner(reviewer);
  assert(!a.ownsRunner(reviewer));
  assert.throws(() => a.take(reviewer), /Inactive/);
  assert.equal(observer.take(reviewer).runId, run.runId);
  a.setEnabled(reviewer, false);
  assert(!observer.ownsRunner(reviewer));
  assert(!observer.pulseRunner(reviewer));
});
