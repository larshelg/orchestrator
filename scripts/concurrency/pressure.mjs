import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { AcpRuns } from "../../dist/acp-runs.js";
import { Queue } from "./writer.mjs";
import { clock, fixture, integrity } from "./fixture.mjs";

export async function pressure() {
  return fixture(async ({ s, start }) => {
    const reviewer = randomUUID();
    s.register(reviewer, undefined, "Lead");
    new AcpRuns(s).setEnabled(reviewer, true);
    function assign() {
      const worker = randomUUID(),
        task = s.create(reviewer, "Task", "Check").taskId;
      const attempt = s.assign(reviewer, task, worker, "Worker").attemptId;
      s.claim(worker, attempt);
      return { worker, task, attempt, reviewer };
    }
    const current = assign(),
      victim = assign();
    const queue = new Queue(await start({ variant: "C" }));
    const commands = Array.from({ length: 180 }, (_, id) => ({
      op: "progress",
      id,
      ...(id === 10 ? victim : current),
      detail: String(id),
    }));
    commands.push(
      { ...victim, id: 180, op: "cancel" },
      { reviewer, id: 181, op: "revoke" },
    );
    const begin = clock();
    const results = await Promise.all(
      commands.map(async (cmd) => {
        const result = await queue.submit(cmd);
        assert.equal(result.id, cmd.id);
        return { ...result, ms: clock() - begin };
      }),
    );
    assert.equal(queue.peak, 128);
    const controls = results.slice(-2);
    for (const r of controls) assert(r.value && r.commits === 1 && r.ms < 500);
    assert(controls[1].started < results[1].started);
    assert.equal(
      s.inspectAttempt(reviewer, victim.attempt).taskState,
      "cancelled",
    );
    assert.equal(s.one("SELECT count(*) n FROM acp_reviewers").n, 0);
    assert(results[10].error && results[10].commits === 0);
    const accepted = results
      .slice(0, 180)
      .filter((r) => r.value)
      .map((r) => String(r.id));
    const overload = results.filter((r) => r.error === "overload").length;
    assert.equal(overload, 53);
    assert.equal(accepted.length, 126);
    assert.deepEqual(
      s
        .all(
          "SELECT detail,attempt_id FROM events WHERE kind='progress' ORDER BY id",
        )
        .map((r) => [r.detail, r.attempt_id]),
      accepted.map((id) => [id, current.attempt]),
    );
    const denied = await queue.submit({
      ...current,
      id: 182,
      op: "progress",
      worker: victim.worker,
      detail: "wrong",
    });
    assert(denied.error && denied.commits === 0);
    assert.equal(
      s.inspectAttempt(reviewer, current.attempt).attempt.progress,
      accepted.at(-1),
    );
    assert.deepEqual(s.inbox(reviewer), []);
    integrity(s);
    return {
      scheduled: 183,
      committed: accepted.length + 2,
      overload,
      denied: 2,
      unresolved: 0,
      peak: queue.peak,
      cancelMs: controls[0].ms,
      revokeMs: controls[1].ms,
      lastMs: results[126].ms,
    };
  });
}

// Performance samples only. The board has no dependency on this database.
async function telemetry(batch) {
  return fixture(async ({ s, dir }) => {
    const db = new DatabaseSync(join(dir, "samples.sqlite"));
    const pending = [],
      sizes = [];
    let timer;
    try {
      db.exec(
        "PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; CREATE TABLE sample(id INTEGER PRIMARY KEY,ms REAL)",
      );
      const insert = db.prepare("INSERT INTO sample VALUES(?,?)");
      function flush() {
        clearTimeout(timer);
        if (!pending.length) return;
        sizes.push(pending.length);
        db.exec("BEGIN IMMEDIATE");
        for (const id of pending) insert.run(id, id / 100);
        db.exec("COMMIT");
        pending.length = 0;
      }
      function add(id) {
        if (!pending.length && batch) timer = setTimeout(flush, 50);
        pending.push(id);
        if (!batch || pending.length === 100) flush();
      }
      const begin = clock();
      for (let id = 0; id < 240; id++) add(id);
      const producerMs = clock() - begin;
      await sleep(75);
      assert.deepEqual(sizes, batch ? [100, 100, 40] : Array(240).fill(1));
      assert.equal(db.prepare("SELECT count(*) n FROM sample").get().n, 240);
      for (let id = 240; id < 250; id++) add(id);
      // Simulate shutdown without a final flush.
      clearTimeout(timer);
      const retained = db.prepare("SELECT count(*) n FROM sample").get().n;
      assert.equal(retained, batch ? 240 : 250);
      integrity(s);
      return {
        batch,
        producerMs,
        commits: sizes.length,
        retained,
        lost: 250 - retained,
      };
    } finally {
      clearTimeout(timer);
      db.close();
    }
  });
}
if (import.meta.main) {
  for (let i = 0; i < 3; i++)
    console.log(
      JSON.stringify({
        pressure: await pressure(),
        immediate: await telemetry(false),
        batched: await telemetry(true),
      }),
    );
}
