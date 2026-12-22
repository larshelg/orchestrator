// Stage 16.7 characterization. Disposable boards, simulated time, recording sender.
// Each process exit is observed by the harness. Only the named supervision cases
// forward it to the listener. No filesystem watcher or periodic scan is running.

import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { host, restart } from "./dot-deadline-probe.mjs";
import { crashWriter, fixture } from "./dot-delivery-probe.mjs";

const evidence = JSON.stringify([{ path: "file.js", line: 1 }]);
function finish(a) {
  if (a.directory) {
    writeFileSync(join(a.directory, "file.js"), "// reviewed");
    a.store.workspaces.capture(a.worker, a.attemptId, true);
  }
  return a.store.finish(a.worker, a.attemptId, "completed", "Done", evidence)
    .messageId;
}
function accept(f, id) {
  const { route, reviewer, access } = f;
  assert(route.read(reviewer, access).reports.some((r) => r.id === id));
  route.decide(reviewer, { ...access, messageId: id, decision: "accept" });
}
function seen(h, b) {
  return h.state.inbox.find(
    (m) => m.attempt === b.attemptId && m.kind === "completed",
  );
}

async function settle(f, h, workers) {
  const { db, reviewer, owner, events } = f;
  await h.signal();
  assert.equal(h.state.step, "submit");
  assert.deepEqual(db.inbox(reviewer), []);
  for (const w of workers)
    assert.equal(
      db.one(
        "SELECT count(*) n FROM events WHERE kind='accept' AND attempt_id=?",
        w.attemptId,
      ).n,
      1,
    );
  assert.equal(new Set(events).size, events.length);
  // Local scripted owner control. This is not an ACP/cloud integration.
  const receipt = db.finish(
    reviewer,
    h.state.objective.attempt,
    "completed",
    "Checked",
    evidence,
  );
  db.acknowledge(owner, receipt.messageId, "accept", "Verified");
  await h.signal();
  assert.equal(h.due, undefined);
  assert.equal(h.state.step, "owner");
  await h.quiet(900000);
  h.stop();
}
export async function pair(state, managed) {
  await fixture(2, async (f) => {
    const { clock, file, events, db, reviewer } = f;
    const t = clock.now;
    const a = await f.worker(managed),
      b = await f.worker(false);
    const h = host(f);
    await h.signal();
    await h.advance(t + 35000);
    const blocked = state === "blocked";
    const message = blocked
      ? a.store.progress(a.worker, a.attemptId, "Question", true).messageId
      : finish(a);
    await h.signal();
    if (state === "accepted") {
      accept(f, message);
      await h.signal();
    }
    const hidden = blocked && !managed;
    assert.equal(events.length, hidden ? 0 : 1);
    assert.equal(h.due, t + 60000);
    await h.advance(t + 45000);
    await crashWriter(file, b, clock.now);
    await h.quiet(14999);
    assert(!seen(h, b));
    await h.advance(t + 60000);
    const row = seen(h, b);
    assert(row);
    const pending = state === "pending" || (blocked && managed);
    assert.equal(row.tries, pending ? 0 : 1);
    assert.equal(events.length, state === "accepted" ? 2 : 1);
    if (pending) {
      // Discovery does not break A's existing inbox reminder lease.
      assert.equal(events.length, 1);
      assert.equal(h.due, t + 155000);
      assert(
        f.route.read(reviewer, f.access).reports.some((r) => r.id === row.id),
      );
      await h.quiet(94999);
      await h.advance(t + 155000);
      assert.equal(seen(h, b).tries, 1);
    }
    if (state === "pending") {
      assert.equal(events.length, 2);
      accept(f, message);
    }
    accept(f, row.id);
    if (blocked) {
      assert.equal(
        db.one("SELECT tries FROM deliveries WHERE message_id=?", message)
          .tries,
        managed ? 2 : 0,
      );
      await h.signal();
      assert.equal(h.state.step, managed ? "review" : "inspect inbox");
      let answer;
      if (managed) {
        answer = await f.route.answer(reviewer, {
          ...f.access,
          messageId: message,
          answer: "Continue",
        });
        assert.equal((await a.deliver()).state, "queued");
      } else {
        // Ordinary text mail stays outside the hosted Desktop grant.
        db.acknowledge(reviewer, message, "ack", "");
        answer = db.send(reviewer, a.worker, "Continue");
      }
      a.store.acknowledge(a.worker, answer.messageId, "ack", "");
      a.store.progress(a.worker, a.attemptId, "Continuing");
      const result = finish(a);
      await h.signal();
      accept(f, result);
    }
    assert.equal(events.length, blocked && managed ? 3 : 2);
    // The owner cannot integrate an unverified workspace in this delivery fixture.
    if (managed) {
      await h.signal();
      assert.equal(h.state.step, "submit");
      assert.deepEqual(db.inbox(reviewer), []);
      await h.quiet(f.grant.expires - clock.now - 1);
      h.stop();
    } else await settle(f, h, [a, b]);
    console.log({ state, managed, discovered: 60 });
  });
}

// The observer must already own the writer or its operation. Even an
// abnormal return is a reason to re-read SQLite, never a reason to resend.
async function observed(h, operation) {
  try {
    await operation();
  } finally {
    await h.signal();
  }
}

