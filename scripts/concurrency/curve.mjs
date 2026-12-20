import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import {
  copyFileSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { Store } from "../../dist/store.js";
import { AcpRuns } from "../../dist/acp-runs.js";
import { digest } from "../../dist/workspace-files.js";
import {
  clock,
  fixture,
  host,
  integrity,
  reconcile,
  settings,
} from "./fixture.mjs";

import { Queue } from "./writer.mjs";
const loads = [1, 5, 10, 25, 50, 100];
const shapes = ["idle", "fixed", "steady", "burst"];
const stress = ["busy", "reader", "slow"];
const seed = 89;
function snapshot(file, n) {
  const s = new Store(file, Date.now, join(file, ".."));
  const owner = randomUUID(),
    reviewers = [owner],
    jobs = [];
  try {
    settings(s);
    s.register(owner, undefined, "Lead");
    new AcpRuns(s).setEnabled(owner, true);
    for (let i = 1; i < Math.min(n, 4); i++) {
      const id = randomUUID();
      const { attemptId } = s.delegate(
        owner,
        "Team",
        "Scope",
        "Check",
        id,
        "Reviewer",
      );
      s.claim(id, attemptId);
      reviewers.push(id);
    }
    for (let i = 0; i < n; i++) {
      const reviewer = reviewers[i % reviewers.length],
        worker = randomUUID();
      const task = s.create(reviewer, "Task", "Check").taskId;
      const attempt = s.assign(reviewer, task, worker, "Worker").attemptId;
      s.claim(worker, attempt);
      jobs.push({ task, worker, reviewer, attempt });
    }
    integrity(s);
    return { owner, reviewers, jobs };
  } finally {
    s.db.close();
  }
}

export function schedule(shape, { jobs, owner, reviewers }) {
  const list = [];
  const add = (op, at, lane, job, detail) =>
    list.push({
      id: list.length,
      op,
      at: Math.floor(at),
      lane: lane % 8,
      ...job,
      detail,
    });
  if (shape === "idle") {
    for (const at of [0, 500]) add("tick", at, 0, { reviewer: owner });
    for (const [i, job] of jobs.entries())
      add("target", 0, 1 + (i % reviewers.length) + Math.floor(i / 64), job);
    for (const [i, reviewer] of reviewers.entries())
      add("inbox", 0, 1 + i, { reviewer });
  } else if (shape === "fixed") {
    for (let i = 0; i < 100; i++)
      add("progress", i * 10, i, jobs[(i + seed) % jobs.length], `p${i}`);
  } else {
    if (shape === "slow") add("publish", 0, 7, { reviewer: owner });
    if (shape === "busy") add("inbox", 550, 7, { reviewer: owner });
    for (const [i, job] of jobs.entries()) {
      const offset =
        shape === "steady"
          ? (((i + seed) % jobs.length) * 240) / jobs.length
          : 0;
      add("progress", 20 + offset, i, job, `p${i}`);
      add("report", 320 + offset, i, job);
      add("review", 650 + offset, reviewers.indexOf(job.reviewer), job);
    }
  }
  return list.sort((a, b) => a.at - b.at || a.id - b.id);
}

const round = (x) => Math.round(x * 1000) / 1000;
export function distribution(xs) {
  assert(xs.length && xs.every(Number.isFinite));
  const ordered = xs.toSorted((a, b) => a - b),
    n = ordered.length;
  const at = (q) => round(ordered[Math.ceil(n * q) - 1]);
  return {
    n,
    p50: at(0.5),
    p95: n >= 20 ? at(0.95) : undefined,
    p99: n >= 100 ? at(0.99) : undefined,
    max: at(1),
  };
}
const sum = (xs, key) => xs.reduce((n, x) => n + (x[key] ?? 0), 0);
function summarize(rows) {
  const totals = [
    "requests",
    "locks",
    "commits",
    "implicit",
    "rows",
    "publication",
  ].map((k) => [k, round(sum(rows, k))]);
  const byOp = Object.fromEntries(
    Object.entries(Object.groupBy(rows, (x) => x.op)).map(([op, group]) => [
      op,
      Object.fromEntries(
        [
          "latency",
          "queue",
          "writerQueue",
          "transport",
          "wait",
          "body",
          "commit",
          "implicitMs",
        ].map((k) => [k, distribution(group.map((x) => x[k]))]),
      ),
    ]),
  );
  return {
    ...Object.fromEntries(totals),
    byOp,
    latency: distribution(rows.map((x) => x.latency)),
  };
}
function verify(s, shape, model, rows, root) {
  const { jobs, owner } = model;
  const expected = rows
    .filter((x) => x.op === "progress")
    .map((x) => [x.attempt, x.detail])
    .sort();
  const actual = s
    .all("SELECT attempt_id,detail FROM events WHERE kind='progress'")
    .map((x) => [x.attempt_id, x.detail])
    .sort();
  assert.deepEqual(actual, expected);
  if (shape === "idle" || shape === "fixed") {
    integrity(s);
    assert.equal(s.one("SELECT count(*) n FROM messages").n, 0);
    for (const job of jobs) {
      const current = s.inspectAttempt(job.reviewer, job.attempt);
      assert.equal(current.taskState, "running");
      assert.equal(current.attempt.worker, job.worker);
    }
    if (shape === "idle")
      assert(
        s.one("SELECT expires FROM acp_runners WHERE reviewer=?", owner)
          .expires > Date.now(),
      );
  } else reconcile(s, jobs);
  assert.equal(s.one("SELECT count(*) n FROM desktop_sends").n, 0);
  assert.equal(s.one("SELECT coalesce(sum(tries),0) n FROM deliveries").n, 0);
  if (shape === "slow")
    assert.equal(
      digest(readFileSync(join(root, "probe"), "utf8")),
      digest("published"),
    );
}
async function run(shape, variant, model, source) {
  return fixture(
    async ({ s, start, file, root, settings }) => {
      const { owner, jobs } = model;
      const commands = schedule(shape, model);
      const writer = variant === "C" ? await start({ variant }) : undefined;
      const queue = writer ? new Queue(writer) : undefined;
      const lanes = await Promise.all(
        Array.from({ length: 8 }, () => start({ variant }, queue)),
      );
      const ask = (cmd) => lanes[cmd.lane].request(cmd);
      if (shape === "idle")
        assert((await ask({ op: "setup", lane: 0, reviewer: owner })).value);
      if (shape === "busy") s.hook(owner, "busy", "UserPromptSubmit");
      const wal = () =>
        statSync(`${file}-wal`, { throwIfNoEntry: false })?.size ?? 0;
      const checkpoint = () => ({ ...s.one("PRAGMA wal_checkpoint(PASSIVE)") });
      s.one("PRAGMA wal_checkpoint(TRUNCATE)");
      if (shape === "reader") {
        s.db.exec("BEGIN");
        s.one("SELECT count(*) FROM events");
      }
      const usage = async () => [
        process.resourceUsage(),
        ...(await Promise.all(
          (writer ? [...lanes, writer] : lanes).map((l) =>
            l.request({ op: "usage" }),
          ),
        )),
      ];
      const before = await usage(),
        base = clock(),
        reports = new Map(),
        updates = new Map();
      const results = await Promise.all(
        commands.map(async (cmd) => {
          const due = base + cmd.at;
          while (clock() < due) await sleep(Math.max(1, due - clock()));
          if (cmd.op === "report") await updates.get(cmd.attempt);
          if (cmd.op === "review") {
            const { value } = await reports.get(cmd.attempt);
            cmd.receipt = value;
          }
          const sent = clock();
          const result = ask(cmd);
          if (cmd.op === "progress") updates.set(cmd.attempt, result);
          if (cmd.op === "report") reports.set(cmd.attempt, result);
          const r = await result;
          if (writer) assert.equal(r.id, cmd.id);
          assert.ifError(r.error);
          assert(r.value);
          return {
            ...cmd,
            ...r,
            transport: Math.max(
              0,
              clock() - sent - r.elapsed - (r.writerQueue ?? 0),
            ),
            writerQueue: r.writerQueue ?? 0,
            queue: Math.max(0, r.started - due),
            latency: clock() - due,
          };
        }),
      );
      const duration = Math.max(1000, clock() - base);
      const after = await usage();
      const cpuMs = round(
        ["userCPUTime", "systemCPUTime"].reduce(
          (v, k) => v + sum(after, k) - sum(before, k),
          0,
        ) / 1000,
      );
      const peakKiB = sum(after, "maxRSS");
      const walBytes = wal();
      let pinned;
      if (shape === "reader") {
        pinned = await (writer ?? lanes[0]).request({ op: "checkpoint" });
        assert(pinned.checkpointed < pinned.log);
        s.db.exec("COMMIT");
      }
      const end = checkpoint();
      assert.equal(end.log, end.checkpointed);
      for (const job of jobs)
        job.receipt = results.find(
          (x) => x.op === "report" && x.attempt === job.attempt,
        )?.value;
      verify(s, shape, model, results, root);
      const stats = summarize(results),
        l = stats.latency;
      const pass =
        (l.p95 ?? l.max) <= 100 &&
        (l.p99 ?? 0) <= 250 &&
        l.max <= 500 &&
        cpuMs <= 1000 &&
        peakKiB <= 2097152 &&
        walBytes <= 33554432;
      return {
        shape,
        variant,
        n: jobs.length,
        seed,
        settings,
        queuePeak: queue?.peak,
        lanes: lanes.length,
        activeLanes: new Set(commands.map((c) => c.lane)).size,
        scheduled: commands.length,
        attempted: results.length,
        acknowledged: results.length,
        rejected: 0,
        timedOut: 0,
        busy: 0,
        unresolved: 0,
        retries: 0,
        ops: round((results.length * 1000) / duration),
        cpuMs,
        peakKiB,
        walBytes,
        pinned,
        end,
        ...stats,
        pass,
      };
    },
    (file) => copyFileSync(source, file),
  );
}
export async function matrix(
  variants,
  sizes = loads,
  patterns = [...shapes, ...stress],
  emit = console.log,
) {
  const dir = mkdtempSync(join(tmpdir(), "curve-89-"));
  try {
    for (const n of sizes) {
      const file = join(dir, String(n)),
        model = snapshot(file, n);
      for (const shape of patterns) {
        if (stress.includes(shape) && n !== 25) continue;
        for (const repeat of [0, 1, 2]) {
          for (const variant of repeat === 2
            ? variants.toReversed()
            : variants) {
            const row = await run(shape, variant, structuredClone(model), file);
            if (repeat) emit(JSON.stringify({ ...row, repeat }));
          }
        }
      }
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
if (import.meta.main) {
  const [variants = "A", size, pattern] = process.argv.slice(2);
  assert(/^[ARDBC]+$/.test(variants));
  if (size) assert(loads.includes(Number(size)));
  if (pattern) assert([...shapes, ...stress].includes(pattern));
  console.log(JSON.stringify({ host: host() }));
  await matrix(
    [...variants],
    size ? [Number(size)] : undefined,
    pattern ? [pattern] : undefined,
  );
}
