// Recompute the aggregate verdict from saved measurements without a board.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const loads = [1, 5, 10, 25, 50, 100];
const full = ["idle", "fixed", "steady", "burst", "busy", "reader", "slow"];
// The producer emits nearest ranks, omitting unsupported percentiles.
// Validate the aggregate before trusting it to decide the run verdict.
function ranks(d) {
  assert(Number.isSafeInteger(d.n) && d.n > 0);
  const points = [[Math.ceil(d.n * 0.5), d.p50]];
  if (d.n >= 20) points.push([Math.ceil(d.n * 0.95), d.p95]);
  else assert.equal(d.p95, undefined);
  if (d.n >= 100) points.push([Math.ceil(d.n * 0.99), d.p99]);
  else assert.equal(d.p99, undefined);
  points.push([d.n, d.max]);
  let previous = 0;
  for (const [, value] of points) {
    assert(Number.isFinite(value) && value >= previous, "invalid percentile");
    previous = value;
  }
  if (d.n === 1) assert.equal(d.p50, d.max);
  return points;
}

export function validateTimings({ latency, byOp }) {
  const aggregate = ranks(latency);
  let samples = 0;
  const groups = Object.values(byOp).map((op) => {
    samples += op.latency.n;
    for (const d of Object.values(op)) {
      assert.equal(d.n, op.latency.n);
      if (d !== op.latency) ranks(d);
    }
    return ranks(op.latency);
  });
  assert.equal(samples, latency.n);
  assert.equal(latency.max, Math.max(...groups.map((g) => g.at(-1)[1])));
  // A pooled rank must be possible given the known order statistics of
  // each operation. Bounds allow ties from millisecond rounding.
  for (const [rank, value] of aggregate) {
    let below = 0,
      atMost = 0;
    for (const group of groups) {
      below += group.findLast(([, x]) => x < value)?.[0] ?? 0;
      const greater = group.find(([, x]) => x > value);
      atMost += greater ? greater[0] - 1 : group.at(-1)[0];
    }
    assert(below < rank && rank <= atMost, "impossible pooled percentile");
  }
}

function check(name, variants, patterns = full, sizes = loads) {
  const [metadata, ...rows] = readFileSync(
    new URL(`../../docs/reports/data/89-${name}.jsonl`, import.meta.url),
    "utf8",
  )
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line));
  assert(metadata.host.build);
  if (name === "repeat") assert.equal(metadata.host.dirty, false);
  const expected = new Set();
  for (const shape of patterns)
    for (const n of sizes) {
      if (full.indexOf(shape) > 3 && n !== 25) continue;
      for (const v of variants)
        for (const repeat of [1, 2])
          expected.add([shape, n, v, repeat].join("/"));
    }
  let total = 0;
  for (const r of rows) {
    const { shape, n, variant, repeat, settings, latency: l } = r;
    assert(expected.delete([shape, n, variant, repeat].join("/")));
    assert.deepEqual(settings, rows[0].settings);
    assert.equal(settings.synchronous, 2);
    assert.equal(settings.journal_mode, "wal");
    assert.equal(r.seed, 89);
    const dispatchers = name === "dispatch" ? 8 : Math.min(n, 4);
    if (name === "dispatch") {
      assert.deepEqual(r.dispatcherTargets, [16, 16, 16, 16, 9, 9, 9, 9]);
      assert.equal(r.byOp.inbox.latency.n, dispatchers);
      assert.equal(r.byOp.target.latency.n, n);
    }
    if (["delay", "dispatch", "slow", "burst"].includes(name)) {
      assert(
        Number.isInteger(r.deadlineMisses) &&
          r.deadlineMisses >= 0 &&
          r.deadlineMisses <= l.n,
      );
      assert.equal(r.deadlineMisses > 0, l.max > 500);
      assert(
        Number.isInteger(r.delayedByPrerequisite) &&
          r.delayedByPrerequisite >= 0 &&
          r.delayedByPrerequisite <= 2 * n,
      );
      if (shape === "slow")
        assert.equal(r.publicationMs, name === "delay" ? 800 : 150);
      if (name === "delay") assert(r.deadlineMisses > 0 && !r.pass);
    }
    const calls =
      shape === "idle"
        ? n + dispatchers + 2
        : shape === "fixed"
          ? 100
          : 3 * n + Number(["busy", "slow"].includes(shape));
    total += calls;
    for (const count of [r.scheduled, r.attempted, r.acknowledged, l.n])
      assert.equal(count, calls);
    for (const count of [
      r.rejected,
      r.timedOut,
      r.unresolved,
      r.busy,
      r.retries,
    ])
      assert.equal(count, 0);
    assert.equal(r.locks, r.requests);
    assert.equal(r.commits, r.locks);
    if (variant === "C") assert(r.queuePeak > 0 && r.queuePeak <= 128);
    assert(r.ops > 0 && r.ops <= calls);
    assert.equal(r.end.log, r.end.checkpointed);
    validateTimings(r);
    assert.equal(
      r.pass,
      (l.p95 ?? l.max) <= 100 &&
        (l.p99 ?? 0) <= 250 &&
        l.max <= 500 &&
        r.cpuMs <= 1000 &&
        r.peakKiB <= 2097152 &&
        r.walBytes <= 33554432,
    );
    if (shape === "idle") {
      const runner = ["R", "B", "C"].includes(variant),
        delivery = ["D", "B", "C"].includes(variant);
      assert.equal(r.implicit, runner ? 2 : 4);
      assert.equal(
        r.requests,
        (runner ? 0 : 2) + (delivery ? 0 : n + dispatchers),
      );
    } else if (shape !== "busy") assert.equal(r.commits, calls);
  }
  assert.equal(expected.size, 0);
  console.log(name, rows.length, total);
  for (const shape of patterns)
    for (const n of sizes) {
      const match = rows.filter((r) => r.shape === shape && r.n === n);
      if (!match.length) continue;
      console.log(
        "|",
        shape,
        shape === "idle" && n === 100 && name !== "dispatch"
          ? "100 (superseded)"
          : n,
        "|",
        ...[...variants].map(
          (v) =>
            `${match
              .filter((r) => r.variant === v)
              .map(
                (r) =>
                  (r.latency.p95 ?? r.latency.max).toFixed(1) +
                  (r.pass ? "" : " fail"),
              )
              .join(" / ")} |`,
        ),
      );
    }
}
if (import.meta.main) {
  check("baseline", "A");
  check("idle", "ARDB", ["idle"], [25]);
  check("comparison", "ABC");
  check("repeat", "ABC", ["burst"], [25]);
  check("dispatch", "ABC", ["idle"], [100]);
  check("delay", "ABC", ["slow"], [25]);
  check("slow", "ABC", ["slow"], [25]);
  check("burst", "ABC", ["burst"], [25]);
}
