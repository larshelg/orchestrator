// Offline Stage 16.7 experiment only. One claimed attempt, no real sender.
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { existsSync } from "node:fs";
import { dirname } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { RequestBoard } from "../dist/dot-requests.js";
import { crashWriter, fixture, observe } from "./dot-delivery-probe.mjs";
import { followReview, reviewRoute } from "./dot-recovery.mjs";

const bound = 60_000;
const idle = 900_000;

// Only the clock and sender are scripted. The candidate selects all deadlines.
export function host(f, { observe = false } = {}) {
  const { db, clock, grant, route } = f;
  let state,
    timer,
    checks = 0,
    sql = 0;
  const prepare = db.db.prepare.bind(db.db);
  db.db.prepare = (...args) => {
    sql++;
    return prepare(...args);
  };
  const follow = followReview(
    {
      // Keep the original lost-notification cases as negative controls.
      db: observe ? db : undefined,
      async reconcile() {
        checks++;
        await route.publish(async ({ id, reference }) => {
          assert.equal(reference, grant.reference);
          f.events.push(id);
          return true;
        });
        return route.inspect(grant.expires - clock.now);
      },
    },
    (s) => {
      state = s;
    },
    {
      setTimeout(fn, ms) {
        assert(ms > 0 && !timer);
        timer = { fn, at: clock.now + ms };
        return timer;
      },
      clearTimeout() {
        timer = undefined;
      },
    },
  );
  return {
    ...follow,
    get checks() {
      return checks;
    },
    get due() {
      return timer?.at;
    },
    get state() {
      return state;
    },
    async advance(to) {
      assert(to >= clock.now);
      while (timer && timer.at <= to) {
        clock.now = timer.at;
        await timer.fn();
      }
      clock.now = to;
    },
    async quiet(ms) {
      const before = [checks, sql];
      assert(sql > 0);
      await this.advance(clock.now + ms);
      assert.deepEqual([checks, sql], before);
    },
  };
}

export async function restart(f, a) {
  // Only SQLite touches its sidecars. Keep the directory observer open.
  const wal = `${f.file}-wal`;
  assert(existsSync(wal));
  f.route.stop();
  a.store.db.close();
  f.db.db.close();
  assert(!existsSync(wal));
  const db = new RequestBoard(f.file, "existing", () => f.clock.now);
  try {
    const pair = db.pairReviewer(f.id, f.reviewer);
    const grant = pair.confirm(f.operator, pair.challenge);
    const route = reviewRoute(grant, () => true);
    const access = {
      queue: grant.queue,
      reference: grant.reference,
      proof: pair.proof,
    };
    assert.throws(
      () => route.read(f.reviewer, f.access),
      /Request unavailable/,
    );
    assert(existsSync(wal));
    return { ...f, db, grant, route, access };
  } catch (error) {
    db.db.close();
    throw error;
  }
}

// Use actual synchronous ENOENT, plus both reproducible forms of EMFILE.
// A separate read-only check can exercise the host's actual watch behavior.
function exhausted() {
  return Object.assign(new Error("watch unavailable"), { code: "EMFILE" });
}
function asyncFailure() {
  const source = new EventEmitter();
  source.close = () => {};
  queueMicrotask(() => source.emit("error", exhausted()));
  return source;
}

