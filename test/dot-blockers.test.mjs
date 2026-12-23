import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { RequestBoard } from "../dist/dot-requests.js";
import { pair, staggered } from "../scripts/dot-deadline-team.mjs";
import {
  crashWriter,
  fixture,
  host,
} from "../scripts/dot-delivery-fixture.mjs";
import { blocked } from "../scripts/dot-delivery-probe.mjs";
import { followReview, reviewRoute } from "../scripts/dot-recovery.mjs";
import { reviewHost } from "../scripts/dot-test-host.mjs";

function ask(f, a) {
  const { messageId } = a.store.progress(
    a.worker,
    a.attemptId,
    "Which file?",
    true,
  );
  return { ...f.access, messageId, answer: "Check file.js" };
}

// Count durable mail from the other connection, including acknowledged replies.
function replies(a) {
  return a.store
    .all(
      "SELECT id,body FROM messages WHERE recipient=? AND kind='message'",
      a.worker,
    )
    .map((row) => ({ ...row }));
}

for (const at of [30_000, 60_000]) {
  for (const kind of ["report", "blocker"]) {
    test(`${kind} committed after publication at ${at / 1000}s is delivered without a signal`, async () => {
      await fixture(1, async (f) => {
        const a = await f.worker(kind === "blocker");
        const start = f.clock.now;
        const h = host(f);
        await h.signal();
        await h.advance(start + at - 1);
        assert.equal(h.due, start + at);
        // Commit on the other connection after the empty publication and
        // before inspection. No later writer or signal can rescue the wake.
        const publish = f.route.publish;
        let id;
        f.route.publish = async (send) => {
          const result = await publish(send);
          f.route.publish = publish;
          id = (
            kind === "blocker"
              ? ask(f, a)
              : a.store.finish(
                  a.worker,
                  a.attemptId,
                  "completed",
                  "Done",
                  "file.js",
                )
          ).messageId;
          return result;
        };
        await h.advance(start + at);
        assert.equal(h.state.inbox[0].id, id);
        assert.equal(h.due, start + at + 1);
        await h.advance(h.due);
        assert.equal(f.events.length, 1);
        assert.equal(h.state.inbox[0].state, "awaiting_ack");
        assert.equal(h.state.inbox[0].tries, 1);
        await h.quiet(1000);
        h.stop();
      });
    });
  }
}

test("resuming and blocking again only exposes the current question, even at the same timestamp", async () => {
  await fixture(1, async (f) => {
    const a = await f.worker(true);
    const route = reviewRoute(f.grant, () => true, {
      worker: a.worker,
      attempt: a.attemptId,
      send: f.send,
    });
    const first = ask(f, a);
    assert.equal((await f.publish()).count, 1);
    a.store.progress(a.worker, a.attemptId, "Continuing");
    const second = ask(f, a);
    const answer = (input) => route.answer(f.reviewer, input);
    await assert.rejects(answer(first));
    assert.deepEqual(f.grant.actionable(), [second.messageId]);
    assert.deepEqual(
      route.read(f.reviewer, f.access).blockers.map((m) => m.id),
      [second.messageId],
    );
    assert.equal((await f.publish()).count, 1);
    const reply = await answer(second);
    await assert.rejects(answer(first));
    assert.deepEqual(await answer(second), reply);
    assert.deepEqual(f.grant.actionable(), []);
    assert.deepEqual(replies(a), [
      { id: reply.messageId, body: second.answer },
    ]);
    assert.equal(f.prompts.length, 2);
    assert.equal(
      f.db.one("SELECT message_id FROM desktop_sends WHERE purpose='reply'")
        .message_id,
      reply.messageId,
    );
  });
});

test("a superseded question preserves history without hiding a silent report after resume", async () => {
  await fixture(1, async (f) => {
    const a = await f.worker(true);
    const h = host(f);
    const start = f.clock.now;
    const old = ask(f, a);
    await h.signal();
    const history = () =>
      f.db.one(
        "SELECT m.*,d.* FROM messages m JOIN deliveries d ON d.message_id=m.id WHERE m.id=?",
        old.messageId,
      );
    const original = history();
    assert.equal(original.tries, 1);
    a.store.progress(a.worker, a.attemptId, "Continuing");
    const current = ask(f, a);
    await h.signal();
    await h.advance(start + 70_000);
    const reply = await f.route.answer(f.reviewer, current);
    a.store.acknowledge(a.worker, reply.messageId, "ack", "");
    a.store.progress(a.worker, a.attemptId, "Resumed");
    await h.signal();
    assert.equal(h.state.step, "wait");
    assert.equal(h.due, start + 100_000);

    await h.advance(start + 80_000);
    writeFileSync(join(a.directory, "file.js"), "// reviewed");
    a.store.workspaces.capture(a.worker, a.attemptId, true);
    const wakes = f.events.length;
    await crashWriter(f.file, a, f.clock.now);
    await h.quiet(19_999);
    await h.advance(start + 100_000);
    assert.equal(f.events.length, wakes + 1);
    const [report] = f.route.read(f.reviewer, f.access).reports;
    assert.equal(
      f.db.one("SELECT tries FROM deliveries WHERE message_id=?", report.id)
        .tries,
      1,
    );
    f.route.decide(f.reviewer, {
      ...f.access,
      messageId: report.id,
      decision: "accept",
    });
    await h.signal();
    assert.equal(h.state.step, "submit");
    const mail = a.store.send(a.worker, f.reviewer, "Needs local inspection");
    await h.signal();
    assert.equal(h.state.step, "inspect inbox");
    assert.deepEqual(
      h.state.inbox.map((m) => m.id),
      [mail.messageId],
    );
    assert.deepEqual(history(), original);
    await assert.rejects(f.route.answer(f.reviewer, old));
    h.stop();
  });
});

