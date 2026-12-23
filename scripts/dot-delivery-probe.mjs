// Stage 16.7 offline characterization. Never opens a configured board or starts a real sender.
// Run explicitly after a build. These checks now exercise the candidate.
import assert from "node:assert/strict";
import { tmpdir } from "node:os";
import { setTimeout as sleep } from "node:timers/promises";
import { pollInbox } from "../dist/dispatcher.js";
import {
  crashWriter,
  fixture,
  host,
  observe,
} from "./dot-delivery-fixture.mjs";

const question = "Which file should I check?";
const cite = JSON.stringify([{ path: "file.js", line: 1 }]);
const budget = 5000;

export async function blocked(order, interrupt = false) {
  await fixture(
    order === "alone" ? 1 : 2,
    async ({
      db,
      reviewer,
      worker,
      clock,
      route,
      grant,
      access,
      send,
      events,
      prompts,
      publish,
    }) => {
      const start = clock.now;
      const a = await worker(true);
      const b = order === "alone" ? undefined : await worker(false);
      const finish = () =>
        b.store.finish(b.worker, b.attemptId, "completed", "File checked", cite)
          .messageId;
      // SQLite serializes commits. Both are visible at the same instant before publication.
      let report;
      if (order === "report-first") report = finish();
      const blocker = a.store.progress(
        a.worker,
        a.attemptId,
        question,
        true,
      ).messageId;
      if (order === "blocker-first") report = finish();
      assert.equal(
        db.inbox(reviewer).find((m) => m.id === blocker).body,
        question,
      );
      const read = () => route.read(reviewer, access);
      const delivery = () =>
        db.one(
          "SELECT state,tries,next_at FROM deliveries WHERE message_id=?",
          blocker,
        );
      const desktopRefused = async () => {
        await assert.rejects(
          pollInbox(db, reviewer, send),
          /Reserved for Events/,
        );
      };
      await desktopRefused();
      assert(grant.reviewNotice());
      const first = await publish();
      await publish();
      assert.equal(first.count, b ? 2 : 1);
      assert.equal(events.length, 1);
      const view = read();
      assert.deepEqual(
        view.reports.map((r) => r.id),
        b ? [report] : [],
      );
      assert.deepEqual(view.blockers, [
        { id: blocker, attempt: a.attemptId, question },
      ]);
      assert.throws(
        () =>
          route.decide(reviewer, {
            ...access,
            messageId: blocker,
            decision: "accept",
          }),
        /Request unavailable/,
      );
      assert.equal(route.inspect(900000).step, "review");
      const initial = delivery().state;
      assert.equal(initial, "awaiting_ack");
      const accept = () =>
        route.decide(reviewer, {
          ...access,
          messageId: report,
          decision: "accept",
        });
      if (b && !interrupt) accept();
      assert.equal(route.next(), start + 120000);
      assert.equal(route.inspect(grant.expires - clock.now).delay, 60000);
      clock.now += 119999;
      await publish();
      assert.equal(events.length, 1);
      clock.now++;
      await desktopRefused();
      await publish();
      if (interrupt) accept();
      assert.equal(events.length, 2);
      assert.equal(new Set(events).size, events.length);
      assert(grant.reviewNotice());
      assert.deepEqual(read().reports, []);
      assert.deepEqual(
        db.inbox(reviewer).map((m) => m.id),
        [blocker],
      );
      const pending = delivery();
      assert.equal(pending.tries, 2);
      assert.equal(route.next(), start + 420000);
      assert.equal(route.inspect(grant.expires - clock.now).delay, 300000);
      assert.equal(await a.deliver(), undefined);
      const input = { ...access, messageId: blocker, answer: "Check file.js" };
      const reply = await route.answer(reviewer, input);
      assert.deepEqual(await route.answer(reviewer, input), reply);
      assert.equal(db.inbox(a.worker).length, 1);
      assert.equal(grant.reviewNotice(), undefined);
      assert.equal((await a.deliver()).state, "queued");
      assert.equal(await a.deliver(), undefined);
      assert.deepEqual(prompts, [
        {
          to: a.worker,
          text: `Check your Coordinator assignment. Attempt ${a.attemptId}.`,
        },
        {
          to: a.worker,
          text: `Check your Coordinator inbox for the reply on attempt ${a.attemptId}.`,
        },
      ]);
      a.store.acknowledge(a.worker, reply.messageId, "ack", "");
      assert.equal(
        db.one(
          "SELECT count(*) n FROM desktop_sends WHERE state='received' AND generation=1",
        ).n,
        2,
      );
      await publish();
      assert.equal(db.inbox(reviewer).length, 0);
      console.log({
        order,
        interrupt,
        initial,
        batch: first.count,
        visible: view.reports.length,
        tries: pending.tries,
        localReceipts: 2,
      });
    },
  );
}

