// Optional macOS harness check. Real OpenCode and MCP, scripted model transport.
// No credential lookup, model service or Desktop chats.
import { z } from "zod";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { connect, response, fixtureApproval } from "./acp-fixture.mjs";
import { Store } from "../dist/store.js";
import { models } from "../dist/acp-runs.js";
import { openAcp } from "../dist/acp-worker.js";
import { runOne } from "../dist/acp-driver.js";
import { openCode } from "../dist/opencode.js";

const effort = process.argv[2] ?? "medium";
assert(["low", "medium", "high", "xhigh", "max"].includes(effort));
const reviewer = randomUUID();
const path = join(
  mkdtempSync(join(tmpdir(), "coordinator-replay-")),
  "board.sqlite",
);
new Store(path).db.close();
process.env.COORDINATOR_DB = path;
const runs = openAcp();
const clients = [];
let calls = 0;
const hold = Promise.withResolvers();
let transportError;
const respond = async (_url, options) => {
  const data = z
    .object({
      model: z.string(),
      output_config: z.object({ effort: z.string() }),
      tools: z.array(z.object({ name: z.string() })),
    })
    .parse(JSON.parse(options.body));
  const n = ++calls;
  console.log("Scripted model request", n, data.model);
  assert.equal(data.model, "MiniMax-M3.1-Flash");
  assert.equal(data.output_config.effort, effort);
  assert.deepEqual(data.tools.map((t) => t.name).sort(), [
    "coordinator_complete_task",
    "coordinator_fail_task",
    "coordinator_report_blocker",
    "coordinator_update_progress",
  ]);
  if (n === 1) await hold.promise;
  if (n === 2) assert(options.body.includes("Send result"));
  if (n === 3) assert(options.body.includes("messageId"));
  if (n === 4 || n === 5)
    await new Promise((_, reject) =>
      options.signal.addEventListener(
        "abort",
        () => reject(Error("Cancelled")),
        { once: true },
      ),
    );
  assert(n <= 5);
  return response(
    n,
    data.model,
    n === 2
      ? {
          name: "coordinator_complete_task",
          input: { summary: "18", evidence: "4, 6, 8" },
        }
      : null,
  );
};
const transport = async (...args) => {
  try {
    return await respond(...args);
  } catch (error) {
    if (!args[1].signal.aborted) transportError = error;
    throw error;
  }
};
let call;
async function until(fn) {
  for (let n = 0; n < 150; n++) {
    if (transportError) throw transportError;
    if (await fn()) return;
    await delay(100);
  }
  throw Error("Timed out waiting for a trial observation.");
}
const controller = new AbortController();
let running;
async function task() {
  const { taskId } = await call("create_task", {
    title: "Scripted addition",
    criteria: "Sum 4, 6 and 8.",
  });
  return taskId;
}
async function launch(taskId) {
  const input = {
    requestId: randomUUID(),
    taskId,
    model: models[1],
    effort,
  };
  const { runId } = await call("launch_worker", input);
  running = runOne(
    runs,
    reviewer,
    (job, update, canSend, reserve) =>
      openCode(job, update, { key: randomUUID(), transport, canSend, reserve }),
    controller.signal,
  );
  return { input, runId };
}
try {
  call = await connect(clients, path, reviewer);
  await call("register_session", { label: "Pilot reviewer" });
  runs.setEnabled(reviewer, true);
  const tasks = [await task(), await task(), await task()];
  runs.approve(
    reviewer,
    fixtureApproval(tasks, {
      model: models[1],
      efforts: [effort],
      followUps: true,
      requests: 5,
    }),
  );
  const { input, runId } = await launch(tasks[0]);
  await until(() => calls === 1);
  await clients[0].close();
  call = await connect(clients, path, reviewer);
  const first = await call("launch_worker", input);
  assert.equal(first.runId, runId);
  assert.equal(first.state, "busy");
  assert.equal(first.turns.length, 1);
  assert.equal(first.observedEffort, effort);
  hold.resolve();
  const status = () => call("get_worker_status", { runId });
  await until(async () => (await status()).state === "idle");
  const message = { runId, requestId: randomUUID(), message: "Send result" };
  await call("send_worker_message", message);
  await call("send_worker_message", message);
  await until(async () =>
    ["finished", "failed"].includes((await status()).state),
  );
  await running;
  const done = await status();
  console.log(
    "After reconnect",
    done.state,
    done.turns.map((t) => t.reason),
    done.receipt,
  );
  assert.equal(done.state, "finished");
  assert.equal(done.lastActivity, "completed");
  assert.equal(done.sessionId, first.sessionId);
  assert.equal(done.turns.length, 2);
  assert.equal(calls, 3);
  assert.equal(done.provider.remaining.requests, 2);
  assert.equal(done.provider.unconfirmed, 0);
  const { messages } = await call("get_inbox");
  assert.equal(messages.length, 1);
  assert.equal(messages[0].body, "18");
  assert.equal(messages[0].evidence, "4, 6, 8");
  const review = {
    messageId: done.receipt.messageId,
    decision: "accept",
    note: "Verified sum",
  };
  await call("review_result", review);
  await call("review_result", review);
  assert.equal((await status()).taskState, "done");
  const reopened = openAcp(path);
  try {
    assert.equal(
      reopened.status(reviewer, runId).receipt.messageId,
      messages[0].id,
    );
    assert.equal(reopened.status(reviewer, runId).receipt.decision, "accept");
    assert.equal(
      reopened.db.one(
        "SELECT count(*) n FROM messages WHERE attempt_id=?",
        done.attemptId,
      ).n,
      1,
    );
    assert.equal(
      reopened.db.one("SELECT count(*) n FROM events WHERE kind='accept'").n,
      1,
    );
    assert.equal(reopened.take(reviewer), undefined);
    console.log("Reopened board.sqlite with one receipt and one decision.");
  } finally {
    reopened.db.db.close();
  }
  const other = await launch(tasks[1]);
  await until(() => calls === 4);
  await call("stop_worker", { runId: other.runId });
  await running;
  const stopped = await call("get_worker_status", { runId: other.runId });
  console.log(
    "After cancellation",
    stopped.state,
    stopped.turns.map((t) => t.reason),
    stopped.receipt,
  );
  assert.equal(stopped.state, "stopped");
  assert.equal(stopped.turns[0].reason, "cancelled");
  assert.equal(stopped.receipt, null);
  assert.equal(calls, 4);
  await call("cancel_task", { taskId: other.input.taskId });
  const interrupted = await launch(tasks[2]);
  await until(() => calls === 5);
  controller.abort();
  await running;
  const last = await call("get_worker_status", { runId: interrupted.runId });
  assert.equal(last.closeReason, "runner_interrupted");
  assert.equal(last.receipt, null);
  assert.equal(last.turns.length, 1);
  assert.equal(last.turns[0].reason, "cancelled");
  assert.deepEqual(await call("launch_worker", interrupted.input), last);
  assert.equal(runs.take(reviewer), undefined);
  assert.equal(calls, 5);
  assert.equal(last.provider.state, "requests_exhausted");
  assert.equal(
    runs.db.one("SELECT count(*) n FROM events WHERE kind='accept'").n,
    1,
  );
  await call("cancel_task", { taskId: interrupted.input.taskId });
  console.log(
    "Passed.",
    effort,
    "One accepted report, a stopped run, an interrupted runner and no real provider calls.",
  );
} finally {
  controller.abort();
  hold.resolve();
  await running;
  await Promise.all(clients.map((c) => c.close()));
  runs.db.db.close();
  rmSync(dirname(path), { recursive: true, force: true });
}
