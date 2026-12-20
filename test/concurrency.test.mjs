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

import { readFileSync } from "node:fs";
import { clock } from "../scripts/concurrency/fixture.mjs";
import { replay } from "../scripts/concurrency/curve.mjs";
import { validateTimings } from "../scripts/concurrency/audit.mjs";

test("an overdue review waits for its delayed report and keeps the original arrival time", async () => {
  const jobs = [
    { attempt: 1, reviewer: "lead" },
    { attempt: 2, reviewer: "lead" },
  ];
  const commands = schedule(
    "slow",
    { jobs, owner: "lead", reviewers: ["lead"] },
    800,
  );
  const gate = Promise.withResolvers(),
    other = Promise.withResolvers();
  const calls = [];
  const results = replay(
    commands,
    async (cmd) => {
      calls.push([cmd.op, cmd.attempt]);
      if (cmd.op === "publish") assert.equal(cmd.publicationMs, 800);
      if (cmd.attempt === 1 && cmd.op === "progress") await gate.promise;
      if (cmd.op === "review") {
        assert.equal(cmd.receipt, cmd.attempt + 10);
        if (cmd.attempt === 2) other.resolve();
      }
      return {
        started: clock(),
        elapsed: 0,
        value: cmd.op === "report" ? cmd.attempt + 10 : true,
      };
    },
    clock() - 1500,
  );
  await Promise.race([other.promise, results]);
  assert.deepEqual(
    calls.filter(([, attempt]) => attempt === 1),
    [["progress", 1]],
  );
  gate.resolve();
  const rows = await results;
  const review = rows.find((x) => x.op === "review" && x.attempt === 1);
  assert(review.blocked && review.latency >= 850);
  assert.equal(rows.length, 7);
});

test("audit rejects tampered aggregate tails, invalid ranks and inconsistent operation maxima", () => {
  const rows = readFileSync(
    new URL("../docs/reports/data/89-comparison.jsonl", import.meta.url),
    "utf8",
  )
    .trim()
    .split("\n")
    .slice(1)
    .map((line) => JSON.parse(line));
  const failed = rows.filter(
    (r) => r.shape === "burst" && r.variant === "B" && r.n === 25,
  );
  assert.equal(failed.length, 2);
  for (const r of failed) {
    assert.equal(r.pass, false);
    validateTimings(r);
    assert.throws(
      () =>
        validateTimings({
          ...r,
          pass: true,
          latency: { ...r.latency, p95: 0 },
        }),
      /invalid percentile/,
    );
  }
  const row = rows.find((r) => r.shape === "fixed");
  for (const change of [
    { p50: -1 },
    { p95: null },
    { p95: Infinity },
    { p99: undefined },
    { p99: 0 },
    { max: row.latency.max + 1 },
    { n: 101 },
    { p50: 0 },
  ]) {
    assert.throws(() =>
      validateTimings({ ...row, latency: { ...row.latency, ...change } }),
    );
  }
  const altered = structuredClone(row);
  altered.byOp.progress.wait.p50 = -1;
  assert.throws(() => validateTimings(altered));
});

test("100 idle Workers use eight disjoint, reviewer-bound dispatchers with a 16-target cap", () => {
  const reviewers = ["a", "b", "c", "d"];
  const jobs = Array.from({ length: 100 }, (_, worker) => ({
    worker,
    reviewer: reviewers[worker % 4],
  }));
  const commands = schedule("idle", { jobs, owner: "a", reviewers });
  const groups = Object.values(
    Object.groupBy(
      commands.filter((x) => x.op !== "tick"),
      (x) => x.lane,
    ),
  );
  assert.equal(groups.length, 8);
  for (const group of groups) {
    assert.equal(new Set(group.map((x) => x.reviewer)).size, 1);
    assert.equal(group.at(-1).op, "inbox");
    assert(group.length <= 17);
    assert(group.slice(0, -1).every((x) => x.op === "target"));
  }
  assert.deepEqual(
    commands
      .filter((x) => x.op === "target")
      .map((x) => x.worker)
      .sort((a, b) => a - b),
    jobs.map((x) => x.worker),
  );
});