test("private review exposes only the managed question and leases only visible mail", async (t) => {
  await fixture(2, async (f) => {
    const a = await f.worker(true),
      b = await f.worker(false);
    const question = ask(f, a),
      ordinary = ask(f, b);
    const host = await reviewHost(t, f.grant, f.reviewer, f.pair);
    await host.subscribe();
    assert((await host.listener.publish()).sent);
    const { data } = host.received.at(-1).event;
    assert.deepEqual(data, { reference: f.access.reference, reason: "review" });
    const view = await host.tool("read_trial_reports", f.access);
    assert.deepEqual(view.blockers, [
      { id: question.messageId, attempt: a.attemptId, question: "Which file?" },
    ]);
    assert.equal(
      f.db.one(
        "SELECT tries FROM deliveries WHERE message_id=?",
        ordinary.messageId,
      ).tries,
      0,
    );
    const answer = (input, sid) =>
      host.tool("answer_trial_blocker", input, sid);
    await assert.rejects(answer(question, randomUUID()));
    for (const key of ["queue", "reference", "proof"])
      await assert.rejects(answer({ ...question, [key]: randomUUID() }));
    await assert.rejects(answer(ordinary));
    await assert.rejects(answer({ ...question, answer: f.pair.proof }));
    assert.deepEqual(replies(a), []);
    assert.deepEqual(replies(b), []);
    const saved = await answer(question);
    assert.deepEqual(await answer(question), saved);
    await assert.rejects(answer({ ...question, answer: "Different" }));
    assert.deepEqual(replies(a), [
      { id: saved.messageId, body: question.answer },
    ]);
    assert.equal(f.prompts.length, 1);
    assert.equal((await host.listener.publish()).sent, false);
    assert.equal(f.route.inspect(900000).step, "inspect inbox");
    f.clock.now = f.grant.expires;
    await assert.rejects(answer(question));
  });
});

test("overlapping answers and retries after the Worker receipt create one row and one fixed prompt", async () => {
  await fixture(1, async (f) => {
    const a = await f.worker(true),
      input = ask(f, a);
    const hold = Promise.withResolvers();
    const route = reviewRoute(f.grant, () => true, {
      worker: a.worker,
      attempt: a.attemptId,
      async send(...args) {
        await f.send(...args);
        await hold.promise;
      },
    });
    const first = route.answer(f.reviewer, input);
    const saved = await route.answer(f.reviewer, input);
    assert.deepEqual(f.prompts.slice(1), [
      {
        to: a.worker,
        text: `Check your Coordinator inbox for the reply on attempt ${a.attemptId}.`,
      },
    ]);
    a.store.acknowledge(a.worker, saved.messageId, "ack", "");
    hold.resolve();
    assert.deepEqual(await first, saved);
    assert.deepEqual(await route.answer(f.reviewer, input), saved);
    assert.equal(f.prompts.length, 2);
    assert.equal(
      f.db.one(
        "SELECT count(*) n FROM desktop_sends WHERE generation=1 AND state='received'",
      ).n,
      2,
    );
    a.store.progress(a.worker, a.attemptId, "Resumed");
    await assert.rejects(route.answer(f.reviewer, input));
    assert.deepEqual(replies(a), [{ id: saved.messageId, body: input.answer }]);
  });
});

