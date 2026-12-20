import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { connect } from "../scripts/acp-fixture.mjs";
import { execFileSync } from "node:child_process";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { test } from "node:test";
import { dispatch } from "../dist/dispatcher.js";
import { Store } from "../dist/store.js";
import {
  readOwned,
  validatePatch,
  validatePaths,
} from "../dist/workspace-files.js";

const name = "packages/@demo/web pages/[id]/answer [ab].test.mjs";
const neighbor = "packages/@demo/web pages/i/answer a.test.mjs";
function fixture(t, kind) {
  const dir = mkdtempSync(join(tmpdir(), "preflight-")),
    root = join(dir, "copy");
  mkdirSync(root);
  const db = new Store(join(dir, "board.sqlite"), () => 100, root),
    ws = db.workspaces;
  db.register("lead", undefined, "Lead");
  t.after(() => {
    for (const { location } of db.all(
      "SELECT location FROM workspaces WHERE retired IS NULL UNION SELECT location FROM integrations WHERE retired IS NULL",
    )) {
      if (location) rmSync(location, { recursive: true, force: true });
    }
    db.db.close();
    rmSync(dir, { recursive: true, force: true });
  });
  const git = (...args) =>
    execFileSync(
      "git",
      [
        "--literal-pathspecs",
        "-C",
        root,
        "-c",
        "core.hooksPath=/dev/null",
        "-c",
        "user.name=Test",
        "-c",
        "user.email=test@example.invalid",
        "-c",
        "commit.gpgSign=false",
        ...args,
      ],
      { encoding: "utf8" },
    ).trim();
  const put = (path, content) => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), content);
  };
  const commit = () => {
    if (kind !== "isolated_directory") {
      git("add", "-f", ".");
      git("commit", "-qm", "fixture");
    }
  };
  if (kind !== "isolated_directory") git("init", "-q");
  const plan = { kind, paths: [name] };
  const task = db.create("lead", "change", "pass").taskId;
  const inspect = (request = plan) => ws.preflight("lead", request);
  const assign = (request = plan, who = "worker", taskId = task) =>
    db.assign("lead", taskId, who, who, undefined, request);
  return { db, ws, dir, root, git, put, commit, plan, task, inspect, assign };
}
for (const kind of ["local_worktree", "isolated_directory"]) {
  test(`${kind}: literal test, scope and spaces survive assignment, review, verification, apply and retirement`, async (t) => {
    const { db, ws, root, git, put, commit, plan, inspect, assign } = fixture(
      t,
      kind,
    );
    put(name, 'throw Error("prior");');
    put(neighbor, 'throw Error("glob selected a neighbor");');
    commit();
    const preview = inspect();
    assert(preview.ready);
    assert.equal(db.board("lead").attempts.length, 0);
    const a = assign({ ...plan, base: preview.base });
    assert.equal(a.workspace.base, preview.base);
    const { directory } = db.claim("worker", a.attemptId).workspace;
    assert.match(readOwned(directory, name, [name]), /prior/);
    const content =
      'import assert from "node:assert/strict";assert.equal(2+2,4);';
    writeFileSync(join(directory, name), content);
    ws.capture("worker", a.attemptId, true);
    const m = db.finish("worker", a.attemptId, "completed", "pass", "done");
    db.acknowledge("lead", m.messageId, "accept", "ok");
    const c = ws.integrate("lead", [a.attemptId]);
    await ws.verify("lead", c.integrationId, {
      command: ["node", "--test", name],
    });
    if (kind === "local_worktree") {
      put(neighbor, "unrelated staged change");
      git("add", "--", neighbor);
    }
    ws.apply("lead", c.integrationId, c.digest);
    assert.equal(readFileSync(join(root, name), "utf8"), content);
    if (kind === "local_worktree") {
      assert.equal(git("diff", "--cached", "--name-only"), neighbor);
      assert.equal(git("diff", "--name-only"), name);
    }
    ws.cleanup("lead", { attemptId: a.attemptId }, true);
    ws.cleanup("lead", { integrationId: c.integrationId }, true);
    assert(!existsSync(directory));
    assert(!existsSync(c.directory));
  });
  test(`${kind}: block unsupported inputs before allocation and send only a reviewed export`, (t) => {
    const { root, dir, db, put, commit, inspect, assign, git } = fixture(
      t,
      kind,
    );
    const secret = "sentinel-never-in-preflight";
    put(".env.example", secret);
    put("nested/.npmrc", secret);
    put("owned", "safe");
    symlinkSync("owned", join(root, "link"));
    commit();
    const before = db.board("lead");
    const r = inspect();
    assert.equal(r.ready, false);
    assert.deepEqual(r.issues.map((x) => x.code).sort(), [
      "mode",
      "private",
      "private",
    ]);
    assert(r.issues.every((x) => x.remedy && x.path));
    assert(!JSON.stringify(r).includes(secret));
    assert.throws(() => assign(), /preflight/);
    assert.deepEqual(db.board("lead"), before);
    assert.equal(db.session("worker"), undefined);
    if (kind === "local_worktree")
      assert.equal(
        git("worktree", "list", "--porcelain").split("worktree ").length,
        2,
      );
    // Export only reviewed bytes to a new source. A tracked template is never implicitly trusted.
    const clean = join(dir, "reviewed");
    mkdirSync(clean);
    const reviewed = readFileSync(join(root, "owned"), "utf8");
    assert.equal(reviewed, "safe");
    writeFileSync(join(clean, "owned"), reviewed);
    writeFileSync(join(clean, "settings.sample"), "DEMO_VALUE=placeholder");
    const db2 = new Store(":memory:", Date.now, clean);
    try {
      db2.register("lead", undefined, "Lead");
      const task = db2.create("lead", "Edit", "safe");
      const scoped = { kind: "isolated_directory", paths: ["owned"] };
      assert(db2.workspaces.preflight("lead", scoped).ready);
      const a = db2.assign(
        "lead",
        task.taskId,
        "new",
        "Worker",
        undefined,
        scoped,
      );
      try {
        const { directory } = db2.claim("new", a.attemptId).workspace;
        assert.equal(
          readFileSync(join(directory, "settings.sample"), "utf8"),
          "DEMO_VALUE=placeholder",
        );
        for (const path of [".env.example", "nested/.npmrc", "link"])
          assert(!existsSync(join(directory, path)));
      } finally {
        rmSync(a.workspace.directory, { recursive: true, force: true });
      }
    } finally {
      db2.db.close();
    }
  });
  test(`${kind}: detect unsafe targets, base drift, byte and count limits`, (t) => {
    const { db, put, commit, inspect, assign, plan } = fixture(t, kind);
    put("lib/file", "text");
    put("big", "x".repeat(256 * 1024));
    put("binary", Buffer.from([0, 255]));
    commit();
    function code(...paths) {
      return inspect({ kind, paths }).issues[0]?.code;
    }
    assert.equal(code("big"), "bytes");
    assert.equal(code("binary"), "binary");
    assert.equal(code("folder/.env.example"), "private");
    assert.equal(code("a", "a"), "count");
    assert.equal(code("lib"), "alias");
    assert.equal(code("Lib/new"), "alias");
    assert.equal(code("lib/file/other"), "alias");
    assert.equal(
      code(...Array.from({ length: 65 }, (_, i) => `a${i}`)),
      "count",
    );
    assert.equal(code("a", "a/file"), "unsafe");
    const before = inspect();
    assert(before.ready);
    put("lib/file", "next");
    commit();
    assert.throws(() => assign({ ...plan, base: before.base }), /mismatch/);
    assert.equal(db.board("lead").attempts.length, 0);
  });
  test(`${kind}: a competing checkout or failed transaction cannot publish a second assignment`, (t) => {
    const { db, put, commit, inspect, assign, plan, git } = fixture(t, kind);
    put("base", "text");
    commit();
    const next = db.create("lead", "other", "ok").taskId;
    const a = assign();
    db.claim("worker", a.attemptId);
    assert.throws(() => db.workspaces.preflight("worker", plan), /role/);
    assert.equal(inspect().issues[0].code, "overlap");
    assert.throws(() => assign(plan, "second", next), /overlap/);
    assert(!db.session("second"));
    assert.equal(inspect({ ...plan, sharedPaths: [name] }).ready, true);
    const child = `${name}/branch`;
    assert.equal(
      inspect({ kind, paths: [child], sharedPaths: [child] }).ready,
      false,
    );
    db.db.exec(
      "CREATE TRIGGER reject BEFORE INSERT ON workspaces BEGIN SELECT RAISE(ABORT,'injected'); END;",
    );
    assert.throws(
      () => assign({ kind, paths: ["other"] }, "second", next),
      /injected/,
    );
    assert(!db.session("second"));
    assert.equal(db.board("lead").attempts.length, 1);
    if (kind === "local_worktree")
      assert.equal(
        git("worktree", "list", "--porcelain").split("worktree ").length,
        3,
      );
  });
}
test("scope keeps traversal, alias, mode and rename protections", (t) => {
  for (const path of [
    "../escape",
    "./a",
    "a//b",
    "/abs",
    "a\\b",
    "a/.env.example",
    "a/.npmrc",
    "a/.GIT/config",
    "foo/*",
    "a\n",
    " trailing",
    "a ",
    "a.",
    ".",
    "..",
    "NODE_MODULES/hidden",
  ])
    assert.throws(() => validatePaths([path]), /Unsafe/);
  assert.throws(() => validatePaths(["App/a", "app/b"]), /Unsafe/);
  for (const extra of [{ renameFrom: "before" }, { mode: "100755" }])
    assert.throws(
      () =>
        validatePatch([{ path: "after", content: "", ...extra }], ["after"]),
      /rename or mode/,
    );
  const { db, ws, put, assign } = fixture(t, "isolated_directory");
  put("file", "old");
  const a = assign({ kind: "isolated_directory", paths: ["file"] });
  db.claim("worker", a.attemptId);
  chmodSync(join(a.workspace.directory, "file"), 0o755);
  assert.throws(() => ws.capture("worker", a.attemptId, true), /Mode change/);
});

