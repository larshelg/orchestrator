import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { handoff } from "../scripts/dot-handoff.mjs";
import { reviewHost } from "../scripts/dot-test-host.mjs";

const name = "coordinator.attention_required";

async function fixture(t, echo) {
  const p = handoff(Date.now, "single");
  t.after(() => p.close());
  const session = randomUUID();
  const { queue } = p;
  const { challenge, proof } = p.dot.pair(session, queue);
  p.approve(challenge);
  p.submit(p.requestId);
  return reviewHost(t, p, session, { challenge, proof }, echo);
}

test("one verified callback and signed wake lead to one independently checked review", async (t) => {
  const { p, listener, received, call, subscribe, unsubscribe, tool, proof } =
    await fixture(t);
  const { capabilities } = await call("initialize", {
    clientInfo: { name: "simulated-host", version: "1" },
    capabilities: {},
    protocolVersion: "2025-11-25",
  });
  assert.deepEqual(capabilities.events, {});
  const { events } = await call("events/list", {});
  assert.deepEqual(
    events.map((e) => [e.name, e.delivery]),
    [[name, ["webhook"]]],
  );
  const { tools } = await call("tools/list", {});
  assert.deepEqual(tools.map((tool) => tool.name).sort(), [
    "read_trial_reports",
    "review_trial_report",
  ]);
  const sub = await subscribe();
  assert.equal(received.length, 1);
  assert.equal(received[0].event.type, "verification");
  assert.equal(received[0].sub, sub.id);
  assert.equal((await listener.publish()).sent, false);
  p.writeReports();
  assert.equal((await listener.publish()).sent, true);
  assert.equal((await listener.publish()).sent, false);
  assert.equal(received.length, 2);
  const { id, sub: subscription, event } = received[1];
  assert.equal(subscription, sub.id);
  assert.equal(event.eventId, id);
  assert.equal(event.name, name);
  const { reference } = event.data;
  assert.match(reference, /^[a-f0-9-]{36}$/);
  assert.deepEqual(event.data, { reference, reason: "review" });
  const args = { queue: p.queue, proof, reference };
  await assert.rejects(
    call("tools/call", { name: "read_trial_reports", arguments: args }, null),
    /-32012/,
  );
  const { reports } = await tool("read_trial_reports", args);
  assert.equal(reports.length, 1);
  const [report] = reports;
  assert.equal(report.expression, "4+6+8");
  assert.equal(report.answer, String(4 + 6 + 8));
  const decide = { ...args, messageId: report.id, decision: "accept" };
  await assert.rejects(
    tool("read_trial_reports", args, randomUUID()),
    /Tool rejected/,
  );
  await assert.rejects(
    tool("review_trial_report", { ...decide, reference: randomUUID() }),
    /Tool rejected/,
  );
  await assert.rejects(
    tool("review_trial_report", { ...decide, proof: "0".repeat(48) }),
    /Tool rejected/,
  );
  const reader = new DatabaseSync(p.db.db.location(), { readOnly: true });
  t.after(() => reader.close());
  const status = () =>
    reader.prepare("SELECT decision FROM messages WHERE id=?").get(report.id)
      .decision;
  assert.equal(status(), null);
  assert.deepEqual(await tool("review_trial_report", decide), {
    messageId: report.id,
    decision: "accept",
  });
  assert.equal(status(), "accept");
  assert.equal(
    reader.prepare("SELECT count(*) AS n FROM events WHERE kind='accept'").get()
      .n,
    1,
  );
  assert.deepEqual((await tool("read_trial_reports", args)).reports, []);
  await unsubscribe();
  await assert.rejects(tool("read_trial_reports", args), /-32012/);
  assert.equal(received.length, 2);
});

test("subscriber, destination and pairing checks precede any callback", async (t) => {
  const { p, listener, received, subscribe, delivery, auth, filter } =
    await fixture(t);
  await assert.rejects(subscribe({}, null), /-32012/);
  await assert.rejects(subscribe({}, { ...auth, extra: {} }), /-32012/);
  await assert.rejects(
    subscribe({}, { ...auth, extra: { subject: randomUUID() } }),
    /-32012/,
  );
  await assert.rejects(
    subscribe({ delivery: { ...delivery, url: `${delivery.url}/other` } }),
    /-32012/,
  );
  for (const change of [{ queue: "other" }, { challenge: randomUUID() }]) {
    await assert.rejects(
      subscribe({ arguments: { ...filter, ...change } }),
      /-32602/,
    );
  }
  p.writeReports();
  assert.equal((await listener.publish()).sent, false);
  assert.equal(received.length, 0);
  assert.equal(p.db.one("SELECT tries FROM deliveries").tries, 0);
});