async function settle(f, h, a, sentAt = f.clock.now) {
  const { db, reviewer, access, route, events, owner } = f;
  assert.equal(events.length, 1);
  const [message] = db.inbox(reviewer);
  assert.equal(message.attempt_id, a.attemptId);
  assert.equal(h.state.step, "review");
  const delivery = db.one(
    "SELECT * FROM deliveries WHERE message_id=?",
    message.id,
  );
  assert.equal(delivery.state, "awaiting_ack");
  assert.equal(delivery.tries, 1);
  assert.equal(delivery.next_at, sentAt + 120000);
  assert.equal(h.due, Math.min(delivery.next_at, f.grant.expires));
  await h.signal();
  assert.equal(events.length, 1);
  const read = route.read(reviewer, access);
  assert.deepEqual(
    read.reports.map((r) => r.id),
    [message.id],
  );
  route.decide(reviewer, {
    ...access,
    messageId: message.id,
    decision: "accept",
  });
  await h.signal();
  assert.equal(h.state.step, "submit");
  const result = db.finish(
    reviewer,
    h.state.objective.attempt,
    "completed",
    "Reviewed",
    "Evidence",
  );
  db.acknowledge(owner, result.messageId, "accept", "Verified");
  await h.signal();
  assert.equal(h.state.step, "owner");
  assert.equal(h.due, undefined);
  assert.equal(events.length, 1);
  assert.equal(
    db.one(
      "SELECT count(*) n FROM events WHERE kind='accept' AND attempt_id=?",
      a.attemptId,
    ).n,
    1,
  );
  await h.quiet(idle);
}
async function probe(mode) {
  await fixture(1, async (original) => {
    let f = original;
    const { clock, events, file } = f;
    const a = await f.worker(false);
    const t = clock.now;
    let h = host(f);
    const errors = [];
    const directory = dirname(file);
    const replacement = mode.startsWith("replace");
    let wal = 0,
      forward = false,
      pending = Promise.resolve();
    const open =
      mode === "throw"
        ? () => {
            throw exhausted();
          }
        : mode === "emit"
          ? asyncFailure
          : undefined;
    const close = observe(
      mode === "missing" ? `${directory}/missing` : directory,
      (_event, name) => {
        if (name !== "board.sqlite-wal") return;
        wal++;
        if (forward) pending = pending.then(() => h.signal());
      },
      (code) => errors.push(code),
      open,
    );
    try {
      await h.signal();
      if (mode === "missing") assert.deepEqual(errors, ["ENOENT"]);
      if (open) assert.deepEqual(errors, ["EMFILE"]);
      assert.equal(h.due, t + 30000);
      await h.advance(t + 35000);
      assert.equal(h.state.step, "inspect missing report");
      assert.equal(h.due, t + bound);
      if (replacement) {
        h.stop();
        f = await restart(f, a);
        h = host(f);
        await h.signal();
        assert.equal(h.due, t + bound);
        await sleep(150);
        wal = 0;
        forward = mode === "replace";
      }
      if (mode === "unrelated") {
        // A different recipient's committed inbox message also changes this WAL.
        const other = a.store.send(
          f.reviewer,
          f.owner,
          "Unrelated owner notice",
        );
        await h.signal();
        assert.equal(events.length, 0);
        assert.equal(h.due, t + bound);
        assert.equal(
          f.db.one(
            "SELECT tries FROM deliveries WHERE message_id=?",
            other.messageId,
          ).tries,
          0,
        );
        a.store.acknowledge(f.owner, other.messageId, "ack", "");
      }
      if (mode === "near" || mode === "straddle" || mode === "progress")
        await h.advance(t + bound - 1);
      if (mode === "progress") {
        a.store.progress(a.worker, a.attemptId, "Finishing");
        await h.signal();
        assert.equal(h.due, t + bound);
      }
      if (mode === "late" || mode === "held") {
        await h.advance(t + bound);
        assert.equal(h.state.step, "inspect missing report");
        assert.deepEqual(h.state.overdue, [a.attemptId]);
        assert.equal(h.due, f.grant.expires);
        await h.advance(t + bound + 1);
      }
      if (mode === "early" || mode === "rollback" || mode === "straddle") {
        // Real uncommitted report. Inject only the early callback on another connection.
        a.store.db.exec("BEGIN IMMEDIATE");
        try {
          a.store.finishInTransaction(
            a.worker,
            a.attemptId,
            "completed",
            "Result",
            "file.js",
          );
          await h.signal();
          assert.equal(h.state.inbox.length, 0);
          assert.equal(events.length, 0);
          assert.equal(h.due, t + bound);
          if (mode === "straddle") {
            await h.advance(t + bound + 1);
            assert.deepEqual(h.state.overdue, [a.attemptId]);
            assert.equal(events.length, 0);
          }
        } finally {
          a.store.db.exec(mode === "rollback" ? "ROLLBACK" : "COMMIT");
        }
      } else if (mode !== "held") {
        await crashWriter(file, a, clock.now);
      }
      if (replacement) {
        await sleep(500);
        forward = false;
        await pending;
      }
      const sentAt = clock.now;
      if (mode === "duplicates" || mode === "serial") {
        const before = h.checks;
        if (mode === "duplicates")
          await Promise.all(Array.from({ length: 8 }, h.signal));
        else for (let i = 0; i < 8; i++) await h.signal();
        const next = h.due - t;
        const runs = h.checks - before;
        assert.equal(runs, mode === "duplicates" ? 2 : 8);
        assert.equal(events.length, 1);
        assert.equal(
          f.db.one("SELECT next_at FROM deliveries").next_at,
          t + 155000,
        );
        assert.equal(next, 155000);

        assert.equal(h.due, t + 155000);
        assert.equal(events.length, 1);
        console.log({ mode, runs, next, rechecked: h.due - t });
        await settle(f, h, a, sentAt);
        return;
      }
      if (
        mode === "late" ||
        mode === "held" ||
        mode === "rollback" ||
        mode === "straddle"
      ) {
        if (mode === "rollback") await h.advance(t + bound);
        assert.deepEqual(h.state.overdue, [a.attemptId]);
        assert.equal(h.due, f.grant.expires);
        await h.quiet(f.grant.expires - clock.now - 1);
        assert.equal(events.length, 0);
        const n = f.db.inbox(f.reviewer).length;
        assert.equal(n, mode === "late" || mode === "straddle" ? 1 : 0);
        console.log({
          mode,
          step: h.state.step,
          pending: n,
          untilExpiry: true,
        });
        if (n) {
          await h.signal();
          await settle(f, h, a);
        }
        return;
      }
      const fast = events.length > 0;
      if (!fast) {
        assert.equal(h.due, t + bound);
        await h.quiet(t + bound - 1 - clock.now);
        assert.equal(events.length, 0);
        await h.advance(t + bound);
      }
      const at = clock.now - t;
      const observation = {
        mode,
        errors,
        wal: replacement ? wal : undefined,
        fast,
        at,
      };
      await settle(f, h, a);
      console.log(observation);
    } finally {
      forward = false;
      close();
      await pending;
      h.stop();
      if (f !== original) {
        f.route.stop();
        try {
          assert.equal(
            f.db.one("PRAGMA integrity_check").integrity_check,
            "ok",
          );
          assert.deepEqual(f.db.all("PRAGMA foreign_key_check"), []);
        } finally {
          f.db.db.close();
        }
      }
    }
  });
}

if (import.meta.main) {
  if (process.argv[2] === "--watch-only") {
    let returned = false;
    const close = observe(
      ".",
      () => {},
      (code) => console.log({ returned, code }),
    );
    returned = true;
    await sleep(250);
    close();
  } else {
    for (const mode of [
      "lost",
      "missing",
      "throw",
      "emit",
      "early",
      "rollback",
      "replace",
      "replace-lost",
      "duplicates",
      "serial",
      "near",
      "unrelated",
      "progress",
      "held",
      "late",
      "straddle",
    ])
      await probe(mode);
  }
}
