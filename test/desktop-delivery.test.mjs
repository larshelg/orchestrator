import { dropOperational, dropResearch } from "../scripts/upgrade-fixture.mjs";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { Store } from "../dist/store.js";
import { deliverDesktop } from "../dist/desktop-delivery.js";
import { dispatch } from "../dist/dispatcher.js";

function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), "coord-delivery-"));
  const file = join(dir, "board.sqlite"),
    root = join(dir, "repo");
  mkdirSync(root);
  let now = 1;
  const stores = [];
  const open = (mode) => {
    const db = new Store(file, () => now, root, mode);
    stores.push(db);
    return db;
  };
  const db = open();
  t.after(() => {
    for (const { location } of db.all(
      "SELECT location FROM workspaces WHERE retired IS NULL",
    ))
      if (location) rmSync(location, { recursive: true, force: true });
    for (const s of stores) s.db.close();
    rmSync(dir, { recursive: true, force: true });
  });
  const reviewer = randomUUID(),
    worker = randomUUID();
  db.register(reviewer, undefined, "Lead");
  const target = { reviewer, worker, reply: true };
  const workspace = { kind: "isolated_directory", paths: ["file.js"] };
  const assign = (plan = workspace, effort) => {
    const task = db.create(reviewer, "private text", "do not relay").taskId;
    return db.assign(
      reviewer,
      task,
      worker,
      "Private Worker label",
      effort,
      plan,
    );
  };
  const posted = [];
  async function send(to, text) {
    posted.push({ to, text });
  }
  return {
    db,
    file,
    open,
    target,
    workspace,
    assign,
    send,
    posted,
    advance: (ms) => {
      now += ms;
    },
  };
}

test("only a prepared local assignment and an authorized scoped blocker reply generate fixed prompts", async (t) => {
  const { db, open, target, workspace, assign, send, posted } = fixture(t);
  const { worker, reviewer } = target;
  const { attemptId } = assign(null);
  assert.equal(await deliverDesktop(db, target, send), undefined);
  db.workspaces.prepare(reviewer, { ...workspace, attemptId });
  const other = randomUUID();
  db.register(other, undefined, "Other");
  assert.equal(
    await deliverDesktop(db, { ...target, reviewer: other }, send),
    undefined,
  );
  const reconnected = open();
  const result = await Promise.all([
    deliverDesktop(db, target, send),
    deliverDesktop(reconnected, { ...target }, send),
  ]);
  assert.equal(result.filter(Boolean).length, 1);
  assert.deepEqual(posted, [
    {
      to: worker,
      text: `Check your Coordinator assignment. Attempt ${attemptId}.`,
    },
  ]);
  assert.equal(await deliverDesktop(db, target, send), undefined);
  db.claim(worker, attemptId);
  db.send(reviewer, worker, "earlier unrelated mail");
  const { messageId } = db.progress(
    worker,
    attemptId,
    "private question",
    true,
  );
  assert.equal(await deliverDesktop(db, target, send), undefined);
  const notices = [];
  const notify = async (id) => notices.push(id);
  assert.equal((await dispatch(db, reviewer, notify)).count, 1);
  assert.equal((await dispatch(reconnected, reviewer, notify)).count, 0);
  assert.deepEqual(notices, [reviewer]);
  db.acknowledge(reviewer, messageId, "ack", "");
  assert.equal(await deliverDesktop(db, target, send), undefined);
  const reply = db.send(reviewer, worker, "private answer");
  assert.equal(
    await deliverDesktop(db, { ...target, reply: false }, send),
    undefined,
  );
  assert.equal((await deliverDesktop(db, target, send)).purpose, "reply");
  assert.deepEqual(posted[1], {
    to: worker,
    text: `Check your Coordinator inbox for the reply on attempt ${attemptId}.`,
  });
  assert.equal(db.board(reviewer).tasks[0].state, "blocked");
  db.acknowledge(worker, reply.messageId, "ack", "");
  assert.deepEqual(
    db.all("SELECT state FROM desktop_sends").map((s) => s.state),
    ["received", "received"],
  );
  db.send(reviewer, worker, "second answer");
  assert.equal(await deliverDesktop(db, target, send), undefined);
  db.progress(worker, attemptId, "resume");
  assert.equal(db.board(reviewer).tasks[0].state, "running");
});

test("lost send response is reconciled by a claim, including a claim during the send", async (t) => {
  for (const during of [false, true]) {
    const { db, open, target, assign } = fixture(t);
    const { attemptId } = assign();
    const second = open();
    const r = await deliverDesktop(db, target, async () => {
      assert.equal(
        await deliverDesktop(second, { ...target }, async () => assert.fail()),
        undefined,
      );
      if (during) second.claim(target.worker, attemptId);
      throw Error("private diagnostic");
    });
    assert.equal(r.state, during ? "received" : "uncertain");
    const fail = async () => assert.fail("duplicate");
    assert.equal(await deliverDesktop(second, { ...target }, fail), undefined);
    if (!during) second.claim(target.worker, attemptId);
    await assert.rejects(
      deliverDesktop(db, target, fail, {
        purpose: "assignment",
        generation: 1,
      }),
      /No matching/,
    );
    assert.equal(db.one("SELECT state FROM desktop_sends").state, "received");
  }
});