test("a failed callback challenge never activates the watch", async (t) => {
  const { p, listener, received, subscribe } = await fixture(t, () =>
    randomUUID(),
  );
  await assert.rejects(subscribe(), /-32015/);
  assert.equal(received[0].event.type, "verification");
  p.writeReports();
  assert.equal((await listener.publish()).sent, false);
  assert.equal(received.length, 1);
});

test("a report rolled back by its own writer cannot wake the reviewer", async (t) => {
  const { p, listener, received, subscribe } = await fixture(t);
  await subscribe();
  const job = p.db.one(
    "SELECT a.id,a.worker FROM attempts a JOIN tasks t ON t.id=a.task_id WHERE t.objective_id IS NOT NULL",
  );
  let early;
  assert.throws(
    () =>
      p.db.transaction(() => {
        p.db.finishInTransaction(
          job.worker,
          job.id,
          "completed",
          "18",
          "4+6+8",
        );
        assert.equal(p.db.inbox(p.reviewer).length, 1);
        early = listener.publish();
        throw Error("rollback");
      }),
    /rollback/,
  );
  assert.equal((await early).sent, false);
  assert.equal((await listener.publish()).sent, false);
  assert.deepEqual(p.db.inbox(p.reviewer), []);
  assert.equal(p.db.one("SELECT count(*) n FROM deliveries").n, 0);
  assert.equal(received.length, 1);
  p.writeReports();
  assert.equal((await listener.publish()).sent, true);
  assert.equal(received.length, 2);
});

test("a matching commit after unsubscribe stays pending and silent", async (t) => {
  const { p, listener, received, subscribe, unsubscribe } = await fixture(t);
  await subscribe();
  await unsubscribe();
  await unsubscribe();
  p.writeReports();
  assert.equal((await listener.publish()).sent, false);
  assert.equal(received.length, 1);
  assert.equal(p.db.one("SELECT tries FROM deliveries").tries, 0);
  assert.equal(p.db.inbox(p.reviewer)[0].decision, null);
});

test("a late callback verification cannot restore a cancelled watch", async (t) => {
  const started = Promise.withResolvers();
  const resume = Promise.withResolvers();
  const { p, listener, received, subscribe, unsubscribe } = await fixture(
    t,
    async (challenge) => {
      started.resolve();
      await resume.promise;
      return challenge;
    },
  );
  const pending = subscribe();
  try {
    await Promise.race([
      started.promise,
      pending.then(() => assert.fail("No challenge")),
    ]);
    await unsubscribe();
  } finally {
    resume.resolve();
  }
  await assert.rejects(pending, /-32012/);
  p.writeReports();
  assert.equal((await listener.publish()).sent, false);
  assert.equal(received.length, 1);
});

test("shutdown revokes the reviewer and blocks delivery and resubscription", async (t) => {
  const { p, listener, received, subscribe } = await fixture(t);
  await subscribe();
  p.writeReports();
  listener.close();
  assert.equal(p.current(), false);
  assert.equal((await listener.publish()).sent, false);
  await assert.rejects(subscribe(), /-32012/);
  assert.equal(received.length, 1);
});

test("a late callback cannot overwrite a newer signing key", async (t) => {
  const started = Promise.withResolvers();
  const resume = Promise.withResolvers();
  let first = true;
  const host = await fixture(t, async (challenge) => {
    if (first) {
      first = false;
      started.resolve();
      await resume.promise;
    }
    return challenge;
  });
  const older = host.subscribe();
  try {
    await Promise.race([
      started.promise,
      older.then(() => assert.fail("Missing verification")),
    ]);
    await host.refresh();
  } finally {
    resume.resolve();
  }
  await assert.rejects(older, /-32012/);
  host.p.writeReports();
  assert((await host.listener.publish()).sent);
  assert.equal(host.received.length, 3);
  assert.equal(new Set(host.received.map((r) => r.sub)).size, 1);
});
