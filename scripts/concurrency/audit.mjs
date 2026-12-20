// Recompute the aggregate verdict from saved measurements without a board.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const loads = [1, 5, 10, 25, 50, 100];
const full = ["idle", "fixed", "steady", "burst", "busy", "reader", "slow"];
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
    const calls =
      shape === "idle"
        ? n + Math.min(n, 4) + 2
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
    let samples = 0;
    for (const op of Object.values(r.byOp)) {
      samples += op.latency.n;
      for (const d of Object.values(op)) {
        assert.equal(d.n, op.latency.n);
        assert(Number.isFinite(d.max) && d.p50 <= d.max);
        if (d.n >= 20) assert(d.p50 <= d.p95 && d.p95 <= d.max);
        if (d.n >= 100) assert(d.p95 <= d.p99 && d.p99 <= d.max);
      }
    }
    assert.equal(samples, calls);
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
        (runner ? 0 : 2) + (delivery ? 0 : n + Math.min(n, 4)),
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
        n,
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
check("baseline", "A");
check("idle", "ARDB", ["idle"], [25]);
check("comparison", "ABC");
check("repeat", "ABC", ["burst"], [25]);