test("an unavailable chat requires confirmed absence and a matching send generation, never automatic retries", async (t) => {
  const { db, open, target, assign, send, posted, advance } = fixture(t);
  const { attemptId } = assign();
  const r = await deliverDesktop(db, target, async () => {
    throw Error("unavailable chat");
  });
  assert.equal(r.state, "uncertain");
  const other = open();
  const retry = { purpose: "assignment", generation: 1 };
  assert.equal(await deliverDesktop(other, { ...target }, send), undefined);
  assert.equal(posted.length, 0);
  // The sender stopped after reserving. The receipt stays active for one minute.
  db.run("UPDATE desktop_sends SET state='sending'");
  advance(59_999);
  await assert.rejects(deliverDesktop(db, target, send, retry), /active send/);
  advance(1);
  assert.equal(await deliverDesktop(other, target, send), undefined);
  assert.equal(
    (await deliverDesktop(other, target, send, retry)).generation,
    2,
  );
  await assert.rejects(deliverDesktop(db, target, send, retry), /No matching/);
  db.cancel(
    target.reviewer,
    db.one("SELECT task_id FROM attempts WHERE id=?", attemptId).task_id,
  );
  assign();
  assert.equal(await deliverDesktop(db, target, send), undefined);
  await assert.rejects(
    deliverDesktop(db, target, send, { ...retry, generation: 2 }),
    /No matching/,
  );
  assert.equal(posted.length, 1);
});

test("missing checkouts, requested effort and wrong identity fail closed", async (t) => {
  const { db, target, assign, send, posted } = fixture(t);
  const { workspace } = assign();
  rmSync(workspace.directory, { recursive: true });
  await assert.rejects(deliverDesktop(db, target, send), /ENOENT/);
  await assert.rejects(
    deliverDesktop(db, { ...target, reviewer: target.worker }, send),
    /role/,
  );
  const other = fixture(t);
  other.assign(other.workspace, "medium");
  assert.equal(await deliverDesktop(other.db, other.target, send), undefined);
  assert.deepEqual(posted, []);
});

test("schema 13 migrates without creating send authority or altering assigned tasks", (t) => {
  const { db, target, assign, open } = fixture(t);
  assign();
  const before = db.board(target.reviewer);
  db.db.exec(
    `${dropOperational}DROP TABLE desktop_sends;PRAGMA user_version=13;`,
  );
  const next = open({ from: 13, check: () => {} });
  assert.equal(next.one("PRAGMA user_version").user_version, 16);
  assert.deepEqual(next.board(target.reviewer), before);
  assert.deepEqual(next.all("SELECT * FROM desktop_sends"), []);
  assert.deepEqual(next.all("PRAGMA foreign_key_check"), []);
});

import { pollDesktop } from "../dist/desktop-delivery.js";
import { pollInbox } from "../dist/dispatcher.js";
test("empty polls skip locks, bind incomplete assignments and recheck both reservations", async (t) => {
  const { db, open, assign, target, workspace, send, posted } = fixture(t);
  const other = open();
  const transaction = db.transaction.bind(db);
  let locks = 0,
    intervene;
  db.transaction = (fn, read) => {
    if (!read) {
      locks++;
      intervene?.();
    }
    return transaction(fn, read);
  };
  await pollDesktop(db, target, send);
  await pollInbox(db, target.reviewer, send);
  const first = assign(null);
  locks = 0;
  await pollDesktop(db, target, send);
  assert.equal(target.attempt, first.attemptId);
  assert.equal(locks, 0);
  db.workspaces.prepare(target.reviewer, {
    ...workspace,
    attemptId: first.attemptId,
  });
  locks = 0;
  intervene = () => other.claim(target.worker, first.attemptId);
  await pollDesktop(db, target, send);
  assert.equal(locks, 1);
  assert.equal(posted.length, 0);
  const { messageId } = other.send(target.worker, target.reviewer, "notice");
  intervene = () => other.acknowledge(target.reviewer, messageId, "ack", "ok");
  assert.equal((await pollInbox(db, target.reviewer, send)).count, 0);
  intervene = undefined;
  db.cancel(
    target.reviewer,
    db.one("SELECT task_id FROM attempts WHERE id=?", first.attemptId).task_id,
  );
  db.workspaces.cleanup(target.reviewer, { attemptId: first.attemptId }, true);
  assign();
  assert.equal(await pollDesktop(db, target, send), undefined);
  assert.equal(posted.length, 0);
  const next = { ...target, attempt: undefined };
  assert.equal((await pollDesktop(db, next, send)).state, "queued");
  assert.equal(posted.length, 1);
  other.send(target.worker, target.reviewer, "mail");
  assert((await pollInbox(db, target.reviewer, send)).sent);
  assert.equal(posted.length, 2);
});

