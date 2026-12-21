import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { Store } from "../dist/store.js";
import { pollInbox } from "../dist/dispatcher.js";

function trial(t, path = ":memory:") {
  let now = 1000;
  const db = new Store(path, () => now);
  t.after(() => db.db.close());
  const reviewer = randomUUID();
  db.register(reviewer, undefined, "Reviewer");
  function report() {
    const worker = randomUUID();
    const { taskId } = db.create(reviewer, "Research", "Read only");
    const { attemptId } = db.assign(
      reviewer,
      taskId,
      worker,
      "Worker",
      undefined,
      undefined,
      true,
    );
    db.claim(worker, attemptId);
    return db.finish(worker, attemptId, "completed", "Done", "Evidence")
      .messageId;
  }
  return {
    db,
    reviewer,
    report,
    advance: (ms) => {
      now += ms;
    },
    accept: (id) => db.acknowledge(reviewer, id, "accept", "Verified"),
    poll: async () => (await pollInbox(db, reviewer, async () => {})).sent,
  };
}

for (const hooks of [false, true])
  test("overlapping reports need one reminder, hooks=" + hooks, async (t) => {
    const { db, reviewer, report, advance, accept, poll } = trial(t);
    const first = report();
    assert(await poll());
    advance(3000);
    if (hooks) db.hook(reviewer, "review", "UserPromptSubmit");
    advance(8000);
    const second = report();
    advance(9000);
    accept(first);
    advance(1000);
    assert.equal(await poll(), false);
    advance(18000);
    assert.deepEqual(
      db.inbox(reviewer).map((m) => m.id),
      [second],
    );
    accept(second);
    if (hooks) db.hook(reviewer, "review", "Stop");
    assert.equal(await poll(), false);
    assert.equal(
      db.one("SELECT count(*) n FROM events WHERE kind='reminder_queued'").n,
      1,
    );
  });

test("a paused reviewer gets a bounded wake without charging a retry to an unseen report", async (t) => {
  const { db, reviewer, report, advance, accept, poll } = trial(t);
  const first = report();
  assert(await poll());
  const second = report();
  accept(first);
  advance(29999);
  db.board(reviewer);
  db.inbox(reviewer);
  accept(first);
  assert.equal(await poll(), false);
  advance(1);
  assert(await poll());
  assert.equal(
    db.one("SELECT tries FROM deliveries WHERE message_id=?", second).tries,
    1,
  );
  accept(second);
  assert.equal(await poll(), false);
});

test("passive reads preserve retries and new arrivals are immediately eligible", async (t) => {
  const { db, reviewer, report, advance, accept, poll } = trial(t);
  const first = report();
  assert(await poll());
  advance(120000);
  db.board(reviewer);
  db.inbox(reviewer);
  assert(await poll());
  assert.equal(
    db.one("SELECT tries FROM deliveries WHERE message_id=?", first).tries,
    2,
  );
  const second = report();
  accept(first);
  const third = report();
  assert(await poll());
  assert.equal(
    db.one("SELECT tries FROM deliveries WHERE message_id=?", third).tries,
    1,
  );
  assert.equal(
    db.one("SELECT tries FROM deliveries WHERE message_id=?", second).tries,
    0,
  );
});

test("a killed reviewer leaves its decision and a bounded wake for the remaining report", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "review-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const path = join(dir, "test.sqlite");
  const { db, reviewer, report, advance, accept, poll } = trial(t, path);
  const first = report();
  assert(await poll());
  const second = report();
  const child = spawnSync(process.execPath, [
    "--input-type=module",
    "-e",
    `
 import {Store} from './dist/store.js'
 const db=new Store(process.argv[1],()=>1000)
 db.acknowledge(process.argv[2],Number(process.argv[3]),"accept","Verified")
 process.kill(process.pid,'SIGKILL')
 `,
    path,
    reviewer,
    String(first),
  ]);
  assert.equal(child.signal, "SIGKILL", child.stderr.toString());
  assert.deepEqual(
    db.inbox(reviewer).map((m) => m.id),
    [second],
  );
  advance(29999);
  assert.equal(await poll(), false);
  advance(1);
  assert(await poll());
  accept(second);
  assert.deepEqual(db.inbox(reviewer), []);
  assert.equal(
    db.one("SELECT count(*) n FROM messages WHERE decision='accept'").n,
    2,
  );
});
