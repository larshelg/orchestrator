import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  writeFileSync,
  readFileSync,
  rmSync,
  symlinkSync,
  existsSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { z } from "zod";
import { readBoard } from "../dist/board-page.js";
import { Store } from "../dist/store.js";
import { randomUUID } from "node:crypto";
import { Workspaces } from "../dist/workspaces.js";
import { validatePaths } from "../dist/workspace-files.js";

const check = { command: ["node", "--test", "check.test.mjs"] };
function fixture(
  t,
  plain = false,
  script = 'import assert from "node:assert/strict";import {readFileSync} from "node:fs";assert.notEqual(readFileSync("a","utf8"),"base\\n");',
) {
  const dir = mkdtempSync(join(tmpdir(), "5e-")),
    root = join(dir, "source");
  const git = (...args) =>
    execFileSync("git", ["-C", root, ...args], { encoding: "utf8" });
  mkdirSync(root);
  writeFileSync(join(root, "check.test.mjs"), script);
  writeFileSync(join(root, "a"), "base\n");
  writeFileSync(join(root, "other"), "preserve");
  if (!plain) {
    git("init", "-q");
    git("add", ".");
    git(
      "-c",
      "user.name=Tester",
      "-c",
      "user.email=test@example.invalid",
      "-c",
      "commit.gpgsign=false",
      "commit",
      "-qm",
      "initial",
    );
  }
  const file = join(dir, "db.sqlite"),
    db = new Store(file);
  db.register("owner", undefined, "Lead");
  const ws = new Workspaces(db, root);
  t.after(() => {
    for (const { location } of db.all(
      "SELECT location FROM workspaces WHERE retired IS NULL UNION SELECT location FROM integrations WHERE retired IS NULL",
    )) {
      if (location) rmSync(location, { recursive: true, force: true });
    }
    db.db.close();
    rmSync(dir, { recursive: true, force: true });
  });
  function assign(
    worker = "worker",
    paths = ["a"],
    kind = plain ? "isolated_directory" : "local_worktree",
    sharedPaths,
  ) {
    const task = db.create("owner", worker, "test").taskId;
    const id = db.assign("owner", task, worker, worker).attemptId;
    const plan = { attemptId: id, kind, paths, sharedPaths };
    const out = ws.prepare("owner", plan);
    assert.deepEqual(ws.prepare("owner", plan), out);
    return { task, id, worker, plan, ...out };
  }
  return { db, ws, git, root, assign, file };
}
test("scoped collection, review, verified apply and cleanup preserve unrelated changes", async (t) => {
  const { db, ws, assign, root, git, file } = fixture(t);
  const a = assign("a", ["a", "new.txt"]);
  assert.throws(() => ws.inspect("a", a.id), /Reviewer/);
  const claim = db.claim("a", a.id);
  assert.equal(claim.workspace.directory, a.directory);
  assert.throws(
    () => db.finish("a", a.id, "completed", "summary", "evidence"),
    /Seal/,
  );
  writeFileSync(join(a.directory, "other"), "wrong");
  assert.throws(() => ws.capture("a", a.id, true), /outside/);
  writeFileSync(join(a.directory, "other"), "preserve");
  writeFileSync(join(a.directory, "a"), "changed");
  writeFileSync(join(a.directory, "new.txt"), "new");
  const sealed = ws.capture("a", a.id, true);
  assert.deepEqual(ws.capture("a", a.id, true), sealed);
  const other = new Store(file);
  assert.equal(
    new Workspaces(other, root).inspect("owner", a.id).submission.digest,
    sealed.digest,
  );
  other.db.close();
  const m = db.finish("a", a.id, "completed", "summary", "evidence");
  const cand = ws.integrate("owner", [a.id]);
  const { integrationId: id, digest } = cand;
  assert.throws(() => ws.apply("owner", id, digest), /Verified/);
  await assert.rejects(
    ws.verify("owner", id, { command: ["node", "--test", "missing.test.mjs"] }),
    /policy/,
  );
  assert.equal(readFileSync(join(cand.directory, "a"), "utf8"), "changed");
  await ws.verify("owner", id, check);
  const workspacePage = () =>
    readBoard(db, "owner", { section: "workspaces", taskId: a.task })
      .workspaces[0];
  const receipt = () =>
    readBoard(db, "owner", { section: "integrations" }).integrations[0];
  assert.equal(workspacePage().final, 1);
  assert.equal(workspacePage().digest, sealed.digest);
  assert.equal(receipt().verified, 1);
  assert.equal(receipt().profile, "node-test");
  assert.equal(receipt().cleanup, "confirmed");
  assert.equal(receipt().digest, digest);
  assert(!("patch" in receipt()) && !("location" in workspacePage()));
  assert.throws(() => ws.apply("owner", id, digest), /successful/);
  db.acknowledge("owner", m.messageId, "accept", "ok");
  writeFileSync(join(root, "other"), "unrelated");
  writeFileSync(join(root, "new.txt"), "collision");
  assert.throws(() => ws.apply("owner", id, digest), /exists/);
  assert.equal(readFileSync(join(root, "a"), "utf8"), "base\n");
  rmSync(join(root, "new.txt"));
  assert.throws(() => ws.apply("a", id, digest), /scope/);
  assert.throws(() => ws.apply("owner", id, "wrong"), /digest/);
  assert.equal(ws.apply("owner", id, digest).applied, true);
  assert.equal(ws.apply("owner", id, digest).applied, true);
  assert.equal(readFileSync(join(root, "other"), "utf8"), "unrelated");
  assert.equal(readFileSync(join(root, "new.txt"), "utf8"), "new");
  writeFileSync(join(a.directory, "a"), "late");
  assert.throws(
    () => ws.cleanup("owner", { attemptId: a.id }, true),
    /changed/,
  );
  writeFileSync(join(a.directory, "a"), "changed");
  for (const target of [{ attemptId: a.id }, { integrationId: id }])
    ws.cleanup("owner", target, true);
  assert.equal(
    git("worktree", "list", "--porcelain").match(/^worktree /gm).length,
    1,
  );
  assert(workspacePage().retired && receipt().retired && receipt().applied);
  assert.equal(ws.inspect("owner", a.id, true).changes.length, 2);
});
test("isolated directory checkpoint survives abandonment and refuses stale writers", (t) => {
  const { db, ws, assign, root } = fixture(t, true);
  const a = assign();
  db.claim(a.worker, a.id);
  writeFileSync(join(a.directory, "a"), "checkpoint");
  const observedEventId = db.inspectAttempt("owner", a.id).observedEventId;
  const saved = ws.capture(a.worker, a.id, false);
  const request = {
    attemptId: a.id,
    workerStopped: true,
    observedEventId,
    inspection: "confirmed",
    partialWork: "test",
    sideEffects: "reconciled",
  };
  assert.throws(() => db.recoverAttempt("owner", request), /changed/);
  db.recoverAttempt("owner", {
    ...request,
    observedEventId: db.inspectAttempt("owner", a.id).observedEventId,
  });
  const next = db.assign("owner", a.task, "next", "Next").attemptId;
  const plan = { ...a.plan, attemptId: next, restoreFrom: a.id };
  assert.throws(
    () => ws.prepare("owner", { ...plan, paths: ["other"] }),
    /checkpoint/,
  );
  const b = ws.prepare("owner", plan);
  assert.notEqual(b.directory, a.directory);
  assert.equal(b.submission.digest, saved.digest);
  db.claim("next", next);
  writeFileSync(join(a.directory, "a"), "late");
  assert.throws(() => ws.capture(a.worker, a.id, true), /scope|current/);
  assert.equal(readFileSync(join(b.directory, "a"), "utf8"), "checkpoint");
  assert.equal(readFileSync(join(root, "a"), "utf8"), "base\n");
  rmSync(join(b.directory, "a"));
  symlinkSync(join(root, "other"), join(b.directory, "a"));
  assert.throws(() => ws.capture("next", next, true), /link/);
  rmSync(join(b.directory, "a"));
  writeFileSync(join(b.directory, "a"), "checkpoint");
  writeFileSync(join(a.directory, "a"), "checkpoint");
  db.cancel("owner", a.task);
  for (const attemptId of [a.id, next])
    ws.cleanup("owner", { attemptId }, true);
});
test("cloud and local overlap requires a decision, rejects wrong base and stale grants", async (t) => {
  const { db, ws, assign } = fixture(t);
  const a = assign("alice"),
    b = assign("bob", ["a"], "cloud_sandbox", ["a"]);
  db.claim("alice", a.id);
  const cloud = () => "bob";
  assert.throws(() => db.claim("bob", b.id), /transport/);
  const claimed = db.claim(cloud, b.id);
  assert.equal(claimed.workspace.directory, undefined);
  writeFileSync(join(a.directory, "a"), "left");
  ws.capture("alice", a.id, true);
  const upload = (path, base = b.base) =>
    ws.upload(cloud, b.id, base, b.tree, [{ path, content: "right" }], true);
  assert.throws(() => upload("a", "bad"), /base/);
  assert.throws(() => upload("other"), /outside/);
  upload("a");
  for (const w of [a, b]) db.finish(w.worker, w.id, "completed", "ok", "test");
  assert.throws(() => upload("a"), /current/);
  assert.deepEqual(ws.integrate("owner", [a.id, b.id]), { conflicts: ["a"] });
  assert.throws(
    () => ws.integrate("owner", [a.id, b.id], [], true),
    /Incompatible test files/,
  );
  assert.throws(
    () => ws.integrate("owner", [a.id, b.id], [{ path: "x", content: "oops" }]),
    /conflicting/,
  );
  const result = ws.integrate(
    "owner",
    [a.id, b.id],
    [{ path: "a", content: "both" }],
  );
  assert.equal(readFileSync(join(result.directory, "a"), "utf8"), "both");
  writeFileSync(join(result.directory, "a"), "tampered");
  await assert.rejects(
    ws.verify("owner", result.integrationId, check),
    /changed/,
  );
  writeFileSync(join(result.directory, "a"), "both");
  ws.cleanup("owner", { integrationId: result.integrationId }, true);
  for (const w of [a, b]) ws.cleanup("owner", { attemptId: w.id }, true);
  assert.equal(existsSync(a.directory), false);
});
test("reject unsafe, duplicate and ambiguous workspace ownership", () => {
  for (const paths of [
    ["../escape"],
    [".git/config"],
    [".env"],
    ["a", "A"],
    ["/root"],
    ["src", "src/a"],
    ["a\\b"],
    ["node_modules/a"],
  ])
    assert.throws(() => validatePaths(paths));
});