test("failed acknowledgment rolls back the reply and a fresh grant can recover a lost response", async () => {
  await fixture(1, async (f) => {
    const a = await f.worker(true),
      input = ask(f, a);
    f.db.db.exec(
      "CREATE TEMP TRIGGER interrupt BEFORE UPDATE OF acknowledged_at ON messages WHEN OLD.kind='blocker' BEGIN SELECT RAISE(ABORT,'interrupted'); END",
    );
    await assert.rejects(f.route.answer(f.reviewer, input), /interrupted/);
    assert.deepEqual(replies(a), []);
    assert.equal(f.db.inbox(f.reviewer)[0].id, input.messageId);
    f.db.db.exec("DROP TRIGGER interrupt");
    const saved = await f.route.answer(f.reviewer, input);
    const fresh = new RequestBoard(
      f.file,
      "existing",
      () => f.clock.now,
      f.db.workspaces.root,
    );
    try {
      const p = fresh.pairReviewer(f.id, f.reviewer);
      const grant = p.confirm(f.operator, p.challenge);
      await assert.rejects(f.route.answer(f.reviewer, input));
      const route = reviewRoute(grant, () => true, {
        worker: a.worker,
        attempt: a.attemptId,
        send: f.send,
      });
      const retry = {
        ...input,
        proof: p.proof,
        reference: grant.reference,
        queue: grant.queue,
      };
      assert.deepEqual(await route.answer(f.reviewer, retry), saved);
      assert.deepEqual(await route.answer(f.reviewer, retry), saved);
      assert.equal(f.prompts.length, 2);
      assert.deepEqual(replies(a), [
        { id: saved.messageId, body: input.answer },
      ]);
    } finally {
      fresh.db.close();
    }
  });
});

test("a prompt grant cannot wake another Worker or deliver an older unread reply", async () => {
  await fixture(2, async (f) => {
    const a = await f.worker(true),
      b = await f.worker(true, "second.js");
    const input = ask(f, a),
      other = ask(f, b);
    f.db.send(f.reviewer, b.worker, "Previous mail");
    const route = reviewRoute(f.grant, () => true, {
      worker: b.worker,
      attempt: b.attemptId,
      send: f.send,
    });
    await route.answer(f.reviewer, input);
    await route.answer(f.reviewer, other);
    assert.equal(f.prompts.length, 2);
    assert.equal(
      f.db.one("SELECT count(*) n FROM desktop_sends WHERE purpose='reply'").n,
      0,
    );
  });
});

test("a failed queue leaves one uncertain receipt across duplicate answers", async () => {
  await fixture(1, async (f) => {
    const a = await f.worker(true),
      input = ask(f, a);
    let attempts = 0;
    const route = reviewRoute(f.grant, () => true, {
      worker: a.worker,
      attempt: a.attemptId,
      async send() {
        attempts++;
        throw Error("lost queue response");
      },
    });
    const reply = await route.answer(f.reviewer, input);
    assert.deepEqual(await route.answer(f.reviewer, input), reply);
    assert.equal(attempts, 1);
    assert.equal(replies(a).length, 1);
    assert.equal(
      f.db.one(
        "SELECT state FROM desktop_sends WHERE message_id=?",
        reply.messageId,
      ).state,
      "uncertain",
    );
  });
});

test("matching an acknowledgment note does not grant access to a text assignment", async () => {
  await fixture(1, async (f) => {
    const a = await f.worker(false),
      input = ask(f, a);
    const mail = f.db.send(f.reviewer, a.worker, input.answer);
    f.db.acknowledge(
      f.reviewer,
      input.messageId,
      "ack",
      `Reply #${mail.messageId}`,
    );
    await assert.rejects(f.route.answer(f.reviewer, input));
    assert.equal(replies(a).length, 1);
  });
});

test("a plain acknowledgment cannot be turned into an answer", async () => {
  await fixture(1, async (f) => {
    const a = await f.worker(true),
      input = ask(f, a);
    f.db.acknowledge(f.reviewer, input.messageId, "ack", "");
    await assert.rejects(f.route.answer(f.reviewer, input));
    assert.deepEqual(replies(a), []);
  });
});

for (const order of ["blocker-first", "report-first"])
  test(`one hosted reminder covers simultaneous commits, ${order}`, () =>
    blocked(order, order === "report-first"));
for (const state of ["accepted", "pending", "blocked"])
  test(`a silent sibling is discovered at 60 seconds while A is ${state}`, () =>
    pair(state, true));
test("overdue work cannot hide staggered claims and assignments", async () => {
  await staggered(false);
  await staggered(true);
});

test("stopping during a reconciliation cancels queued hints and the next timer", async () => {
  const hold = Promise.withResolvers();
  let checks = 0;
  const follow = followReview(
    {
      reconcile() {
        checks++;
        return hold.promise;
      },
    },
    assert.fail,
    { clearTimeout() {}, setTimeout: assert.fail },
  );
  const first = follow.signal();
  const second = follow.signal();
  follow.stop();
  hold.resolve({ delay: 1 });
  await Promise.all([first, second, follow.signal()]);
  assert.equal(checks, 1);
});