test("research scope survives reservation, concurrent preparation and claim", async (t) => {
  const { db, open, target, workspace } = fixture(t);
  const { reviewer, worker } = target;
  const { taskId } = db.create(reviewer, "Survey", "No edits");
  const { attemptId } = db.assign(
    reviewer,
    taskId,
    worker,
    "Research",
    undefined,
    undefined,
    true,
  );
  const other = open();
  const attach = () =>
    other.workspaces.prepare(reviewer, { ...workspace, attemptId });
  assert.throws(attach, /research/i);
  assert.equal(
    await pollDesktop(db, target, async () => assert.fail()),
    undefined,
  );
  const research = { ...target, reply: false, research: true };
  let calls = 0;
  await pollDesktop(db, research, async (to, text) => {
    calls++;
    assert.equal(to, worker);
    assert.equal(
      text,
      `Check your read-only Coordinator research assignment. Attempt ${attemptId}. No file edits.`,
    );
    assert.throws(attach, /research/i);
    assert.throws(
      () =>
        other.run(
          "UPDATE attempts SET read_only_research=0 WHERE id=?",
          attemptId,
        ),
      /immutable/i,
    );
    const claim = other.claim(worker, attemptId);
    assert.equal(claim.readOnlyResearch, true);
    assert.equal(claim.workspace, undefined);
  });
  assert.equal(calls, 1);
  assert.equal(db.one("SELECT state FROM desktop_sends").state, "received");
  assert.equal(db.one("SELECT count(*) n FROM workspaces").n, 0);
});

test("research delivery requires explicit scope and never widens a retry", async (t) => {
  const { db, target, assign, workspace, send, posted } = fixture(t);
  const { reviewer, worker } = target;
  const { taskId } = db.create(reviewer, "Survey", "No edits");
  for (const [effort, plan] of [
    ["medium", undefined],
    [undefined, workspace],
  ]) {
    assert.throws(
      () => db.assign(reviewer, taskId, worker, "Research", effort, plan, true),
      /research/i,
    );
  }
  const { attemptId } = assign(null);
  const route = { ...target, research: true, reply: false };
  assert.equal(await pollDesktop(db, route, send), undefined);
  db.workspaces.prepare(reviewer, { ...workspace, attemptId });
  assert.equal(await pollDesktop(db, route, send), undefined);
  assert.deepEqual(posted, []);
});

test("schema 15 upgrades ordinary text attempts without granting research delivery", async (t) => {
  const { db, open, target, send, posted, assign } = fixture(t);
  const { attemptId } = assign(null);
  const before = db.board(target.reviewer);
  db.db.exec(`${dropResearch} PRAGMA user_version=15`);
  const next = open({ from: 15, check: () => {} });
  assert.equal(
    next.one("SELECT read_only_research FROM attempts WHERE id=?", attemptId)
      .read_only_research,
    0,
  );
  assert.deepEqual(next.board(target.reviewer), before);
  assert.equal(
    await pollDesktop(next, { ...target, research: true }, send),
    undefined,
  );
  assert.deepEqual(posted, []);
});

test("research grant persists across reconnect, never resends or follows a replacement", async (t) => {
  const { db, target, open, send, posted } = fixture(t);
  const { worker, reviewer } = target;
  const taskId = db.create(reviewer, "Survey", "No edits").taskId;
  const start = () =>
    db.assign(reviewer, taskId, worker, "Research", undefined, undefined, true)
      .attemptId;
  const first = start();
  const route = { ...target, research: true, reply: false };
  const other = open();
  const lost = async (...args) => {
    await send(...args);
    throw Error("lost receipt");
  };
  const result = await pollDesktop(other, route, lost);
  assert.equal(result.state, "uncertain");
  assert.equal(await pollDesktop(db, { ...route }, send), undefined);
  assert.equal(other.claim(worker, first).readOnlyResearch, true);
  assert.throws(() => db.claim(worker, first));
  const receipt = other.finish(
    worker,
    first,
    "completed",
    "Not enough evidence",
    "One reference",
  );
  db.acknowledge(reviewer, receipt.messageId, "requeue", "Check second source");
  const second = start();
  assert.notEqual(first, second);
  assert.equal(await pollDesktop(db, route, send), undefined);
  assert.equal(posted.length, 1);
  assert.equal(db.one("SELECT state FROM desktop_sends").state, "received");
});
