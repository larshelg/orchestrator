// Mixed-team fixture. Default: real OpenCode, simulated Desktop and provider.
// --live: one disposable board. Two already-authorized Desktop chats use the
// printed local client. The driver never creates chats or sends Desktop turns.
import { strict as assert } from "node:assert";
import { randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import {
  mkdirSync,
  readFileSync,
  writeFileSync,
  rmSync,
  renameSync,
  readdirSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { z } from "zod";
import { connect, response, fixtureApproval } from "./acp-fixture.mjs";
import { initAcp, models } from "../dist/acp-runs.js";
import { openAcp } from "../dist/acp-worker.js";
import { openCode } from "../dist/opencode.js";
import { runOne } from "../dist/acp-driver.js";

const live = process.argv[2] === "--live";
const key = live ? process.env.MINIMAX_API_KEY : randomUUID();
delete process.env.MINIMAX_API_KEY;
assert(key, "Supply an authorized credential to the trial process only.");
const db = initAcp();
const dir = dirname(db);
const root = join(dir, "source");
process.env.COORDINATOR_DB = db;
process.env.COORDINATOR_WORKSPACE_ROOT = root;
const runs = openAcp(db);
const clients = [],
  jobs = [],
  launches = [];
const alpha = "alpha.json",
  beta = "beta.json";
const git = (...args) =>
  execFileSync("git", ["-C", root, "-c", "core.hooksPath=/dev/null", ...args], {
    encoding: "utf8",
  }).trim();
const read = (directory, path) =>
  JSON.parse(readFileSync(join(directory, path), "utf8"));
function check(directory) {
  const batch = z.strictObject({ total: z.int(), count: z.int() });
  const a = batch.parse(read(directory, alpha)),
    b = batch.parse(read(directory, beta));
  assert.deepEqual(a, { total: 18, count: 3 });
  assert.deepEqual(b, { total: 27, count: 3 });
  assert.equal((a.total + b.total) / (a.count + b.count), 7.5);
  return "Both JSON contracts passed. Combined mean 7.5.";
}

let worker, reviewer, work, call, assignment, candidate, codexReport, base;
const controller = new AbortController();
const trace = [];
async function dispatch(level) {
  let seen = 0;
  const ok = await runOne(
    runs,
    reviewer,
    async (job, update, canSend, reserve) => {
      assert.equal(job.effort, level);
      assert.equal(job.model, models[1]);
      assert.deepEqual(job.workspace, { base, paths: [beta] });
      const transport = async (url, options) => {
        const { body } = options;
        const data = z
          .object({
            model: z.literal("MiniMax-M3.1-Flash"),
            output_config: z.object({ effort: z.literal(level) }),
          })
          .parse(JSON.parse(body));
        assert.equal(url, "https://api.minimax.io/anthropic/v1/messages");
        assert(++seen <= 6 && canSend());
        if (live) {
          for (const privateValue of [
            "/Users/",
            key,
            job.lease,
            db,
            alpha,
            reviewer,
            worker,
          ])
            assert(!body.includes(privateValue));
          const payload = body.replace(
            /\/[a-zA-Z0-9_./-]*coord-opencode-[a-zA-Z0-9]+\/work/g,
            "/tmp/worker/work",
          );
          const result = await fetch(url, { ...options, body: payload });
          console.log(level, seen, result.status);
          return result;
        }
        const content =
          level === "medium" ? '{"total":27}' : '{"total":27,"count":3}';
        return response(
          seen,
          data.model,
          [
            { name: "coordinator_read_file", input: { path: beta } },
            {
              name: "coordinator_submit_changes",
              input: {
                files: [{ path: beta, content }],
                report: { summary: content, evidence: beta },
              },
            },
          ][seen - 1],
        );
      };
      return openCode(job, update, { key, transport, canSend, reserve });
    },
    controller.signal,
  );
  assert(ok);
  const status = runs.status(reviewer, launches.at(-1).runId);
  console.log("shutdown", level, status.state, status.closeReason, seen);
  trace.push({ level, seen });
  assert.equal(
    status.provider.remaining.requests,
    12 - trace.reduce((n, t) => n + t.seen, 0),
  );
}
async function launch(taskId) {
  const first = launches.length === 0;
  assert(first || launches.length === 1);
  const input = {
    taskId,
    requestId: randomUUID(),
    model: models[1],
    workspace: { base, paths: [beta] },
    ...(first
      ? {
          effort: "medium",
          instructions:
            "Controlled partial checkpoint. Submit only the total field in beta.json. Omit count this time and report the partial result for review.",
        }
      : {
          instructions:
            "The checkpoint omitted count. Start from the clean base and submit both total and count in beta.json.",
        }),
  };
  const run = await call("launch_worker", input);
  launches.push(run);
  jobs.push(
    dispatch(run.effort).catch(() => {
      console.error("Mixed pilot runner failed");
      controller.abort();
    }),
  );
  return { attemptId: run.attemptId, effort: run.effort };
}
async function inspect() {
  const statuses = await Promise.all(
    launches.map(({ runId }) => call("get_worker_status", { runId })),
  );
  const reports = (await call("get_inbox")).messages;
  const patches = [];
  for (const attemptId of [
    assignment.attemptId,
    ...statuses.map((s) => s.attemptId),
  ]) {
    // The file can be sealed before a report arrives, even on timeout.
    if (
      !runs.db.one(
        "SELECT 1 FROM submissions WHERE attempt_id=? AND final=1",
        attemptId,
      )
    )
      continue;
    const w = await call("inspect_workspace", {
      attemptId,
      includeContents: true,
    });
    assert.equal(w.base, base);
    assert(w.submission.final);
    patches.push(w);
  }
  return { statuses, reports, patches, trace };
}
async function action(id, command, arg) {
  if (command === "join") {
    assert(!worker || worker === id);
    worker = id;
    return "Waiting for reviewer assignment";
  }
  if (command === "assign") {
    if (!worker) return null;
    assert(!reviewer && id !== worker);
    reviewer = id;
    call = await connect(clients, db, reviewer, root);
    await call("register_session", { label: "Mixed reviewer" });
    runs.setEnabled(reviewer, true);
    const a = await call("create_task", {
      title: "Compute batch A",
      criteria:
        "Sum 4, 6 and 8. Replace alpha.json with a JSON object containing only total (sum) and count (number of inputs), both numeric.",
    });
    const b = await call("create_task", {
      title: "Compute batch B",
      criteria:
        "Sum 5, 9 and 13. Final beta.json must contain only numeric total (sum) and count (number of inputs). Follow this attempt's instructions for what to submit now. Read with coordinator_read_file, call coordinator_submit_changes once with full JSON text and a report object containing summary of your submission and evidence beta.json. Do not call complete_task after receiving messageId. After reporting reply DONE.",
    });
    runs.approve(
      reviewer,
      fixtureApproval([b.taskId], {
        model: models[1],
        efforts: ["medium", "high"],
        data: { base, paths: [beta] },
      }),
    );
    const { attemptId } = await call("assign_task", {
      taskId: a.taskId,
      workerId: worker,
      label: "Codex",
    });
    assignment = await call("prepare_workspace", {
      attemptId,
      kind: "local_worktree",
      base,
      paths: [alpha],
    });
    return { base, codex: attemptId, flash: await launch(b.taskId) };
  }
  if (command === "claim") {
    assert.equal(id, worker);
    if (!assignment) return null;
    assert(!work);
    work = await connect(clients, db, worker, root);
    await work("register_session", { label: "Codex" });
    const task = await work("claim_task", { attemptId: assignment.attemptId });
    assert.equal(task.workspace.directory, assignment.directory);
    return { ...task, original: read(assignment.directory, alpha) };
  }
  if (command === "submit") {
    assert.equal(id, worker);
    assert(work && !codexReport);
    const value = z
      .strictObject({ total: z.int(), count: z.int() })
      .parse(JSON.parse(arg));
    writeFileSync(join(assignment.directory, alpha), JSON.stringify(value));
    const attemptId = assignment.attemptId;
    const seal = await work("collect_changes", { attemptId, final: true });
    codexReport = await work("complete_task", {
      attemptId,
      summary: JSON.stringify(value),
      evidence: alpha,
    });
    return { seal, codexReport };
  }
  assert.equal(id, reviewer);
  const snapshot = await inspect();
  const { statuses, patches, reports } = snapshot;
  const last = statuses.at(-1);
  if (command === "status") return snapshot;
  if (last.state !== "finished" || !codexReport)
    return command === "wait" &&
      !["failed", "stopped", "interrupted"].includes(last.state)
      ? null
      : snapshot;
  if (command === "wait") return snapshot;
  assert.equal(last.observedModel, models[1]);
  assert.equal(last.observedEffort, last.effort);
  assert.equal(last.receipt.kind, "completed");
  assert(
    reports.some(
      (r) => r.id === last.receipt.messageId && r.attempt_id === last.attemptId,
    ),
  );
  if (command === "retry") {
    assert.equal(launches.length, 1);
    assert.match(arg, /count/i);
    assert.deepEqual(JSON.parse(patches[1].changes[0].content), { total: 27 });
    await call("review_result", {
      messageId: last.receipt.messageId,
      decision: "requeue",
      note: arg,
      nextEffort: "high",
    });
    return launch(last.taskId);
  }
  assert.equal(statuses.length, 2);
  assert.equal(statuses[0].receipt.decision, "requeue");
  assert.equal(last.effort, "high");
  assert.equal(new Set(patches.map((p) => p.directory)).size, 3);
  assert.equal(new Set(statuses.map((s) => s.sessionId)).size, 2);
  assert(statuses.every((s) => s.turns.length === 1));
  assert.equal(reports.length, 2);
  if (command === "verify") {
    const c = await call("prepare_integration", {
      attemptIds: [assignment.attemptId, last.attemptId],
    });
    assert.equal(git("status", "--porcelain"), "");
    check(c.directory);
    candidate = await runs.db.workspaces.verify(reviewer, c.integrationId, {
      command: ["node", "--test", "batch.test.mjs"],
    });
    return candidate;
  }
  assert.equal(command, "accept");
  assert.equal(arg, candidate.digest);
  const { integrationId, digest } = candidate;
  for (const m of reports)
    await call("review_result", {
      messageId: m.id,
      decision: "accept",
      note: candidate.verification,
    });
  const applied = await call("apply_integration", { integrationId, digest });
  assert(applied.applied);
  const evidence = check(root);
  assert.equal(git("rev-parse", "HEAD"), base);
  assert.equal(git("diff", "--name-only"), "alpha.json\nbeta.json");
  const decisions = runs.db.all(
    "SELECT attempt_id,decision FROM messages WHERE kind='completed' ORDER BY attempt_id",
  );
  assert.deepEqual(
    decisions.map((d) => d.decision),
    ["accept", "requeue", "accept"],
  );
  console.log({ base, digest, decisions, evidence, trace });
  await call("cleanup_workspace", { integrationId, writersStopped: true });
  for (const p of patches)
    await call("cleanup_workspace", {
      attemptId: p.attemptId,
      writersStopped: true,
    });
  assert.equal(
    git("worktree", "list", "--porcelain").split("worktree ").length,
    2,
  );
  return { applied, evidence, decisions, retired: 4 };
}

// Same-user test mailbox. Keep chat IDs and tool results inside the private
// temporary directory. Each request is consumed once, even on client timeout.
async function serve() {
  const client = join(dir, "desk.mjs");
  writeFileSync(
    client,
    `
 import {randomUUID} from "node:crypto";
 import {writeFileSync,renameSync,existsSync,readFileSync} from "node:fs";
 import {setTimeout as delay} from "node:timers/promises";
 process.chdir(import.meta.dirname);
 const [command,arg]=process.argv.slice(2);
 const id=process.env.CODEX_THREAD_ID;
 if(!id)throw Error("Missing Desktop identity");
 const deadline=Date.now()+240000;
 async function send(command){
 const name=randomUUID();
 writeFileSync(name,JSON.stringify({id,command,arg}));
 renameSync(name,name+".request");
 while(!existsSync(name+".reply")){
 if(Date.now()>deadline)throw Error("Timeout. Inspect before retrying.");
 await delay(200);
 }
 const result=JSON.parse(readFileSync(name+".reply","utf8"));
 if(result.error)throw Error(result.error);
 return result.value;
 }
 if(command==="claim")await send("join");
 while(Date.now()<deadline){
 const value=await send(command);
 if(value!==null){console.log(JSON.stringify(value));process.exit(0)}
 await delay(1200);
 }
 throw Error("No result yet.");
 `,
  );
  console.log("Desktop client", client);
  const deadline = Date.now() + 900000;
  while (Date.now() < deadline && !controller.signal.aborted) {
    for (const file of readdirSync(dir).filter((n) =>
      /^[a-f0-9-]{36}\.request$/.test(n),
    )) {
      const stem = join(dir, file.slice(0, -8));
      renameSync(join(dir, file), `${stem}.received`);
      const { id, command, arg } = z
        .object({
          id: z.uuid(),
          command: z.string(),
          arg: z.string().max(1000).optional(),
        })
        .parse(read(dir, file.replace(".request", ".received")));
      let result;
      try {
        result = { value: await action(id, command, arg) };
        if (result.value) console.log(command, "ok");
      } catch (e) {
        console.error(command, e.message);
        result = { error: e.message };
      }
      writeFileSync(stem, JSON.stringify(result));
      renameSync(stem, `${stem}.reply`);
      if (
        command === "wait" &&
        result.value?.statuses?.some((s) =>
          ["failed", "stopped", "interrupted"].includes(s.state),
        )
      ) {
        await delay(2000);
        throw Error("Stopped before acceptance. Check the last snapshot.");
      }
      if (command === "accept" && result.value?.applied?.applied) {
        await delay(2000);
        return;
      }
    }
    await delay(200);
  }
  throw Error("Trial stopped without acceptance.");
}
try {
  mkdirSync(root);
  git("init", "-q");
  for (const file of [alpha, beta]) writeFileSync(join(root, file), "{}");
  writeFileSync(
    join(root, "batch.test.mjs"),
    `import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read = path=>JSON.parse(readFileSync(path,"utf8"));
assert.deepEqual(read("alpha.json"),{total:18,count:3});
assert.deepEqual(read("beta.json"),{total:27,count:3});
`,
  );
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
    "Mixed team fixture",
  );
  base = git("rev-parse", "HEAD");
  if (live) await serve();
  else {
    const w = randomUUID(),
      r = randomUUID();
    await action(w, "join");
    await action(r, "assign");
    await action(w, "claim");
    await action(w, "submit", '{"total":18,"count":3}');
    await jobs[0];
    assert.equal(
      (await inspect()).statuses[0]?.state,
      "finished",
      "Medium Worker did not finish",
    );
    await action(
      r,
      "retry",
      "The checkpoint omitted count. Include the input count.",
    );
    await jobs[1];
    assert.equal(
      (await inspect()).statuses[1]?.state,
      "finished",
      "High Worker did not finish",
    );
    const c = await action(r, "verify");
    assert(c.verification && runs.db.workspaces.verified(c.integrationId));
    const result = await action(r, "accept", c.digest);
    assert(result.applied?.applied && result.retired === 4);
  }
  console.log("Mixed trial passed and worktrees retired.");
} finally {
  controller.abort();
  await Promise.allSettled(jobs);
  await Promise.all(clients.map((c) => c.close()));
  for (const w of runs.db.all(
    "SELECT location FROM workspaces WHERE retired IS NULL UNION SELECT location FROM integrations WHERE retired IS NULL",
  )) {
    if (
      w.location &&
      dirname(w.location) === dirname(dir) &&
      /^coordinator-ws-[a-zA-Z0-9]+$/.test(w.location.split("/").at(-1))
    )
      rmSync(w.location, { recursive: true, force: true });
  }
  runs.db.db.close();
  rmSync(dir, { recursive: true, force: true });
}