export async function staggered(unclaimed) {
  await fixture(2, async (f) => {
    const { db, reviewer, clock, file, events } = f;
    const t = clock.now;
    const a = await f.worker(false);
    const h = host(f);
    await h.signal();
    await h.advance(t + 20000);
    let b;
    if (unclaimed) {
      const worker = randomUUID();
      const task = db.create(reviewer, "Later", "Verify").taskId;
      b = {
        worker,
        attemptId: db.assign(reviewer, task, worker, "Waiting Worker")
          .attemptId,
      };
    } else b = await f.worker(false);
    await h.signal();
    await h.advance(t + 60000);
    assert.deepEqual(h.state.overdue, [a.attemptId]);
    assert.equal(h.due, t + 80000);
    await h.advance(t + 65000);
    if (!unclaimed) await crashWriter(file, b, clock.now);
    await h.quiet(14999);
    await h.advance(t + 80000);
    if (unclaimed) {
      assert.deepEqual(h.state.overdue, [a.attemptId, b.attemptId]);
      assert.equal(h.due, f.grant.expires);
      await h.quiet(60000);
      assert.equal(events.length, 0);
      console.log("Two holds, no recheck after 60 and 80");
      h.stop();
      return;
    }
    assert.deepEqual(h.state.overdue, [a.attemptId]);
    assert.equal(seen(h, b).tries, 1);
    assert.equal(events.length, 1);
    await h.advance(t + 81000);
    await observed(h, () => crashWriter(file, a, clock.now));
    assert.deepEqual(h.state.overdue, []);
    assert.equal(seen(h, a).tries, 0);
    assert.equal(h.due, t + 200000);
    assert.equal(events.length, 1);
    accept(f, seen(h, a).id);
    accept(f, seen(h, b).id);
    await settle(f, h, [a, b]);
    console.log("Staggered, B found at 80 and late A at 81, one wake");
  });
}

async function late(mode) {
  await fixture(1, async (f) => {
    const { clock, file, events, db, reviewer } = f;
    const t = clock.now;
    const a = await f.worker(false);
    const h = host(f);
    await h.signal();
    if (mode === "straddle") {
      await h.advance(t + 59999);
      a.store.db.exec("BEGIN IMMEDIATE");
      a.store.finishInTransaction(
        a.worker,
        a.attemptId,
        "completed",
        "Last write",
        evidence,
      );
    }
    await h.advance(t + 60000);
    assert.deepEqual(h.state.overdue, [a.attemptId]);
    assert.equal(h.due, f.grant.expires);
    await h.quiet(mode === "straddle" ? 1 : 240000);
    const at = clock.now - t;
    if (mode === "unobserved") {
      await crashWriter(file, a, clock.now);
      await h.quiet(f.grant.expires - 1 - clock.now);
      assert.equal(events.length, 0);
      assert(!seen(h, a));
      assert.equal(db.inbox(reviewer).length, 1);
      console.log("Unobserved exit, unseen through 899.999");
      await h.signal();
    } else if (mode === "restart") {
      h.stop();
      await crashWriter(file, a, clock.now);
      assert.equal(events.length, 0);
      const fresh = await restart(f, a);
      try {
        const next = host(fresh);
        await next.signal();
        await next.signal();
        assert.equal(seen(next, a).tries, 1);
        assert.equal(events.length, 1);
        accept(fresh, seen(next, a).id);
        await settle(fresh, next, [a]);
        assert.equal(
          fresh.db.one("PRAGMA integrity_check").integrity_check,
          "ok",
        );
        assert.deepEqual(fresh.db.all("PRAGMA foreign_key_check"), []);
        console.log("Reopened and paired, one wake and one decision");
      } finally {
        fresh.route.stop();
        fresh.db.db.close();
      }
      return;
    } else if (mode === "expired") {
      await h.advance(f.grant.expires);
      await observed(h, () => crashWriter(file, a, clock.now));
      assert.equal(events.length, 0);
      assert.equal(h.state.step, "pair");
      assert.equal(seen(h, a).tries, 0);
      assert.throws(() => f.route.read(reviewer, f.access), /suspended/);
      assert.equal(h.due, undefined);
      await h.quiet(900000);
      console.log("Expired, pending with no wake");
      return;
    } else {
      if (mode === "lost-response") {
        await assert.rejects(
          observed(h, () => {
            finish(a);
            throw Error("Response lost after commit");
          }),
          /Response lost/,
        );
      } else
        await observed(h, () => {
          if (mode === "straddle") return a.store.db.exec("COMMIT");
          if (mode === "live") return finish(a);
          return crashWriter(
            file,
            a,
            clock.now,
            mode === "rollback" ? "rollback" : "commit",
          );
        });
      assert.equal(clock.now - t, at);
      if (mode === "rollback") {
        assert(!seen(h, a));
        assert.equal(events.length, 0);
        assert.equal(db.inbox(reviewer).length, 0);
        assert.deepEqual(h.state.overdue, [a.attemptId]);
        await h.quiet(f.grant.expires - clock.now - 1);
        console.log("Observed exit before commit, hold retained");
        h.stop();
        return;
      }
      console.log({ mode, at, wakes: events.length });
    }
    assert.equal(seen(h, a).tries, 1);
    await h.signal();
    assert.equal(events.length, 1);
    accept(f, seen(h, a).id);
    await settle(f, h, [a]);
  });
}
if (import.meta.main) {
  for (const managed of [false, true])
    for (const state of ["accepted", "pending", "blocked"])
      await pair(state, managed);
  await staggered(false);
  await staggered(true);
  for (const mode of [
    "unobserved",
    "exit",
    "rollback",
    "straddle",
    "live",
    "lost-response",
    "restart",
    "expired",
  ])
    await late(mode);
}
