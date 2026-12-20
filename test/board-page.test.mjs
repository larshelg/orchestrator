import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { Store } from "../dist/store.js";
import { readBoard } from "../dist/board-page.js";
import { connect } from "../scripts/acp-fixture.mjs";
import { seedBoard } from "../scripts/board-fixture.mjs";

const owner = "10000000-0000-4000-8000-000000000000";
const bytes = (data) => Buffer.byteLength(JSON.stringify(data));
function fixture(t, file = false) {
  const dir = file && mkdtempSync(join(tmpdir(), "board-page-"));
  const path = dir ? join(dir, "test.sqlite") : ":memory:";
  const db = new Store(path, () => 1800000000000, "");
  t.after(() => {
    db.db.close();
    if (dir) rmSync(dir, { force: true, recursive: true });
  });
  return { db, path };
}

for (const completed of [200, 1000]) {
  test(`summary with ${completed} completions stays within 32 KiB and never fetches full history`, (t) => {
    const { db } = fixture(t);
    const { quiet, pending } = seedBoard(db, owner, completed);
    const full = db.board(owner);
    const all = db.all.bind(db);
    db.board = () => assert.fail("Full history requested");
    db.all = (sql, ...args) => {
      assert.match(sql, /LIMIT (\?|4)$/i);
      const rows = all(sql, ...args);
      assert(rows.length <= 9);
      return rows;
    };
    const board = readBoard(db, owner);
    t.diagnostic(
      `${completed} completed: ${bytes(full)} bytes full, ${bytes(board)} bytes summary`,
    );
    assert(bytes(board) <= 32768);
    assert.equal(board.counts.tasks, completed + 8);
    assert.equal(board.counts.done, completed);
    assert.equal(board.counts.active, 1);
    assert.equal(board.counts.inactive, completed);
    assert.equal(board.counts.available, full.availableWorkerIds.length);
    assert.equal(board.counts.inbox, 2);
    assert.equal(board.counts.blocked, 1);
    assert.equal(board.counts.review, 1);
    assert.deepEqual(board.attentionTaskIds, [quiet.taskId]);
    assert.deepEqual(board.attentionTaskIds, full.attentionTaskIds);
    assert.deepEqual(board.readyTaskIds, full.readyTaskIds);
    assert(board.page.more.includes("available") && board.page.nextCursor);
    assert.equal(board.attempts[0].evidence.length, 80);
    assert.equal(board.inbox[0].body, null);
    const detail = readBoard(db, owner, {
      section: "evidence",
      taskId: pending.taskId,
    });
    assert.equal(detail.attempts[0].evidence, "y".repeat(4000));
    assert.equal(detail.events.length, 0);
  });
}
test("busy queues and long previews cannot bury stale work, dependencies or decisions", (t) => {
  const { db } = fixture(t);
  const { quiet } = seedBoard(db, owner, 0);
  db.run("UPDATE deliveries SET state='needs_attention' WHERE message_id=1");
  const inputs = [];
  for (let n = 0; n < 80; n++) {
    const { taskId } = db.create(owner, "界".repeat(180), "🧪".repeat(2000));
    if (n < 6) inputs.push(taskId);
    const worker = `runner${n}`;
    const { attemptId } = db.assign(owner, taskId, worker, "z".repeat(80));
    db.claim(worker, attemptId);
    db.progress(worker, attemptId, "a".repeat(4000));
    if (n < 12) db.hook(worker, "turn", "Interrupt");
  }
  for (let n = 0; n < 25; n++)
    db.create(owner, "界".repeat(180), "🧪".repeat(2000), inputs);
  const board = readBoard(db, owner);
  assert(bytes(board) <= 32768);
  assert(board.page.limit < 8);
  assert.equal(board.counts.inspect, 13);
  assert.equal(board.counts.exhausted, 1);
  assert(board.page.more.includes("inspect"));
  assert.equal(board.counts.waiting, 25);
  assert.equal(board.tasks[0].prerequisiteCount, 6);
  assert.equal(board.tasks[0].prerequisites.length, 4);
  assert.equal(
    readBoard(db, owner, {
      section: "prerequisites",
      taskId: board.tasks[0].id,
    }).prerequisites.length,
    6,
  );
  assert(!board.events.some((e) => e.task_id === quiet.taskId));
  const first = readBoard(db, owner, { section: "tasks", filter: "inspect" });
  const second = readBoard(db, owner, {
    section: "tasks",
    filter: "inspect",
    cursor: first.page.nextCursor,
  });
  assert.equal(second.tasks.at(-1).id, quiet.taskId);
  assert.equal(second.tasks.at(-1).recoverySignal, "stale");
  assert.equal(
    readBoard(db, owner, { section: "deliveries", filter: "exhausted" })
      .deliveries.length,
    1,
  );
});
test("keyset pages survive inserts and updates from another connection", (t) => {
  const { db, path } = fixture(t, true);
  seedBoard(db, owner, 7);
  const writer = new Store(path);
  t.after(() => writer.db.close());
  for (const section of [
    "summary",
    "tasks",
    "people",
    "attempts",
    "evidence",
    "events",
    "deliveries",
    "inbox",
  ]) {
    const rows = (b) =>
      section === "people"
        ? [...b.workers, ...b.orchestrators]
        : section === "summary"
          ? b.tasks
          : section === "evidence"
            ? b.attempts
            : b[section];
    const ids = (b) => rows(b).map((row) => row.id ?? row.message_id);
    const query = { section, limit: section === "inbox" ? 1 : 3 };
    const snapshot = db.board(owner);
    const expected =
      section === "inbox" ? db.inbox(owner).map((m) => m.id) : ids(snapshot);
    const first = readBoard(db, owner, query);
    const seen = ids(first);
    assert(first.page.nextCursor);
    const { taskId } = writer.create(owner, "Late arrival", "Check");
    const worker = `writer-${section}`;
    const { attemptId } = writer.assign(owner, taskId, worker, worker);
    writer.claim(worker, attemptId);
    writer.finish(worker, attemptId, "completed", "Another report", "proof");
    writer.run("UPDATE tasks SET updated_at=updated_at+50000 WHERE id=1");
    let cursor = first.page.nextCursor;
    while (cursor) {
      const next = readBoard(db, owner, { ...query, cursor });
      assert(ids(next).every((id) => !seen.includes(id)));
      seen.push(...ids(next));
      cursor = next.page.nextCursor;
    }
    assert.deepEqual(seen.sort(), expected.sort(), section);
  }
});
test("reviewer scope, cursor bindings and read-only archives preserve pending mail", (t) => {
  const { db } = fixture(t);
  db.register(owner, undefined, "Lead");
  for (const team of ["alpha", "bravo"]) {
    const { attemptId } = db.delegate(
      owner,
      team,
      "scope",
      "criteria",
      team,
      team,
    );
    db.claim(team, attemptId);
    const { taskId } = db.create(team, `${team} private`, "check");
    const id = db.assign(team, taskId, `${team}-worker`, team).attemptId;
    db.claim(`${team}-worker`, id);
    db.finish(
      `${team}-worker`,
      id,
      "completed",
      `${team} report`,
      `${team} evidence`,
    );
    db.send(owner, team, `${team} mail`);
  }
  const closed = db.delegate(
    owner,
    "archive",
    "scope",
    "criteria",
    "old",
    "Old",
  );
  db.cancel(owner, closed.taskId);
  db.register("other", undefined, "Unrelated");
  db.create("other", "Unrelated", "Unrelated");
  const before = db.board(owner);
  const inbox = db.inbox("alpha");
  const changes = db.one("SELECT total_changes() AS n").n;
  const read = (section, options = {}) =>
    readBoard(db, "alpha", { section, ...options });
  for (const section of [
    "summary",
    "people",
    "tasks",
    "events",
    "inbox",
    "deliveries",
    "attempts",
    "evidence",
    "integrations",
    "workspaces",
  ]) {
    const page = read(section);
    assert.doesNotMatch(JSON.stringify(page), /bravo|Unrelated/);
    assert.equal(page.counts.tasks, 2);
    assert.equal(page.counts.workers, 1);
    assert.equal(page.counts.inbox, 2);
  }
  assert.match(JSON.stringify(read("inbox")), /alpha evidence/);
  assert.doesNotMatch(
    JSON.stringify(readBoard(db, owner, { section: "inbox" })),
    /alpha mail/,
  );
  const cursor = read("tasks", { limit: 1 }).page.nextCursor;
  assert.throws(
    () => readBoard(db, "bravo", { section: "tasks", cursor }),
    /cursor/,
  );
  assert.throws(() => read("tasks", { cursor, filter: "active" }), /cursor/);
  assert.throws(() => read("events", { cursor }), /cursor/);
  assert.throws(() => read("events", { cursor: "bogus" }), /cursor/);
  assert.throws(() => read("tasks", { limit: 26 }));
  assert.throws(() => read("events", { filter: "inactive" }), /Filter/);
  assert.throws(() => read("evidence", { taskId: closed.taskId }), /outside/);
  assert.throws(() => readBoard(db, "alpha-worker"), /role/);
  const archive = readBoard(db, owner, {
    section: "tasks",
    filter: "objectives",
  });
  assert.deepEqual(
    archive.tasks.map((t) => t.id),
    [closed.taskId],
  );
  const inactive = readBoard(db, owner, {
    section: "people",
    filter: "inactive",
  });
  assert.deepEqual(
    inactive.orchestrators.map((s) => s.id),
    ["old"],
  );
  assert.deepEqual(inactive.workers, []);
  assert.deepEqual(db.inbox("alpha"), inbox);
  assert.deepEqual(db.board(owner), before);
  assert.equal(changes, db.one("SELECT total_changes() AS n").n);
});
test("both board tools and status agree across reconnects, with explicit legacy export", async (t) => {
  const { db, path } = fixture(t, true);
  seedBoard(db, owner, 12);
  const clients = [];
  try {
    const call = await connect(clients, path, owner);
    const cli = (...args) =>
      JSON.parse(
        execFileSync(
          process.execPath,
          ["dist/cli.mjs", "status", owner, ...args],
          { env: { ...process.env, COORDINATOR_DB: path } },
        ),
      );
    const { counts: cliCounts } = cli();
    const { counts, page } = await call("show_board");
    assert(page.nextCursor);
    assert.deepEqual(cliCounts, counts);
    const query = { section: "tasks", limit: 2 };
    const first = await call("get_board", query);
    const next = { ...query, cursor: first.page.nextCursor };
    await clients.pop().close();
    const again = await connect(clients, path, owner);
    const second = await again("show_board", next);
    const { tasks: cliTasks } = cli(JSON.stringify(next));
    assert.deepEqual(second.tasks, cliTasks);
    assert.deepEqual(second.tasks, (await again("get_board", next)).tasks);
    assert.equal(second.tasks[0].id, 18);
    await assert.rejects(
      again("get_board", { full: true, ...query }),
      /full history/,
    );
    const { asOf, runtime, ...full } = await again("get_board", { full: true });
    const { asOf: time, ...legacy } = cli("--full");
    assert(runtime && asOf && time);
    assert.deepEqual(full, legacy);
    assert.equal(full.attempts[0].evidence.length, 4000);
    assert.equal(db.inbox(owner).length, 2);
  } finally {
    await Promise.all(clients.map((c) => c.close()));
  }
});