async function missed(mode) {
  await fixture(1, async (f) => {
    const { clock, file, db, reviewer, grant, route, access, events } = f;
    const start = clock.now;
    const a = await f.worker(false);
    // Measure wall time after publication, before inspection, independently of simulated deadlines.
    let firstDelivery;
    const h = host(f, {
      afterPublish() {
        if (events.length) firstDelivery ??= performance.now();
      },
    });
    await h.signal();
    assert.equal(h.due, start + 30000);
    await h.advance(start + 35000);
    assert.equal(h.checks, 2);
    assert.equal(h.state.step, "inspect missing report");
    assert.equal(h.due, start + 60000);
    let wal = 0,
      main = 0,
      pending = Promise.resolve();
    const close = observe(
      tmpdir(),
      (_event, name) => {
        if (name === "board.sqlite") main++;
        if (name !== "board.sqlite-wal") return;
        wal++;
        if (mode === "watch" || mode === "rollback")
          pending = pending.then(() => h.signal());
      },
      (code) => console.log({ watchError: code }),
    );
    let exited;
    try {
      exited = await crashWriter(file, a, clock.now, mode);
      // Exit is measured by the observer. Never use it to signal the listener.
      await sleep(budget);
    } finally {
      close();
      await pending;
    }
    await h.advance(start + 35000 + budget);
    const atBound = h.state.step;
    const recorded = db.inbox(reviewer);
    assert.equal(recorded.length, mode === "rollback" ? 0 : 1);
    const sent = events.length;
    const delay =
      firstDelivery === undefined ? null : Math.round(firstDelivery - exited);
    const observed = {
      mode,
      wal,
      main,
      checks: h.checks,
      atBound,
      sent,
      delay,
    };
    if (mode === "watch" && sent) {
      assert(firstDelivery <= exited + budget);
      assert.equal(sent, 1);
      assert.equal(atBound, "review");
      assert.equal(h.due, start + 35000 + 120000);
    } else {
      assert.equal(sent, 0);
      assert.equal(atBound, "inspect missing report");
      assert.equal(h.state.inbox.length, 0);
      assert.equal(h.due, start + 60000);
      if (mode === "silent" || mode === "expiry") assert.equal(h.checks, 2);
    }
    if (recorded.length) {
      const msg = recorded[0];
      assert.equal(msg.created_at, start + 35000);
      assert.equal(msg.kind, "completed");
      const d = db.one(
        "SELECT state,tries FROM deliveries WHERE message_id=?",
        msg.id,
      );
      assert.equal(d.tries, sent);
      assert.equal(d.state, sent ? "awaiting_ack" : "pending");
      if (mode === "expiry") {
        await h.advance(grant.expires - 1);
        assert.equal(h.checks, 5);
        assert.equal(h.state.inbox[0].tries, 3);
        await h.advance(grant.expires);
        assert.equal(h.checks, 6);
        assert.equal(h.state.step, "pair");
        assert.equal(h.state.inbox[0].id, msg.id);
        assert.equal(events.length, 3);
        assert.equal(h.due, undefined);
        assert.throws(() => route.read(reviewer, access), /suspended/);
        observed.expiry = h.state.step;
        h.stop();
        console.log(observed);
        return;
      }
      // Only after the observation window, check explicit reconciliation and duplicates.
      await h.signal();
      await h.signal();
      assert.equal(events.length, 1);
      assert.deepEqual(
        route.read(reviewer, access).reports.map((m) => m.id),
        [msg.id],
      );
      route.decide(reviewer, {
        ...access,
        messageId: msg.id,
        decision: "accept",
      });
      await h.signal();
      assert.equal(events.length, 1);
      assert.equal(db.inbox(reviewer).length, 0);
    } else {
      await h.signal();
      assert.equal(events.length, 0);
      assert.equal(
        db.one("SELECT state FROM tasks WHERE attempt_id=?", a.attemptId).state,
        "running",
      );
    }
    h.stop();
    console.log(observed);
  });
}
if (import.meta.main) {
  await blocked("alone");
  await blocked("blocker-first");
  await blocked("report-first");
  await blocked("blocker-first", true);
  await missed("silent");
  await missed("rollback");
  for (let i = 0; i < 3; i++) await missed("watch");
  await missed("expiry");
}