test("a prepared Desktop assignment still needs delivery before the reviewer reminder can help", async (t) => {
  const { db, ws, put, inspect, assign, plan } = fixture(
    t,
    "isolated_directory",
  );
  put(name, "old");
  const { attemptId, workspace } = assign({ ...plan, base: inspect().base });
  const recipients = [];
  const send = async (id) => recipients.push(id);

  // The existing dispatcher sees reviewer inbox messages, not assignments.
  assert(existsSync(workspace.directory));
  assert.equal((await dispatch(db, "lead", send)).count, 0);
  assert.deepEqual(recipients, []);
  assert.equal(db.board("lead").tasks[0].state, "assigned");
  assert.equal(
    db.one("SELECT started_at FROM attempts WHERE id=?", attemptId).started_at,
    null,
  );

  // Simulate the Director delivering the attempt number to the waiting chat.
  const claimed = db.claim("worker", attemptId);
  assert.equal(claimed.workspace.directory, workspace.directory);
  writeFileSync(join(workspace.directory, name), "new");
  ws.capture("worker", attemptId, true);
  db.finish("worker", attemptId, "completed", "change", "checked");
  assert.equal((await dispatch(db, "lead", send)).count, 1);
  assert.deepEqual(recipients, ["lead"]);
  assert.equal(db.board("lead").tasks[0].state, "review");
});

