// Real installed bundles and OpenCode, scripted model transport. The preload
// replaces fetch only in this trial's runner. No provider credentials or chats.
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import {
  existsSync,
  mkdtempSync,
  realpathSync,
  rmSync,
  writeFileSync,
  readFileSync,
} from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { setTimeout as delay } from "node:timers/promises";
import {
  activate,
  install,
  releaseDir,
  checkRelease,
} from "./installation.mjs";
import { connect, response } from "./acp-fixture.mjs";
import { z } from "zod";

const project = realpathSync(mkdtempSync(join(tmpdir(), "coord-installed-")));
const board = join(project, "board.sqlite");
const reviewer = randomUUID();
const clients = [];
let child, exited;
try {
  const build = install("dist", project);
  activate(build, process.execPath, project);
  const dir = releaseDir(build, project);
  checkRelease(dir, build);
  const runner = join(dir, "acp.mjs");
  const release = { project, build, server: join(dir, "desktop.mjs") };
  const client = () => connect(clients, board, reviewer, undefined, release);
  let call = await client();
  await call("register_session", { label: "Installed rehearsal" });
  assert.equal((await call("get_server_info")).loadedBuild, build);
  const env = {
    HOME: process.env.HOME,
    PATH: "/opt/homebrew/bin:/usr/bin:/bin",
    NODE_ENV: "production",
    COORDINATOR_BUILD: build,
    COORDINATOR_PROJECT_ROOT: project,
    COORDINATOR_DB: board,
  };
  const control = (action) =>
    z
      .object({
        state: z.string().optional(),
        enabled: z.boolean(),
        active: z.string().nullable().optional(),
        queued: z.number().optional(),
        opencode: z
          .object({ state: z.string(), version: z.string().optional() })
          .optional(),
      })
      .parse(
        JSON.parse(
          execFileSync(process.execPath, [runner, action, reviewer], {
            env,
            cwd: project,
            encoding: "utf8",
          }),
        ),
      );
  assert.equal(control("enable").enabled, true);
  const status = control("status");
  assert.equal(status.state, "stopped");
  assert.equal(status.opencode.state, "available");
  console.log("Isolated release", build, "OpenCode", status.opencode.version);
  const preload = join(project, "scripted.mjs");
  writeFileSync(
    preload,
    `
 import {existsSync,appendFileSync} from 'node:fs';
 import {setTimeout as delay} from "node:timers/promises";
 const response=${response.toString()};
 globalThis.fetch=async(url,options)=>{
   if(url!=="https://api.minimax.io/anthropic/v1/messages")throw Error("Unexpected request");
   const {model}=JSON.parse(options.body);
   appendFileSync("requests","x");
   while(!options.signal.aborted && !existsSync("deliver"))await delay(50);
   if(options.signal.aborted)throw Error("cancelled");
   if(!existsSync("submitted")){
      appendFileSync("submitted","x");
      return response(1,model,{name:"coordinator_complete_task",input:{summary:"18",evidence:"4, 6, 8"}})
   }
   // Hold the turn open to test the receipt-first shutdown path.
   while(!options.signal.aborted)await delay(50);
   throw Error("cancelled");
 };
 `,
  );
  const count = () =>
    existsSync(join(project, "requests"))
      ? readFileSync(join(project, "requests"), "utf8").length
      : 0;
  function start(once = false) {
    child = spawn(
      process.execPath,
      [
        "--import",
        preload,
        runner,
        "start",
        reviewer,
        ...(once ? ["--once"] : []),
      ],
      {
        cwd: project,
        env: { ...env, MINIMAX_API_KEY: "fixture-only" },
        stdio: ["ignore", "ignore", "inherit"],
      },
    );
    exited = new Promise((resolve, reject) => {
      child.once("error", reject);
      child.once("exit", resolve);
    });
  }
  async function until(check) {
    const deadline = Date.now() + 30000;
    while (Date.now() < deadline) {
      if (await check()) return;
      await delay(100);
    }
    throw Error("Timed out waiting for installed runner.");
  }
  async function launch() {
    const { taskId } = await call("create_task", {
      title: "Synthetic addition",
      criteria: "Sum 4, 6 and 8.",
    });
    const input = {
      taskId,
      requestId: randomUUID(),
      model: "minimax/MiniMax-M3.1-Flash",
      effort: "medium",
    };
    await call("launch_worker", input);
    return input;
  }
  const first = await launch();
  assert.equal(control("status").queued, 1);
  start();
  await until(() => count() === 1);
  const check = (input) =>
    call("get_worker_status", { runId: input.requestId });
  const before = await check(first);
  assert.equal(before.state, "busy");
  assert.equal(control("status").active, first.requestId);
  await clients[0].close();
  call = await client();
  const replay = await call("launch_worker", first);
  assert.equal(before.sessionId, replay.sessionId);
  assert.equal(replay.turns.length, 1);
  assert.equal(count(), 1);
  writeFileSync(join(project, "deliver"), "yes");
  await until(async () => (await check(first)).state === "finished");
  const done = await check(first);
  assert.equal(done.closeReason, "report_grace_elapsed");
  assert.equal(done.receipt.kind, "completed");
  const { messages } = await call("get_inbox");
  assert.equal(messages.length, 1);
  assert.equal(messages[0].body, "18");
  await call("review_result", {
    messageId: done.receipt.messageId,
    decision: "accept",
    note: "Verified sum",
  });
  console.log(
    "Reconnected during a turn. One receipt, one acceptance after",
    done.closeReason,
  );
  const prior = count();
  const second = await launch();
  await until(() => count() > prior);
  assert.equal(control("stop").state, "stopping");
  await until(() => child.exitCode !== null);
  assert.equal(await exited, 0);
  const stopped = await check(second);
  assert.equal(stopped.state, "stopped");
  assert.equal(stopped.receipt, null);
  assert.equal(control("status").state, "stopped");
  const after = count();
  start(true);
  await until(() => child.exitCode !== null);
  assert.equal(await exited, 0);
  assert.equal(count(), after);
  assert.deepEqual(await call("launch_worker", second), stopped);
  assert.equal((await check(first)).receipt.decision, "accept");
  assert.equal(control("disable").enabled, false);
  console.log(
    "Stopped before second receipt. Restart sent no duplicate. No real model traffic.",
  );
} finally {
  if (child && child.exitCode === null && !child.signalCode) {
    child.kill("SIGTERM");
    const deadline = setTimeout(() => child.kill("SIGKILL"), 7000);
    try {
      await exited;
    } finally {
      clearTimeout(deadline);
    }
  }
  await Promise.all(clients.map((c) => c.close()));
  rmSync(project, { force: true, recursive: true });
}
