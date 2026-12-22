import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { z } from "zod";
import { cloudCatalog } from "../dist/cloud-catalog.js";
import {
  checkout,
  event,
  projectTrial,
  revision,
} from "../scripts/dot-project.mjs";
import { reviewReceiver, rpc } from "../scripts/dot-test-host.mjs";

process.env.NODE_ENV = "test";
const localEvidence = JSON.stringify([{ path: "docs/operator.md", line: 199 }]);
const cloudEvidence = JSON.stringify([
  { path: "src/dispatcher.ts", line: 9 },
  { path: "test/reminders.test.mjs", line: 12 },
]);

async function fixture(t, stopLocal = false) {
  const dir = mkdtempSync(join(tmpdir(), "project-"));
  const key = randomBytes(32);
  const thread = randomUUID();
  const { callback, received } = await reviewReceiver(t, () => key);
  const log = [];
  let calls = 0;
  const pilot = await projectTrial({
    dir,
    existingThread: thread,
    guide: "199: scripted only",
    callback,
    record: (...args) => log.push(args),
    async run({ runs, reviewer }) {
      calls++;
      const job = runs.take(reviewer, true);
      pilot.db.claim(runs.identity(job, true), job.attemptId);
      runs.ready(job, "ses_project", job.model, "medium");
      const turn = runs.next(job);
      const confirm = runs.reserve(job, turn.request, {
        effort: "medium",
        inputBytes: 20,
        outputTokens: 10,
        subscription: true,
      });
      if (stopLocal) {
        // A cutoff after reservation leaves the provider outcome unknown.
        runs.stop(reviewer, job.runId);
        runs.endDelivery(job, "runner_interrupted");
        runs.close(job, "runner_interrupted");
        return;
      }
      pilot.db.finish(
        runs.identity(job),
        job.attemptId,
        "completed",
        "Guide",
        localEvidence,
      );
      confirm(true);
      runs.endDelivery(job, "end_turn");
      runs.close(job, "end_turn");
    },
  });
  t.after(async () => {
    await pilot.close();
    rmSync(dir, { force: true, recursive: true });
  });
  const sid = randomUUID(),
    other = randomUUID();
  // App refresh precedes the first real call.
  await rpc(pilot.app, "tools/list", {});
  const call = async (name, args, who = sid) => {
    const result = await rpc(pilot.app, "tools/call", {
      name,
      arguments: args,
      _meta: { "openai/session": who },
    });
    return z
      .record(z.string(), z.unknown())
      .parse(result.structuredContent ?? JSON.parse(result.content[0].text));
  };
  const pair = (who) =>
    call("pair_trial_reviewer", { ticket: pilot.ticket }, who);
  const filter = await pair();
  const subscription = {
    name: event,
    arguments: { queue: filter.queue, challenge: filter.challenge },
    delivery: {
      mode: "webhook",
      url: callback,
      secret: `whsec_${key.toString("base64")}`,
    },
  };
  const invoke = async (method, params) =>
    rpc(pilot.app, method, params, pilot.authenticate({ method, params }));
  const subscribe = (args = {}) =>
    invoke("events/subscribe", { ...subscription, ...args });
  const unsubscribe = () =>
    invoke("events/unsubscribe", {
      ...subscription,
      delivery: { url: callback },
    });
  const count = () => pilot.db.one("SELECT count(*) n FROM tasks").n;
  assert.equal(count(), 0);
  await assert.rejects(pair(other));
  assert.throws(() => pilot.confirm(randomUUID()));
  await assert.rejects(subscribe());
  pilot.confirm(filter.challenge);
  await assert.rejects(
    subscribe({
      arguments: { ...subscription.arguments, queue: randomUUID() },
    }),
  );
  await assert.rejects(
    subscribe({
      delivery: { ...subscription.delivery, url: `${callback}-other` },
    }),
  );
  assert.equal(received.length, 0);
  await subscribe();
  assert.equal(count(), 0);
  const paired = await pair();
  await assert.rejects(pilot.start(randomUUID()));
  await pilot.start(paired.challenge);
  assert.equal(received[1].event.data.reason, "start");
  const auth = {
    reference: received[1].event.data.reference,
    proof: paired.proof,
  };
  const read = () => call("read_trial_reports", auth);
  await assert.rejects(call("read_trial_reports", auth, other));
  await assert.rejects(
    call("read_trial_reports", { ...auth, proof: filter.queue }),
  );
  const catalog = await cloudCatalog("private");
  const worker = (name, args) => call(name, args, other);
  const register = () => worker("register_session", { catalog: catalog.id });
  const match = { ...auth, thread, revision, checkout };
  const approve = (extra) =>
    call("approve_trial_worker", { ...match, ...extra });
  await assert.rejects(approve({ revision: "a".repeat(40) }));
  await assert.rejects(approve({ checkout: "/tmp" }));
  await assert.rejects(approve({ thread: randomUUID() }));
  await assert.rejects(register());
  assert.equal(pilot.db.one("SELECT count(*) n FROM acp_runs").n, 0);
  await approve();
  const { challenge, proof } = await register();
  await assert.rejects(approve({ challenge: randomUUID() }));
  await assert.rejects(approve({ challenge, thread: randomUUID() }));
  const { attemptId, cloudAssignment } = await approve({ challenge });
  const work = { attemptId, proof };
  await assert.rejects(call("claim_task", work));
  await assert.rejects(worker("claim_task", { attemptId, proof: auth.proof }));
  assert.equal(calls, 0);
  return {
    pilot,
    log,
    auth,
    call,
    read,
    worker,
    work,
    cloudAssignment,
    received,
    unsubscribe,
    calls: () => calls,
    catalog,
  };
}