test("Desktop MCP preflight is reviewer-only, read-only and rechecks before Worker enrollment", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "coord-preflight-"));
  const root = join(dir, "source"),
    file = join(dir, "board.sqlite");
  mkdirSync(root);
  const clients = [],
    lead = randomUUID(),
    worker = randomUUID();
  let where;
  t.after(async () => {
    await Promise.all(clients.map((c) => c.close()));
    if (where) rmSync(where, { recursive: true, force: true });
    rmSync(dir, { recursive: true, force: true });
  });
  const call = await connect(clients, file, lead, root);
  await call("register_session", { label: "reviewer" });
  const { taskId } = await call("create_task", {
    title: "Edit",
    criteria: "test",
  });
  const plan = { kind: "isolated_directory", paths: [name] };
  const preview = await call("preflight_workspace", plan);
  assert(preview.ready);
  assert.equal(preview.limits.patchBytes, 262144);
  assert.equal((await call("get_board")).attempts.length, 0);
  const input = {
    workerId: worker,
    label: "Worker",
    taskId,
    workspace: { ...plan, base: preview.base },
  };
  writeFileSync(join(root, ".env.example"), "do-not-export");
  const blocked = await call("preflight_workspace", plan);
  assert.equal(blocked.failure.code, "UNSUPPORTED_REPOSITORY");
  assert.ok(blocked.failure.action);
  assert.equal(blocked.ready, false);
  assert.equal(blocked.issues[0].code, "private");
  await assert.rejects(call("assign_task", input), /private/);
  assert.equal((await call("get_board")).attempts.length, 0);
  rmSync(join(root, ".env.example"));
  const assigned = await call("assign_task", input);
  where = assigned.workspace.directory;
  assert.equal(
    (
      await call("prepare_workspace", {
        attemptId: assigned.attemptId,
        ...input.workspace,
      })
    ).directory,
    where,
  );
  const work = await connect(clients, file, worker, root);
  await work("register_session");
  await assert.rejects(work("preflight_workspace", plan), /role/);
  const claimed = await work("claim_task", { attemptId: assigned.attemptId });
  assert.equal(claimed.workspace.directory, where);
  assert.deepEqual(claimed.workspace.paths, [name]);
});
