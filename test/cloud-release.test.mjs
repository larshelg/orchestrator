import assert from "node:assert/strict";
import { randomUUID, createHash } from "node:crypto";
import {
  mkdtempSync,
  rmSync,
  readFileSync,
  writeFileSync,
  existsSync,
  appendFileSync,
} from "node:fs";
import { join, dirname } from "node:path";
import { tmpdir } from "node:os";
import { test } from "node:test";
import { DatabaseSync } from "node:sqlite";
import { Store } from "../dist/store.js";
import { openCloud, installedGrants } from "../dist/cloud-grants.js";
import { initPilot } from "../dist/cloud-pilot.js";
import { catalogId } from "../dist/cloud-catalog.js";
import {
  install,
  releaseDir,
  activate,
  checkRelease,
} from "../scripts/installation.mjs";
import { verifyCloud } from "../scripts/cloud-catalog.mjs";
import { z } from "zod";

function folder(t) {
  const root = mkdtempSync(join(tmpdir(), "coord-cloud-release-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  return root;
}
function setup(t) {
  const root = folder(t),
    path = join(root, "board.sqlite");
  const owner = randomUUID(),
    worker = randomUUID(),
    other = randomUUID();
  const db = new Store(path);
  db.register(owner, undefined, "Owner");
  db.register(other, undefined, "Other");
  const { taskId } = db.create(owner, "Test", "Verify");
  const { attemptId: id } = db.assign(owner, taskId, worker, "Remote");
  const gate = openCloud(path, owner);
  let current = true;
  const grants = installedGrants(gate, owner, () => current);
  t.after(() => {
    gate.db.close();
    db.db.close();
  });
  return {
    path,
    db,
    gate,
    owner,
    worker,
    other,
    id,
    taskId,
    grants,
    stop() {
      current = false;
    },
  };
}
test("gateway refuses implicit, outdated, pilot and non-reviewer scopes without migrating", (t) => {
  const { owner, worker, path } = setup(t);
  const missing = join(dirname(path), "empty");
  for (const file of [undefined, ":memory:", missing])
    assert.throws(() => openCloud(file, owner));
  assert(!existsSync(missing));
  const old = new DatabaseSync(missing);
  old.exec("PRAGMA user_version=8");
  assert.throws(() => openCloud(missing, owner), /Upgrade/);
  assert.equal(old.prepare("PRAGMA user_version").get().user_version, 8);
  old.close();
  const pilot = initPilot();
  const tmp = new Store(pilot);
  tmp.register(owner, undefined, "Pilot");
  tmp.db.close();
  t.after(() => rmSync(dirname(pilot), { recursive: true, force: true }));
  assert.throws(() => openCloud(pilot, owner));
  assert.throws(() => openCloud(path, worker));
  assert.throws(() => openCloud(path, randomUUID()));
});
test("cloud grants bind a reviewer and one Worker and expire or revoke inside the write transaction", (t) => {
  const { db, gate, worker, other, owner, id, grants, stop, path } = setup(t);
  let now = 1000;
  gate.now = () => now;
  const pending = grants.register("chat");
  now += 300000;
  assert.throws(() => grants.approve(worker, id, pending.challenge));
  const { challenge, proof } = grants.register("chat");
  assert.throws(() => grants.approve(other, id, challenge));
  assert.throws(() =>
    installedGrants(gate, other, () => true).approve(worker, id, challenge),
  );
  const { expires } = grants.approve(worker, id, challenge);
  assert.throws(() => grants.approve(worker, id, challenge));
  const actor = grants.identity("chat", proof);
  assert.throws(() => db.claim(worker, id), /cloud connection/);
  assert.throws(() => gate.claim(grants.identity("other", proof), id));
  assert.throws(() => gate.claim(grants.identity("chat", "bad"), id));
  assert.throws(() => gate.claim(actor, id + 1));
  assert.equal(gate.claim(actor, id).title, "Test");
  now = expires;
  assert.throws(() => gate.progress(actor, id, "stale"));
  const again = grants.register("chat");
  grants.approve(worker, id, again.challenge);
  const next = grants.identity("chat", again.proof);
  gate.progress(next, id, "valid");
  grants.revoke(id);
  assert.throws(() => gate.progress(next, id, "revoked"));
  assert.throws(() => db.progress(worker, id, "bypass"));
  assert.equal(db.inspectAttempt(owner, id).attempt.progress, "valid");
  assert.equal(
    db.one("SELECT 1 FROM sqlite_schema WHERE name='cloud_grants'"),
    undefined,
  );
  const last = grants.register("chat");
  grants.approve(worker, id, last.challenge);
  stop();
  assert.throws(() =>
    gate.progress(grants.identity("chat", last.proof), id, "stopped"),
  );
  const fresh = openCloud(path, owner);
  assert.throws(() =>
    fresh.progress(
      installedGrants(fresh, owner, () => true).identity("chat", last.proof),
      id,
      "stale",
    ),
  );
  fresh.db.close();
  assert(!JSON.stringify(db.board(owner)).includes(last.proof));
});
test("a later grant fences an older adapter and recovery fences both before replacement", (t) => {
  const { db, gate, worker, owner, id, grants, path, taskId } = setup(t);
  const first = grants.register("first");
  grants.approve(worker, id, first.challenge);
  const old = grants.identity("first", first.proof);
  gate.claim(old, id);
  const second = openCloud(path, owner);
  t.after(() => second.db.close());
  const current = installedGrants(second, owner, () => true);
  const replacement = current.register("second");
  current.approve(worker, id, replacement.challenge);
  const actor = current.identity("second", replacement.proof);
  assert.throws(() => gate.finish(old, id, "completed", "late", "evidence"));
  assert.throws(() => grants.revoke(id));
  second.progress(actor, id, "working");
  const { observedEventId } = db.inspectAttempt(owner, id);
  db.recoverAttempt(owner, {
    attemptId: id,
    observedEventId,
    workerStopped: true,
    inspection: "Stopped",
    partialWork: "None",
    sideEffects: "none",
  });
  const next = db.assign(owner, taskId, randomUUID(), "Other");
  assert.throws(() => second.claim(actor, next.attemptId));
  assert.throws(() =>
    second.finish(actor, id, "completed", "late", "evidence"),
  );
  assert.deepEqual(db.inbox(owner), []);
});
test("cloud approval cannot take over a local attempt or change workspace after grant", (t) => {
  const { db, gate, worker, owner, id, grants } = setup(t);
  const { challenge } = grants.register("chat");
  db.claim(worker, id);
  assert.throws(() => grants.approve(worker, id, challenge));
  const other = randomUUID();
  const task = db.create(owner, "Work", "Test");
  const assignment = db.assign(owner, task.taskId, other, "Other");
  grants.approve(other, assignment.attemptId, challenge);
  assert.throws(
    () =>
      gate.workspaces.prepare(owner, {
        attemptId: assignment.attemptId,
        paths: ["a.txt"],
        kind: "local_worktree",
      }),
    /before granting/,
  );
});
test("a cloud release detects drift and verifies a real six-file predecessor without cloud bytes", (t) => {
  const root = folder(t),
    build = install("dist", root),
    dir = releaseDir(build, root);
  assert.equal(verifyCloud(build, null, root).state, "refresh");
  assert.equal(verifyCloud(build, build, root).state, "unchanged");
  const manifest = join(dir, "cloud-tools.json");
  const tools = z
    .object({ tools: z.array(z.record(z.string(), z.unknown())) })
    .parse(JSON.parse(readFileSync(manifest, "utf8"))).tools;
  assert.equal(tools.length, 7);
  for (const change of [
    { description: "new" },
    { annotations: {} },
    { inputSchema: {} },
    { _meta: {} },
  ])
    assert.notEqual(
      catalogId(tools),
      catalogId([{ ...tools[0], ...change }, ...tools.slice(1)]),
    );
  appendFileSync(manifest, " ");
  assert.throws(() => activate(build, process.execPath, root), /contents/);
  rmSync(join(dir, "cloud.mjs"));
  assert.throws(() => checkRelease(dir, build), /cloud.mjs/);
  writeFileSync(
    join(dir, "cli.mjs"),
    "// Coordinator schema 11\n// old release",
  );
  const sha = (data) => createHash("sha256").update(data).digest("hex");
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
    "acp.mjs",
  ];
  const previous = sha(
    files.map((f) => sha(readFileSync(join(dir, f)))).join(""),
  ).slice(0, 12);
  writeFileSync(join(dir, "build-id.txt"), previous);
  assert.equal(install(dir, root), previous);
  assert.equal(verifyCloud(previous, null, root).state, "unavailable");
  assert(!existsSync(join(releaseDir(previous, root), "cloud-tools.json")));
});

test("two active cloud sessions cannot trade attempts, proofs or reviewer grants", (t) => {
  const { db, gate, owner, worker, id, grants } = setup(t);
  const other = randomUUID();
  const task = db.create(owner, "Other", "Verify separately");
  const next = db.assign(owner, task.taskId, other, "Other").attemptId;
  const a = grants.register("session-a"),
    b = grants.register("session-b");
  grants.approve(worker, id, a.challenge);
  const duplicate = grants.register("session-a");
  assert.throws(() => grants.approve(other, next, duplicate.challenge));
  grants.approve(other, next, b.challenge);
  const alice = grants.identity("session-a", a.proof),
    bob = grants.identity("session-b", b.proof);
  assert.throws(() => gate.claim(grants.identity("session-a", b.proof), next));
  assert.throws(() => gate.claim(grants.identity("session-b", a.proof), id));
  assert.throws(() => gate.claim(alice, next));
  assert.throws(() => gate.claim(bob, id));
  assert.equal(gate.claim(alice, id).title, "Test");
  assert.equal(gate.claim(bob, next).title, "Other");
  grants.revoke(id);
  assert.throws(() => gate.progress(alice, id, "late"));
  gate.progress(bob, next, "still active");
  assert.equal(db.inspectAttempt(owner, next).attempt.progress, "still active");
  assert.equal(db.inspectAttempt(owner, id).attempt.progress, null);
});

test("private and OAuth manifests have independent version stamps and identical names", (t) => {
  const project = folder(t),
    build = install("dist", project);
  const oauth = verifyCloud(build, null, project);
  const priv = verifyCloud(build, null, project, "private");
  assert.equal(priv.state, "refresh");
  assert.notEqual(priv.id, oauth.id);
  assert.equal(priv.count, 7);
  assert.equal(
    verifyCloud(build, build, project, "private").state,
    "unchanged",
  );
  const dir = releaseDir(build, project);
  const manifest = join(dir, "cloud-private-tools.json");
  appendFileSync(manifest, " ");
  assert.throws(() => checkRelease(dir, build), /contents/);
  rmSync(manifest);
  assert.throws(
    () => activate(build, process.execPath, project),
    /cloud-private-tools/,
  );
});
