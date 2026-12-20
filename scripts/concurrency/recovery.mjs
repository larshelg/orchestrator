import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { AcpRuns } from "../../dist/acp-runs.js";
import { digest } from "../../dist/workspace-files.js";
import { fixtureApproval, response } from "../acp-fixture.mjs";
import { fixture, integrity, reconcile } from "./fixture.mjs";
import { Queue } from "./writer.mjs";

function assignment(s, managed = false) {
  const reviewer = randomUUID(),
    worker = randomUUID();
  s.register(reviewer, undefined, "Lead");
  const task = s.create(reviewer, "Task", "Check").taskId;
  const { attemptId: attempt, workspace } = s.assign(
    reviewer,
    task,
    worker,
    "Worker",
    undefined,
    managed ? { kind: "isolated_directory", paths: ["value"] } : undefined,
  );
  if (!managed) s.claim(worker, attempt);
  return { reviewer, worker, task, attempt, directory: workspace?.directory };
}
async function interrupt(start, fault, command) {
  const writer = await start({ variant: "C", fault });
  const queue = new Queue(writer);
  const client = await start({}, queue);
  await assert.rejects(
    client.request({ ...command, id: 1 }),
    /without a receipt/,
  );
  assert.equal((await writer.exited)[1], "SIGKILL");
  assert.equal(queue.active, false);
}
async function committed(fault) {
  return fixture(async ({ s, start }) => {
    const job = assignment(s);
    const report = { ...job, op: "report" };
    const before = s.inspectAttempt(job.reviewer, job.attempt);
    await interrupt(start, fault, report);
    integrity(s);
    const writer = await start({ variant: "C" });
    const client = await start({}, new Queue(writer));
    const recovered = await client.request({ ...job, id: 2, op: "inspect" });
    assert.ifError(recovered.error);
    if (fault === "before") {
      assert.equal(recovered.value, undefined);
      assert.deepEqual(s.inspectAttempt(job.reviewer, job.attempt), before);
      assert.equal(s.one("SELECT count(*) n FROM messages").n, 0);
    } else {
      assert.equal(recovered.value, 1);
      assert.equal(s.inbox(job.reviewer)[0].sender, job.worker);
    }
    const replay = await client.request({ ...report, id: 1 });
    assert.equal(replay.value, 1);
    assert.equal(replay.id, 1);
    job.receipt = replay.value;
    const accepted = await client.request({ ...job, id: 3, op: "review" });
    assert.equal(accepted.value, "accept");
    reconcile(s, [job]);
    return {
      fault,
      recovered: recovered.value ?? null,
      retries: 1,
      receipt: replay.value,
    };
  });
}
async function race(first) {
  return fixture(async ({ s, start, dir }) => {
    const job = assignment(s);
    const [winner, loser] = await Promise.all([
      start({ fault: "winner" }),
      start({ fault: "contender" }),
    ]);
    const granted = winner.request({ ...job, op: first });
    const deadline = Date.now() + 5000;
    while (!existsSync(join(dir, "locked"))) {
      assert(Date.now() < deadline);
      await sleep(2);
    }
    const denied = await loser.request({
      ...job,
      op: first === "report" ? "cancel" : "report",
    });
    assert((await granted).value);
    assert(
      denied.error &&
        denied.commits === 0 &&
        denied.rows === 0 &&
        denied.wait >= 10,
    );
    const result = s.inspectAttempt(job.reviewer, job.attempt);
    assert.equal(result.taskState, first === "report" ? "review" : "cancelled");
    assert.equal(s.inbox(job.reviewer).length, first === "report" ? 1 : 0);
    if (first === "report") {
      job.receipt = result.receipt.messageId;
      s.acknowledge(job.reviewer, job.receipt, "accept", "ok");
      reconcile(s, [job]);
    } else {
      assert.equal(result.receipt, null);
      assert.equal(result.attempt.outcome, "cancelled");
      assert.equal(s.one("SELECT count(*) n FROM deliveries").n, 0);
    }
    integrity(s);
    return { first, wait: denied.wait };
  });
}
async function delivered() {
  return fixture(async ({ s, start, dir }) => {
    const job = assignment(s, true);
    try {
      const command = { ...job, op: "deliver" };
      await interrupt(start, "send", command);
      const send = () => s.one("SELECT state,generation FROM desktop_sends");
      assert.equal(send().state, "sending");
      // Age the simulated reservation. Even then, automatic dispatch must not retry.
      s.run("UPDATE desktop_sends SET updated_at=updated_at-61000");
      const restarted = await start({ variant: "C" });
      assert.equal((await restarted.request(command)).value, "skipped");
      assert.deepEqual(
        readFileSync(join(dir, "effects"), "utf8").trim().split("\n"),
        [job.worker],
      );
      assert.equal(send().generation, 1);
      s.claim(job.worker, job.attempt);
      assert.equal(send().state, "received");
      assert.equal((await restarted.request(command)).value, "skipped");
      assert.equal(
        readFileSync(join(dir, "effects"), "utf8"),
        `${job.worker}\n`,
      );
      assert.deepEqual(s.inbox(job.reviewer), []);
      s.cancel(job.reviewer, job.task);
      integrity(s);
      return { sends: 1, confirmedBy: "claim" };
    } finally {
      s.workspaces.cleanup(job.reviewer, { attemptId: job.attempt }, true);
      assert(!existsSync(job.directory));
    }
  });
}
async function publication() {
  return fixture(async ({ s, start, root }) => {
    const path = join(root, "value"),
      read = () => digest(readFileSync(path, "utf8"));
    writeFileSync(path, "initial");
    writeFileSync(
      join(root, "check.test.mjs"),
      'import {readFileSync} from "node:fs";import assert from "node:assert/strict";assert.equal(readFileSync("value","utf8"),"accepted");',
    );
    const job = assignment(s, true);
    const { reviewer, worker, attempt, directory } = job,
      ws = s.workspaces;
    let candidate;
    try {
      s.claim(worker, attempt);
      writeFileSync(join(directory, "value"), "accepted");
      ws.capture(worker, attempt, true);
      job.receipt = s.finish(
        worker,
        attempt,
        "completed",
        "done",
        `checked-${job.task}`,
      ).messageId;
      s.acknowledge(reviewer, job.receipt, "accept", "verified");
      candidate = ws.integrate(reviewer, [attempt]);
      const { integrationId: id, digest: hash } = candidate;
      const verify = () =>
        ws.verify(reviewer, id, {
          command: ["node", "--test", "check.test.mjs"],
        });
      const first = await verify();
      assert(first.verification);
      const second = await verify();
      assert.notEqual(first.verification, second.verification);
      s.run(
        "UPDATE integrations SET verification=? WHERE id=?",
        first.verification,
        id,
      );
      assert.throws(() => ws.apply(reviewer, id, hash), /Verified/);
      assert.equal(read(), digest("initial"));
      s.run(
        "UPDATE integrations SET verification=? WHERE id=?",
        second.verification,
        id,
      );
      assert.throws(
        () => ws.apply(reviewer, id, digest("stale")),
        /reviewed digest/,
      );
      const command = { op: "apply", task: id, detail: hash, reviewer };
      await interrupt(start, "before", command);
      assert.equal(read(), digest("accepted"));
      assert.equal(ws.describe(reviewer, id).applied, false);
      assert.equal(
        s.one("SELECT count(*) n FROM events WHERE kind='applied'").n,
        0,
      );
      const restart = await start({ variant: "C" });
      const refused = await restart.request(command);
      assert(refused.error && refused.commits === 0);
      assert.equal(read(), digest("accepted"));
      // Scripted operator intervention after checking stopped writers and both hashes.
      writeFileSync(path, "initial");
      assert.equal(read(), digest("initial"));
      await verify();
      assert.equal((await restart.request(command)).value, true);
      assert.equal(read(), digest("accepted"));
      assert.equal(
        s.one("SELECT count(*) n FROM events WHERE kind='applied'").n,
        1,
      );
      assert(ws.describe(reviewer, id).applied);
      reconcile(s, [job]);
      return {
        stale: "denied",
        orphan: "detected",
        interventions: 1,
        applications: 1,
      };
    } finally {
      if (candidate)
        ws.cleanup(reviewer, { integrationId: candidate.integrationId }, true);
      ws.cleanup(reviewer, { attemptId: attempt }, true);
      assert(!existsSync(directory) && !existsSync(candidate?.directory ?? ""));
    }
  });
}

