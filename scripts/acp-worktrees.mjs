// Two real OpenCode processes. The default provider is entirely scripted.
// --live requires separate authorization and MINIMAX_API_KEY in this process.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { z } from "zod";
import { connect, response, fixtureApproval } from "./acp-fixture.mjs";
import { initAcp, models } from "../dist/acp-runs.js";
import { openAcp } from "../dist/acp-worker.js";
import { openCode } from "../dist/opencode.js";
import { runOne } from "../dist/acp-driver.js";
import { digest } from "../dist/workspace-files.js";

const live = process.argv[2] === "--live";
const key = live ? process.env.MINIMAX_API_KEY : randomUUID();
delete process.env.MINIMAX_API_KEY;
if (!key) throw Error("Provide the approved MiniMax key only to this process.");
const db = initAcp();
const root = join(dirname(db), "source");
process.env.COORDINATOR_DB = db;
process.env.COORDINATOR_WORKSPACE_ROOT = root;
const reviewer = randomUUID(),
  clients = [],
  jobs = [],
  scopes = [];
const git = (...args) =>
  execFileSync("git", ["-C", root, "-c", "core.hooksPath=/dev/null", ...args], {
    encoding: "utf8",
  }).trim();
const trial = openAcp();
const allReady = Promise.withResolvers();
const profiles = new Set();
const participants = new Set();
let error;
async function run(record) {
  const { job, update, canSend, reserve } = record;
  const scope = scopes.find((s) => s.runId === job.runId);
  const other = scopes.find((s) => s.runId !== job.runId);
  record.scope = scope;
  const transport = async (url, options) => {
    try {
      const { body } = options;
      const data = z
        .object({
          model: z.literal("MiniMax-M3"),
          tools: z.array(z.object({ name: z.string() })),
        })
        .parse(JSON.parse(body));
      assert.equal(url, "https://api.minimax.io/anthropic/v1/messages");
      assert.deepEqual(data.tools.map((t) => t.name).sort(), [
        "coordinator_complete_task",
        "coordinator_fail_task",
        "coordinator_read_file",
        "coordinator_report_blocker",
        "coordinator_submit_changes",
        "coordinator_update_progress",
      ]);
      const n = ++record.count;
      assert(n <= 6);
      if (n === 1) {
        const dir = body.match(/coord-opencode-[a-zA-Z0-9]+\/work/)?.[0];
        assert(dir, "Expected private OpenCode cwd");
        profiles.add(dir);
        participants.add(job.runId);
        if (participants.size === 2) allReady.resolve();
        await Promise.race([
          allReady.promise,
          new Promise((_, reject) =>
            setTimeout(
              () => reject(Error("Workers did not overlap")),
              15000,
            ).unref(),
          ),
        ]);
        assert.equal(profiles.size, 2);
        assert.equal(trial.status(reviewer, job.runId).state, "busy");
        assert.equal(trial.status(reviewer, other.runId).state, "busy");
      }
      if (live) {
        assert(
          !body.includes("/Users/") &&
            !body.includes(key) &&
            !body.includes(other.path) &&
            !body.includes(job.lease) &&
            !body.includes(db),
        );
        const payload = body.replace(
          /\/[a-zA-Z0-9_./-]*coord-opencode-[a-zA-Z0-9]+\/work/g,
          "/tmp/worker/work",
        );
        assert(canSend());
        const reply = await fetch(url, { ...options, body: payload });
        console.log(scope.path, "MiniMax request", n, reply.status);
        return reply;
      }
      const file = { path: scope.path, content: scope.expected };
      if (n === 2) assert(body.includes("Action denied"));
      if (n === 3) assert(body.includes("export const total = 0"));
      if (n === 4) assert(body.includes("digest"));
      if (n === 5)
        assert.equal(trial.status(reviewer, job.runId).receipt, null);
      if (n === 6) {
        assert(body.includes("messageId"));
        if (scope.path === "alpha.mjs") {
          // Keep the last exchange open after the board has the report.
          await new Promise((_, reject) =>
            options.signal.addEventListener(
              "abort",
              () => reject(Error("Scripted tail cancelled")),
              { once: true },
            ),
          );
        }
      }
      const report = { summary: String(scope.sum), evidence: scope.path };
      const action = [
        {
          name: "coordinator_submit_changes",
          input: { files: [{ ...file, path: other.path }] },
        },
        { name: "coordinator_read_file", input: { path: scope.path } },
        { name: "coordinator_submit_changes", input: { files: [file] } },
        {
          name: "coordinator_complete_task",
          input: { ...report, attemptId: other.attemptId },
        },
        { name: "coordinator_complete_task", input: report },
      ][n - 1];
      return response(n, data.model, action);
    } catch (e) {
      if (!options.signal.aborted) error ??= e;
      throw e;
    }
  };
  return openCode(job, update, { key, transport, canSend, reserve });
}
try {
  mkdirSync(root);
  git("init", "-q");
  const original = "export const total = 0;\n";
  const tasks = [
    ["alpha.mjs", [4, 6, 8]],
    ["beta.mjs", [5, 9, 13]],
  ];
  for (const [path] of tasks) writeFileSync(join(root, path), original);
  git("add", ".");
  git(
    "-c",
    "user.name=Test",
    "-c",
    "user.email=test@example.invalid",
    "-c",
    "commit.gpgsign=false",
    "commit",
    "-qm",
    "Disposable fixture",
  );
  const base = git("rev-parse", "HEAD");
  const call = await connect(clients, db, reviewer, root);
  await call("register_session", { label: "Reviewer" });
  trial.setEnabled(reviewer, true);
  const taskIds = [];
  for (const [path, numbers] of tasks) {
    const { taskId } = await call("create_task", {
      title: `Update ${path}`,
      criteria: `Read ${path} with coordinator_read_file. Sum ${numbers.join(", ")}. Replace only the digit 0 in the file with that sum. Preserve the semicolon and final newline. Call coordinator_submit_changes with the full updated file. Then call coordinator_complete_task with summary equal to just the decimal answer and evidence equal to just the filename. Omit optional attemptId. After reporting, reply DONE. No other actions.`,
    });
    taskIds.push(taskId);
  }
  trial.approve(
    reviewer,
    fixtureApproval(taskIds, {
      data: { base, paths: tasks.map(([path]) => path) },
    }),
  );
  for (const [i, [path, numbers]] of tasks.entries()) {
    const taskId = taskIds[i];
    const info = await call("launch_worker", {
      requestId: randomUUID(),
      taskId,
      model: models[0],
      ...(i === 1 ? { effort: "none" } : {}),
      workspace: { base, paths: [path] },
    });
    const sum = numbers.reduce((a, b) => a + b, 0);
    scopes.push({
      ...info,
      path,
      sum,
      expected: original.replace("0", String(sum)),
    });
  }
  const control = new AbortController();
  const budget = setTimeout(() => control.abort(), 90000);
  try {
    await Promise.allSettled(
      scopes.map(async () => {
        const runs = openAcp();
        try {
          await runOne(
            runs,
            reviewer,
            async (job, update, canSend, reserve) => {
              const record = { job, update, canSend, reserve, count: 0 };
              jobs.push(record);
              return run(record);
            },
            control.signal,
          );
        } catch (e) {
          error ??= e;
          control.abort();
        } finally {
          runs.db.db.close();
        }
      }),
    );
  } finally {
    clearTimeout(budget);
  }
  if (error) throw error;
  const { messages } = await call("get_inbox");
  console.log(
    "Overlapping profiles",
    profiles.size,
    "requests",
    jobs.map((r) => r.count),
    "reports",
    messages.length,
  );
  assert.equal(
    trial.providerStatus(reviewer).remaining.requests,
    12 - jobs.reduce((n, r) => n + r.count, 0),
  );
  const directories = new Set(),
    sessions = new Set();
  for (const { job, scope } of jobs) {
    const { attemptId, runId, workerId, taskId, path } = scope;
    const status = await call("get_worker_status", { runId });
    console.log(path, status.state, status.closeReason, status.turns[0].reason);
    assert.equal(status.state, "finished");
    if (!live)
      assert.equal(
        status.closeReason,
        path === "alpha.mjs" ? "report_grace_elapsed" : "end_turn",
      );
    assert.equal(status.observedModel, models[0]);
    assert.equal(status.observedEffort, "none");
    sessions.add(status.sessionId);
    const workspace = await call("inspect_workspace", {
      attemptId,
      includeContents: true,
    });
    directories.add(workspace.directory);
    assert.equal(workspace.base, base);
    assert.deepEqual(workspace.paths, [path]);
    const files = [{ path, content: scope.expected }];
    assert.deepEqual(workspace.changes, files);
    assert.equal(workspace.submission.digest, digest(JSON.stringify(files)));
    assert.equal(workspace.submission.final, true);
    const other = scopes.find((s) => s.runId !== runId);
    assert.equal(
      readFileSync(join(workspace.directory, path), "utf8"),
      scope.expected,
    );
    assert.equal(
      readFileSync(join(workspace.directory, other.path), "utf8"),
      original,
    );
    assert.throws(
      () =>
        trial.db.workspaces.submitAcp(trial.identity(job), attemptId, files),
      /lease/,
    );
    const report = messages.find((m) => m.attempt_id === attemptId);
    assert.equal(report.sender, workerId);
    assert.equal(report.recipient, reviewer);
    assert.equal(report.body, String(scope.sum));
    assert.equal(report.evidence, path);
    assert.equal(report.id, status.receipt.messageId);
    const events = trial.db.all(
      "SELECT kind,task_id FROM events WHERE attempt_id=? ORDER BY id",
      attemptId,
    );
    assert(events.every((e) => e.task_id === taskId));
    assert.deepEqual(
      events.map((e) => e.kind),
      ["assigned", "workspace", "claimed", "submitted", "completed"],
    );
    console.log(
      path,
      scope.sum,
      "patch",
      workspace.submission.digest.slice(0, 12),
      "attempt",
      attemptId,
    );
  }
  assert.equal(messages.length, 2);
  assert.equal(directories.size, 2);
  assert.equal(sessions.size, 2);
  for (const m of messages) {
    await call("review_result", {
      messageId: m.id,
      decision: "accept",
      note: "Checked file bytes, ownership, report and activity.",
    });
    await call("cleanup_workspace", {
      attemptId: m.attempt_id,
      writersStopped: true,
    });
  }
  assert.equal(
    git("worktree", "list", "--porcelain").split("worktree ").length,
    2,
  );
  assert.equal(git("status", "--porcelain"), "");
  assert.equal(git("rev-parse", "HEAD"), base);
  console.log(
    "Two verified patches, two accepted reports, worktrees retired, source unchanged.",
  );
} finally {
  await Promise.all(clients.map((c) => c.close()));
  for (const w of trial.db.all(
    "SELECT location FROM workspaces WHERE retired IS NULL",
  )) {
    if (w.location) rmSync(w.location, { recursive: true, force: true });
  }
  trial.db.db.close();
  rmSync(dirname(db), { recursive: true, force: true });
}
