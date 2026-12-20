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
