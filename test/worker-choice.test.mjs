// Rehearse the two reviewer roles over stdio. No Desktop delivery, provider
// credentials or OpenCode executable. Only the operator fixture changes grants.
import assert from "node:assert/strict";
import { test } from "node:test";
import { randomUUID } from "node:crypto";
import { rmSync } from "node:fs";
import { dirname } from "node:path";
import { connect, fixtureApproval } from "../scripts/acp-fixture.mjs";
import { initAcp, models } from "../dist/acp-runs.js";
import { openAcp } from "../dist/acp-worker.js";
import { runOne } from "../dist/acp-driver.js";

async function board(t) {
  const path = initAcp();
  const clients = [];
  const operator = openAcp(path);
  const runner = openAcp(path);
  const session = (id) => connect(clients, path, id);
  t.after(async () => {
    await Promise.all(clients.map((client) => client.close()));
    runner.db.db.close();
    operator.db.db.close();
    rmSync(dirname(path), { recursive: true, force: true });
  });
  const owner = randomUUID();
  const lead = await session(owner);
  await lead("register_session", { label: "Owner" });
  return { operator, runner, owner, lead, session };
}

test("a direct Codex assignment has Desktop delivery only and requires no provider grant", async (t) => {
  const { lead, owner, operator, session } = await board(t);
  const { taskId } = await lead("create_task", {
    title: "Local verification",
    criteria: "Run the repository tests locally.",
  });
  assert.deepEqual((await lead("get_board")).readyTaskIds, [taskId]);
  assert.equal(operator.providerStatus(owner), null);
  const workerId = randomUUID();
  const job = await lead("assign_task", {
    taskId,
    workerId,
    label: "Tester",
    effort: "medium",
  });
  assert.deepEqual(job.delivery.desktop, {
    threadId: workerId,
    thinking: "medium",
  });
  const attempt = { attemptId: job.attemptId };
  const seen = await lead("inspect_attempt", attempt);
  assert.equal(seen.runId, undefined);
  assert.deepEqual(seen.delivery, job.delivery);
  const worker = await session(workerId);
  await worker("claim_task", attempt);
  const settings = await lead("record_worker_settings", {
    ...attempt,
    workerId,
    turnId: randomUUID(),
    model: "synthetic",
    effort: "medium",
  });
  assert.equal(settings.status, "observed");
  const report = await worker("complete_task", {
    ...attempt,
    summary: "Fixture result",
    evidence: "Simulated check",
  });
  await lead("review_result", {
    ...report,
    decision: "accept",
    note: "Checked synthetic evidence",
  });
  assert.equal((await lead("get_board")).attempts.length, 1);
  assert.deepEqual(operator.db.all("SELECT id FROM acp_runs"), []);
});

test("competing delivery paths for one ready task commit exactly one assignment", async (t) => {
  const { lead, owner, operator, session } = await board(t);
  const other = await session(owner);
  const { taskId } = await lead("create_task", {
    title: "Addition",
    criteria: "Add 1 and 2.",
  });
  operator.setEnabled(owner, true);
  operator.approve(owner, fixtureApproval([taskId]));
  // Deliberately race two stale choices. Real reviewers select one path.
  const results = await Promise.allSettled([
    lead("assign_task", {
      taskId,
      workerId: randomUUID(),
      label: "Codex",
      effort: "medium",
    }),
    other("launch_worker", {
      taskId,
      requestId: randomUUID(),
      model: models[0],
    }),
  ]);
  assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
  for (const result of results)
    if (result.status === "rejected")
      assert.match(String(result.reason), /queued task/);
  const boardState = await lead("get_board");
  assert.equal(boardState.attempts.length, 1);
  const attempt = await lead("inspect_attempt", {
    attemptId: boardState.attempts[0].id,
  });
  assert.equal(Boolean(attempt.delivery), results[0].status === "fulfilled");
  assert.equal(Boolean(attempt.runId), results[1].status === "fulfilled");
  assert.equal(
    operator.db.all("SELECT id FROM acp_runs").length,
    attempt.runId ? 1 : 0,
  );
  assert.equal(operator.db.all("SELECT id FROM acp_sends").length, 0);
});

