import assert from "node:assert/strict";
import { test } from "node:test";
import { fixture, integrity } from "../scripts/concurrency/fixture.mjs";
import { randomUUID } from "node:crypto";

test("disposable process measures committed and rejected transactions separately", async () => {
  await fixture(async ({ start, s }) => {
    const reviewer = randomUUID(),
      worker = randomUUID();
    s.register(reviewer, undefined, "Reviewer");
    const task = s.create(reviewer, "Task", "Check").taskId;
    const actor = await start();
    const request = () =>
      actor.request({ op: "assign", reviewer, task, worker });
    const assigned = await request();
    assert.equal(assigned.commits, 1);
    assert(assigned.rows > 0);
    const rejected = await request();
    assert(rejected.error);
    assert.equal(rejected.commits, 0);
    assert.equal(rejected.locks, 1);
    assert.equal(s.one("SELECT count(*) n FROM attempts").n, 1);
    integrity(s);
  });
});

import { schedule, distribution } from "../scripts/concurrency/curve.mjs";
test("fixed arrivals preserve offered work and nearest ranks expose tails", () => {
  for (const n of [1, 25, 100]) {
    const jobs = Array.from({ length: n }, (_, i) => ({
      attempt: i + 1,
      reviewer: "lead",
    }));
    const model = { jobs, reviewers: ["lead"], owner: "lead" };
    assert.equal(schedule("fixed", model).length, 100);
    assert.equal(schedule("burst", model).length, 3 * n);
    assert.equal(
      new Set(schedule("fixed", model).map((c) => c.attempt)).size,
      n,
    );
  }
  assert.deepEqual(distribution([4, 1, 8]), {
    n: 3,
    p50: 4,
    p95: undefined,
    p99: undefined,
    max: 8,
  });
  assert.equal(
    distribution(Array.from({ length: 100 }, (_, i) => i + 1)).p99,
    99,
  );
});

import { Queue } from "../scripts/concurrency/writer.mjs";
test("bounded writer reserves control capacity without starving normal work", async () => {
  const order = [];
  const queue = new Queue(
    {
      async request({ id }) {
        order.push(id);
        return { value: true };
      },
    },
    4,
  );
  const results = await Promise.all(
    ["progress", "progress", "progress", "progress", "cancel", "revoke"].map(
      (op, id) => queue.submit({ op, id }),
    ),
  );
  assert.equal(results[3].error, "overload");
  assert.deepEqual(order, [0, 4, 5, 1, 2]);
  assert.deepEqual(
    results.map((x) => x.id),
    [0, 1, 2, 3, 4, 5],
  );
});

import { recovery } from "../scripts/concurrency/recovery.mjs";
test("restart reconciles lost replies, delivery, leases and interrupted publication", async () => {
  const [before, after, cancel, report, delivery, expired, files] =
    await recovery();
  assert.equal(before.recovered, null);
  assert.equal(after.recovered, after.receipt);
  assert.deepEqual([cancel.first, report.first], ["cancel", "report"]);
  assert.equal(delivery.sends, 1);
  assert.equal(expired.lateReports, 0);
  assert.equal(files.interventions, 1);
});