async function expired() {
  return fixture(async ({ s }) => {
    const reviewer = randomUUID(),
      scope = { project: "fixture", build: "fixture" };
    const runs = new AcpRuns(s, scope);
    s.register(reviewer, undefined, "Lead");
    runs.setEnabled(reviewer, true);
    const taskId = s.create(reviewer, "Task", "Check").taskId;
    const approval = fixtureApproval([taskId]);
    runs.approve(reviewer, approval);
    const requestId = randomUUID();
    runs.launch(reviewer, { taskId, requestId, model: approval.model });
    runs.startRunner(reviewer);
    const job = runs.take(reviewer);
    s.claim(runs.identity(job, true), job.attemptId);
    runs.ready(job, randomUUID(), job.model, "none");
    const turn = runs.next(job);
    const charge = { effort: "none", inputBytes: 200, outputTokens: 15 };
    const confirm = runs.reserve(job, turn.request, charge);
    const result = await response(1, job.model).text();
    assert(result.includes("message_stop"));
    confirm(true);
    const original = s.now;
    s.now = () => original() + 20000;
    assert(!runs.ownsRunner(reviewer));
    const successor = new AcpRuns(s, scope);
    successor.startRunner(reviewer);
    assert(!runs.pulseRunner(reviewer));
    assert.throws(() => runs.reserve(job, turn.request, charge));
    assert.throws(() =>
      s.finish(runs.identity(job), job.attemptId, "completed", "late", "late"),
    );
    assert.equal(successor.take(reviewer), undefined);
    assert.equal(s.one("SELECT count(*) n FROM acp_sends").n, 1);
    assert.equal(s.inspectAttempt(reviewer, job.attemptId).receipt, null);
    assert.deepEqual(s.inbox(reviewer), []);
    successor.releaseRunner(reviewer);
    integrity(s);
    return { simulatedResponses: 1, lateReports: 0 };
  });
}
export async function recovery() {
  return [
    await committed("before"),
    await committed("after"),
    await race("cancel"),
    await race("report"),
    await delivered(),
    await expired(),
    await publication(),
  ];
}
if (import.meta.main) console.log(JSON.stringify(await recovery()));