test("the reviewer resolves a mixed add/add conflict, verifies via CLI and the owner applies both bodies", (t) => {
  const { db, ws, root, file } = fixture(t);
  const team = randomUUID(),
    obj = db.delegate("owner", "Mixed", "Tests", "Both", team, "Team");
  db.claim(team, obj.attemptId);
  const path = "shared.test.mjs",
    common = 'import { test } from "node:test";\n\n';
  const ids = [],
    messages = [];
  for (const [worker, kind] of [
    ["local", "local_worktree"],
    ["cloud", "cloud_sandbox"],
  ]) {
    const taskId = db.create(team, worker, "One test").taskId;
    const { attemptId } = db.assign(team, taskId, worker, worker);
    const info = ws.prepare(team, { attemptId, kind, paths: [path] });
    const identity = kind === "cloud_sandbox" ? () => worker : worker;
    db.claim(identity, attemptId);
    const content = `${common}test("${worker}", () => {});\n`;
    if (info.directory) {
      writeFileSync(join(info.directory, path), content);
      ws.capture(worker, attemptId, true);
    } else
      ws.upload(
        identity,
        attemptId,
        info.base,
        info.tree,
        [{ path, content }],
        true,
      );
    ids.push(attemptId);
    messages.push(
      db.finish(identity, attemptId, "completed", "done", "checked").messageId,
    );
  }
  assert.deepEqual(ws.integrate(team, ids), { conflicts: [path] });
  const c = ws.integrate(team, ids, [], true);
  assert.equal(
    ws.integrate(team, [...ids].reverse(), [], true).integrationId,
    c.integrationId,
  );
  const verify = (...args) =>
    execFileSync(
      process.execPath,
      [
        "dist/cli.js",
        "verify-integration",
        String(c.integrationId),
        "--",
        process.execPath,
        ...args,
      ],
      {
        env: {
          ...process.env,
          CODEX_THREAD_ID: team,
          COORDINATOR_WORKSPACE_ROOT: root,
          COORDINATOR_DB: file,
        },
        stdio: "pipe",
        encoding: "utf8",
      },
    );
  assert.throws(() => verify("-e", "process.exit(1)"));
  assert.equal(ws.describe("owner", c.integrationId).verification, null);
  const verified = z
    .object({ verification: z.string() })
    .parse(JSON.parse(verify("--test", path)));
  assert.match(verified.verification, /"result":"passed"/);
  for (const message of messages)
    db.acknowledge(team, message, "accept", "passed");
  db.finish(team, obj.attemptId, "completed", "both", c.digest);
  ws.apply("owner", c.integrationId, c.digest);
  assert.equal(
    readFileSync(join(root, path), "utf8"),
    `${common}test("local", () => {});\n\ntest("cloud", () => {});\n`,
  );
  assert.equal(db.board(team).integrations[0].id, c.integrationId);
  for (const attemptId of ids) ws.cleanup(team, { attemptId }, true);
  ws.cleanup(team, { integrationId: c.integrationId }, true);
});