test("16.6 project watch, native checkout, one launch, two reports and private owner review", async (t) => {
  const f = await fixture(t);
  const { app } = f.pilot;
  const { tools } = await rpc(app, "tools/list", {});
  assert.equal(tools.length, 12);
  assert.deepEqual(
    tools.slice(-7),
    JSON.parse(
      JSON.stringify(
        f.catalog.tools.map((t) => ({
          ...t,
          securitySchemes: t._meta.securitySchemes,
        })),
      ),
    ),
  );
  const claim = await f.worker("claim_task", f.work);
  assert.equal(claim.criteria, f.cloudAssignment);
  assert.match(claim.criteria, /cat -n once per file/);
  const files = z
    .string()
    .parse(claim.criteria)
    .match(/[\w./-]+\.(?:ts|mjs|md)\b/g);
  const { brief } = z
    .object({ brief: z.object({ inputs: z.array(z.string()) }) })
    .parse(await f.read());
  assert.deepEqual(
    files,
    brief.inputs.filter((path) => path !== "docs/operator.md"),
  );
  for (let i = 0; i < 100 && f.received.length < 3; i++) await delay(10);
  assert.equal(f.calls(), 1);
  assert.equal(
    f.received[2]?.event.data.reason,
    "review",
    JSON.stringify(f.log),
  );
  await f.worker("complete_task", {
    ...f.work,
    summary: "Tests",
    evidence: cloudEvidence,
  });
  const state = await f.read();
  const reports = z
    .array(z.object({ id: z.int(), worker: z.string() }))
    .parse(state.reports);
  assert.deepEqual(
    reports.map((r) => r.worker),
    ["local", "cloud"],
  );
  const finish = () =>
    f.call("finish_trial_review", { ...f.auth, finding: "Comparison" });
  await assert.rejects(finish());
  for (const report of reports) {
    await f.call("review_trial_report", {
      ...f.auth,
      messageId: report.id,
      decision: "accept",
      reason: "Checked",
    });
  }
  await finish();
  assert.throws(() => f.pilot.accept());
  await f.unsubscribe();
  await assert.rejects(f.read());
  assert.equal(f.pilot.accept().state, "done");
  assert.equal(f.calls(), 1);
});

test("16.6 a cloud claim and an accepted local report cannot produce an owner receipt", async (t) => {
  const f = await fixture(t);
  await f.worker("claim_task", f.work);
  const { reports, localFinished } = await f.read();
  assert.equal(localFinished, true);
  assert.equal(reports.length, 1);
  assert.equal(reports[0].worker, "local");
  await f.call("review_trial_report", {
    ...f.auth,
    messageId: reports[0].id,
    decision: "accept",
    reason: "Checked the guide",
  });
  await assert.rejects(
    f.call("finish_trial_review", { ...f.auth, finding: "Local only" }),
  );
  await f.unsubscribe();
  await assert.rejects(
    f.worker("complete_task", {
      ...f.work,
      summary: "Late report",
      evidence: cloudEvidence,
    }),
  );
  assert.throws(() => f.pilot.accept());
  assert.equal(f.pilot.db.one("SELECT count(*) n FROM messages").n, 1);
  assert.equal(f.calls(), 1);
});

test("16.6 loss of watch before claim prevents local spend and cloud access", async (t) => {
  const f = await fixture(t);
  await f.unsubscribe();
  assert.equal(
    f.pilot.db.one("SELECT count(*) n FROM cloud_routes WHERE approved=1").n,
    0,
  );
  await assert.rejects(f.worker("claim_task", f.work));
  await assert.rejects(f.read());
  assert.equal(f.calls(), 0);
});

test("16.6 a cutoff preserves the unconfirmed send and allows only watch cleanup", async (t) => {
  const f = await fixture(t, true);
  await f.worker("claim_task", f.work);
  await assert.rejects(f.read());
  await assert.rejects(f.worker("claim_task", f.work));
  await assert.rejects(
    f.worker("complete_task", {
      ...f.work,
      summary: "late",
      evidence: cloudEvidence,
    }),
  );
  assert.equal(
    f.pilot.db.one("SELECT count(*) n FROM cloud_routes WHERE approved=1").n,
    0,
  );
  await f.unsubscribe();
  await assert.rejects(f.unsubscribe());
  const { db } = f.pilot;
  assert.equal(db.one("SELECT count(*) n FROM messages").n, 0);
  assert.equal(db.one("SELECT count(*) n FROM acp_sends").n, 1);
  assert.equal(db.one("SELECT responded FROM acp_sends").responded, null);
  assert.equal(db.one("SELECT lease FROM acp_runs").lease, null);
  assert.equal(db.one("SELECT state FROM acp_runs").state, "stopped");
  assert.throws(() => f.pilot.accept());
  assert.equal(f.calls(), 1);
});
