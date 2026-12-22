import assert from "node:assert/strict";
import { test } from "node:test";
import {
  assignmentDetail,
  breakdown,
  createReader,
  matchesPage,
  panels,
  reviewerScope,
} from "../src/mission-control.ts";

function board(viewer = "owner", owner = "owner") {
  const coordinator = {
    role: "coordinator",
    id: owner,
    owner,
    supervisor: null,
  };
  const self =
    viewer === owner
      ? coordinator
      : { role: "orchestrator", id: viewer, owner, supervisor: owner };
  return {
    viewer,
    coordinator,
    self,
    asOf: 10,
    counts: { running: 2, attention: 1 },
    page: { section: "summary", filter: "all" },
  };
}

test("progress uses full state totals including objectives and other reviewers' queued tasks", () => {
  const counts = {
    tasks: 20,
    closed: 10,
    done: 7,
    failed: 2,
    open: 10,
    active: 4,
    running: 3,
    review: 2,
    blocked: 1,
    ready: 1,
    waiting: 0,
  };
  const rows = breakdown(counts);
  assert.deepEqual(
    Object.fromEntries(rows.map((row) => [row.label, row.count])),
    {
      Done: 7,
      Running: 3,
      Assigned: 1,
      Review: 2,
      Blocked: 1,
      Queued: 3,
      Failed: 2,
      Cancelled: 1,
    },
  );
  assert.equal(
    rows.reduce((sum, row) => sum + row.count, 0),
    counts.tasks,
  );
  assert.deepEqual(
    breakdown(Object.fromEntries(Object.keys(counts).map((key) => [key, 0]))),
    [],
  );
});

test("coordinator and orchestrator are distinct, scoped reviewers even with identical labels", () => {
  const owner = board();
  const team = board("lead");
  owner.self.label = team.self.label = "same";
  assert.ok(reviewerScope(team));
  assert.ok(reviewerScope(owner));
  assert.notEqual(reviewerScope(team), reviewerScope(owner));
  for (const patch of [
    { role: "worker" },
    { id: "other" },
    { owner: "other" },
    { supervisor: "other" },
    { role: "coordinator" },
  ])
    assert.equal(
      reviewerScope({ ...team, self: { ...team.self, ...patch } }),
      null,
    );
});

test("only latest refresh can replace a snapshot even when responses arrive out of order", async () => {
  const first = Promise.withResolvers();
  const calls = [];
  const reader = createReader(
    board(),
    async (query) => {
      calls.push(query);
      return calls.length === 1 ? first.promise : { ...board(), asOf: 20 };
    },
    assert.fail,
  );
  const stale = reader.refresh();
  const next = await reader.refresh();
  first.resolve({ ...board(), asOf: 21 });
  assert.equal(next.asOf, 20);
  assert.equal(await stale, undefined);
  assert.deepEqual(calls, [{}, {}]);
});

test("a failed or older refresh cannot lower the timestamp of a successful snapshot", async () => {
  const results = [12, null, 11, 13];
  const reader = createReader(
    board(),
    async () => {
      const asOf = results.shift();
      if (!asOf) throw Error("offline");
      return { ...board(), asOf };
    },
    assert.fail,
  );
  assert.equal((await reader.refresh()).asOf, 12);
  await assert.rejects(reader.refresh(), /offline/);
  await assert.rejects(reader.refresh(), /Invalid board/);
  assert.equal((await reader.refresh()).asOf, 13);
});

test("a late page from another scope invalidates the entire view including in-flight refreshes", async () => {
  for (const other of [
    board("lead", "other"),
    board("other"),
    board(),
    { ...board("lead"), self: { ...board("lead").self, role: "worker" } },
  ]) {
    let invalidated = false;
    const delayed = Promise.withResolvers();
    const refresh = Promise.withResolvers();
    const reader = createReader(
      board("lead"),
      (query) => (query.section ? delayed.promise : refresh.promise),
      () => {
        invalidated = true;
      },
    );
    const page = reader.read(panels.decisions, 10);
    const pending = reader.refresh();
    delayed.resolve({ ...other, page: panels.decisions });
    await assert.rejects(page);
    assert.ok(invalidated);
    refresh.resolve({ ...board("lead"), asOf: 11 });
    await assert.rejects(pending);
    await assert.rejects(reader.refresh(), /Reviewer changed/);
  }
});

test("bounded queries distinguish attention, assignments and reminder cursors", async () => {
  assert.deepEqual(
    Object.values(panels).map((q) => [q.section, q.filter]),
    [
      ["tasks", "attention"],
      ["tasks", "open"],
      ["deliveries", "exhausted"],
      ["events", undefined],
    ],
  );
  for (const query of Object.values(panels)) {
    assert.ok(query.limit > 0 && query.limit <= 8);
    const result = {
      ...board(),
      page: { filter: "all", ...query, cursor: "next" },
    };
    assert.equal(matchesPage(result, query), false);
    assert.equal(matchesPage(result, { ...query, cursor: "next" }), true);
    assert.equal(matchesPage(result, {}), false);
  }
  const result = { ...board(), page: panels.assignments };
  const reader = createReader(board(), async () => result, assert.fail);
  await assert.rejects(reader.read(panels.decisions, 10));
  await assert.rejects(reader.read(panels.assignments, 12));
});

test("disclosure reads one current attempt and never displays another assignment's progress", async () => {
  const task = {
    id: 45,
    worker: "sam",
    attempt_id: 3,
    criteria: "Check export",
  };
  const attempt = {
    id: 3,
    task_id: 45,
    worker: "sam",
    progress: "Checking exports.",
  };
  const read = async (query, since) => {
    assert.deepEqual(query, { section: "attempts", taskId: 45, limit: 1 });
    assert.equal(since, 10);
    return { attempts: [attempt] };
  };
  assert.equal(await assignmentDetail(read, task, 10), attempt.progress);
  attempt.summary = "Completed";
  assert.equal(await assignmentDetail(read, task, 10), attempt.summary);
  attempt.id = 4;
  assert.match(await assignmentDetail(read, task, 10), /Assignment changed/);
  assert.equal(
    await assignmentDetail(assert.fail, { ...task, attempt_id: null }, 10),
    task.criteria,
  );
});