test("a managed objective needs verification of all current children", async (t) => {
  const { db, ws, root } = fixture(t, true);
  const objective = db.delegate(
    "owner",
    "Checks",
    "Tests",
    "Complete",
    "team",
    "Team",
  );
  db.claim("team", objective.attemptId);
  const task = db.create("team", "Change", "Run checks").taskId;
  const { attemptId } = db.assign("team", task, "w", "Worker");
  const plan = { attemptId, kind: "isolated_directory", paths: ["a"] };
  assert.throws(() => ws.prepare("owner", plan), /reviewer/);
  const worker = ws.prepare("team", plan);
  db.claim("w", attemptId);
  writeFileSync(join(worker.directory, "a"), "updated");
  ws.capture("w", attemptId, true);
  const report = db.finish("w", attemptId, "completed", "ready", "test");
  db.acknowledge("team", report.messageId, "accept", "ok");
  const finish = () =>
    db.finish("team", objective.attemptId, "completed", "done", "checked");
  assert.throws(finish, /Verify the combined/);
  const c = ws.integrate("team", [attemptId]);
  await ws.verify("team", c.integrationId, check);
  assert.throws(
    () => ws.apply("owner", c.integrationId, c.digest),
    /full submitted objective/,
  );
  finish();
  assert.throws(() => ws.apply("team", c.integrationId, c.digest), /owner/);
  ws.apply("owner", c.integrationId, c.digest);
  assert.equal(readFileSync(join(root, "a"), "utf8"), "updated");
  ws.cleanup("team", { integrationId: c.integrationId }, true);
  ws.cleanup("team", { attemptId }, true);
});