test("a delegated Flash retry requires the team's approval for the inherited higher effort", async (t) => {
  const { lead, owner, operator, runner, session } = await board(t);
  const team = randomUUID();
  const range = { min: "medium", max: "high" };
  const objective = await lead("delegate_objective", {
    title: "Batch",
    scope: "Synthetic inputs",
    criteria: "Verify total and count",
    orchestratorId: team,
    label: "Team",
    workerEffortRange: range,
  });
  const review = await session(team);
  const claim = await review("claim_task", { attemptId: objective.attemptId });
  assert.deepEqual(claim.workerEffortRange, range);
  const { taskId } = await review("create_task", {
    title: "Summary",
    criteria: "Return total and count for 4, 6 and 8.",
  });
  const blocked = await review("create_task", {
    title: "Separate input",
    criteria: "Edit an unapproved file.",
  });
  assert(!(await lead("get_board")).readyTaskIds.includes(taskId));
  assert((await review("get_board")).readyTaskIds.includes(taskId));
  const request = {
    taskId,
    model: models[1],
    effort: "medium",
    requestId: randomUUID(),
  };
  const policy = (level) =>
    fixtureApproval([taskId], {
      model: models[1],
      efforts: [level],
      requests: 2,
    });
  operator.setEnabled(owner, true);
  assert.throws(() => operator.approve(owner, policy("medium")), /reviewer/);
  await assert.rejects(review("launch_worker", request), /disabled/);
  operator.setEnabled(team, true);
  await assert.rejects(review("launch_worker", request), /approval missing/);
  const grant = operator.approve(team, policy("medium"));
  const budget = operator.providerStatus(team);
  assert.equal(budget.state, "active");
  assert.deepEqual(budget.rules.taskIds, [taskId]);
  assert.equal(budget.remaining.requests, 2);
  await assert.rejects(
    review("launch_worker", { ...request, taskId: blocked.taskId }),
    /outside MiniMax/,
  );
  await assert.rejects(
    review("launch_worker", { ...request, model: models[0], effort: "none" }),
    /range/,
  );
  assert.equal((await review("get_board")).attempts.length, 1); // Only the objective.
  await review("launch_worker", request); // Simulate a lost launch reply.
  const first = await review("get_worker_status", { runId: request.requestId });
  assert.deepEqual(await review("launch_worker", request), first);
  const attempt = { attemptId: first.attemptId };
  const inspected = await review("inspect_attempt", attempt);
  assert.equal(inspected.runId, first.runId);
  assert.equal(inspected.delivery, undefined);
  await assert.rejects(
    lead("get_worker_status", { runId: first.runId }),
    /assigned reviewer/,
  );

  const calls = [];
  async function deliver() {
    return runOne(
      runner,
      team,
      async (job, _activity, canSend, reserve) => ({
        start: async () => ({
          session: randomUUID(),
          model: job.model,
          effort: job.effort,
        }),
        alive: () => true,
        prompt: async (text) => {
          const turn = canSend();
          const complete = reserve(turn, {
            effort: job.effort,
            inputBytes: Buffer.byteLength(text),
            outputTokens: 4096,
          });
          calls.push({ turn, text });
          complete();
          runner.db.finish(
            runner.identity(job),
            job.attemptId,
            "completed",
            job.effort === "medium" ? "18" : "18, count 3",
            "4 + 6 + 8",
          );
          return { reason: "end_turn", tokens: null };
        },
        cancel: () => {},
        close: async () => {},
      }),
      new AbortController().signal,
    );
  }
  assert(await deliver());
  const status = await review("get_worker_status", { runId: first.runId });
  assert.equal(status.state, "finished");
  assert.equal(status.observedEffort, "medium");
  assert.equal(status.observedModel, request.model);
  assert.equal(status.provider.remaining.requests, 1);
  assert.equal((await review("get_inbox")).messages[0].body, "18");
  const correction = {
    messageId: status.receipt.messageId,
    decision: "requeue",
    nextEffort: "high",
    note: "The total is correct but the count is missing.",
  };
  await assert.rejects(review("review_result", { ...correction, note: " " }));
  await review("review_result", correction);
  assert.equal(
    (await review("inspect_attempt", attempt)).retryReason,
    correction.note,
  );
  assert.equal(await deliver(), false);
  const retry = {
    taskId,
    model: models[1],
    requestId: randomUUID(),
    instructions: "Check both fields against the input.",
  };
  await assert.rejects(review("launch_worker", retry), /outside MiniMax/);
  assert.equal(await deliver(), false);
  assert.equal(calls.length, 1);
  operator.revoke(team, grant.id);
  const fresh = operator.approve(team, policy("high"));
  const next = await review("launch_worker", retry);
  assert.notEqual(next.attemptId, first.attemptId);
  assert.equal(next.provider.id, fresh.id);
  assert.equal(next.effort, "high");
  assert(await deliver());
  assert.deepEqual(
    calls.map((c) => c.turn),
    [first.runId, next.runId],
  );
  assert(calls[1].text.includes(retry.instructions));
  assert(!calls[1].text.includes(correction.note));
  const done = await review("get_worker_status", { runId: next.runId });
  assert.equal(done.observedEffort, "high");
  assert.equal(done.observedModel, retry.model);
  assert.equal((await review("get_inbox")).messages[0].body, "18, count 3");
  await review("review_result", {
    messageId: done.receipt.messageId,
    decision: "accept",
    note: "Verified total and count.",
  });
  assert.equal(
    (await review("get_worker_status", { runId: first.runId })).receipt
      .decision,
    "requeue",
  );
  const after = await review("get_board");
  assert.equal(after.attempts.filter((a) => a.task_id === taskId).length, 2);
  assert.equal(
    after.attempts.filter((a) => a.task_id === blocked.taskId).length,
    0,
  );
  assert.deepEqual(after.readyTaskIds, [blocked.taskId]);
  assert.equal(operator.db.all("SELECT id FROM acp_sends").length, 2);
});
