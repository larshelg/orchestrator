import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { fixture, host, reconcile } from "./fixture.mjs";

async function workflow(plain, controls) {
  return fixture(async ({ s, start, settings }) => {
    const reviewer = randomUUID(),
      worker = randomUUID();
    s.register(reviewer, undefined, "Lead");
    const job = {
      reviewer,
      worker,
      task: s.create(reviewer, "Task", "Check").taskId,
    };
    const [lead, client] = await Promise.all([
      start({ plain }),
      start({ plain }),
    ]);
    const samples = [];
    async function call(actor, op) {
      const result = await actor.request({ ...job, op });
      assert.ifError(result.error);
      samples.push({ op, ...result });
      return result.value;
    }
    job.attempt = await call(lead, "assign");
    assert.equal(await call(client, "claim"), job.task);
    let wait, busy;
    if (controls) {
      const holder = await start();
      await holder.request({ op: "hold", ms: 150 });
      wait = await client.request({ ...job, op: "progress", detail: "saved" });
      assert(
        wait.value &&
          wait.wait >= 100 &&
          wait.locks === 1 &&
          wait.body < wait.wait,
      );
      const observed = () => s.inspectAttempt(reviewer, job.attempt);
      const before = observed();
      await client.request({ op: "timeout" });
      await holder.request({ op: "hold", ms: 200 });
      busy = await client.request({
        ...job,
        op: "progress",
        detail: "forbidden",
      });
      assert.equal(busy.error, "busy");
      assert(
        busy.wait >= 45 &&
          busy.wait < 180 &&
          busy.locks === 0 &&
          busy.rows === 0,
      );
      assert.deepEqual(observed(), before);
      await holder.request({ op: "ready" });
    }
    await call(client, "report"); // Lose the response at the caller.
    job.receipt = await call(lead, "inspect");
    assert.equal(job.receipt, 1);
    assert.equal(await call(lead, "review"), "accept");
    reconcile(s, [job]);
    if (controls) {
      s.db.exec("BEGIN IMMEDIATE");
      try {
        s.run("DELETE FROM deliveries WHERE message_id=?", job.receipt);
        assert.throws(() => reconcile(s, [job]), /missing receipt/);
        s.run("DELETE FROM messages WHERE id=?", job.receipt);
        assert.throws(() => reconcile(s, [job]), /missing receipt/);
      } finally {
        s.db.exec("ROLLBACK");
      }
      reconcile(s, [job]);
    }
    return { settings, samples, wait, busy };
  });
}
export async function control() {
  const runs = [];
  for (const plain of [true, false, false, true, true, false]) {
    const { samples } = await workflow(plain, false);
    runs.push({ plain, ms: samples.reduce((n, x) => n + x.elapsed, 0) });
  }
  return {
    host: host(),
    runs,
    ...(await workflow(false, true)),
    missing: "rejected",
    cleanup: true,
  };
}
if (import.meta.main) console.log(JSON.stringify(await control(), null, 2));