test("a failed publish rolls back all target files and its SQLite receipt", async (t) => {
  const { db, ws, assign, root } = fixture(t);
  const a = assign("a", ["a", "other"]);
  db.claim("a", a.id);
  writeFileSync(join(a.directory, "a"), "updated");
  rmSync(join(a.directory, "other"));
  ws.capture("a", a.id, true);
  const m = db.finish("a", a.id, "completed", "ok", "done");
  db.acknowledge("owner", m.messageId, "accept", "ok");
  const candidate = ws.integrate("owner", [a.id]);
  await ws.verify("owner", candidate.integrationId, check);
  db.db.exec(
    "CREATE TRIGGER fail_publish BEFORE INSERT ON events WHEN NEW.kind='applied' BEGIN SELECT RAISE(ABORT,'injected'); END;",
  );
  assert.throws(
    () => ws.apply("owner", candidate.integrationId, candidate.digest),
    /injected/,
  );
  assert.equal(readFileSync(join(root, "a"), "utf8"), "base\n");
  assert.equal(readFileSync(join(root, "other"), "utf8"), "preserve");
  assert.equal(ws.describe("owner", candidate.integrationId).applied, false);
  ws.cleanup("owner", { attemptId: a.id }, true);
  ws.cleanup("owner", { integrationId: candidate.integrationId }, true);
});
