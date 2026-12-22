import { verifyDesktopWorker } from "./verify-desktop-worker.mjs";
import { visibleTo } from "../src/desktop-catalog.ts";
// Real installed bundles and OpenCode, scripted model transport. The preload
// replaces fetch only in this trial's runner. No provider credentials or chats.
import assert from "node:assert/strict";
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  symlinkSync,
  mkdtempSync,
  realpathSync,
  rmSync,
  writeFileSync,
  readFileSync,
} from "node:fs";
import { join } from "node:path";
import { homedir, tmpdir } from "node:os";
import { setTimeout as delay } from "node:timers/promises";
import {
  activate,
  install,
  pinned,
  releaseDir,
  checkRelease,
} from "./installation.mjs";
import { connect, response, fixtureApproval } from "./acp-fixture.mjs";
import { diagnostic } from "../dist/failures.js";
import { z } from "zod";

const project = realpathSync(mkdtempSync(join(tmpdir(), "coord-installed-")));
const board = join(project, "board.sqlite");
const reviewer = randomUUID();
const clients = [];
const originalPin = pinned();
const subscription = process.argv[2] === "--subscription";
const syntheticKey = subscription ? `sk-cp-${randomUUID()}` : randomUUID();
let logs = "";
let child, exited;
try {
  const build = install("dist", project);
  activate(build, process.execPath, project);
  assert.equal(pinned(project), build);
  const dir = releaseDir(build, project);
  checkRelease(dir, build);
  const runner = join(dir, "acp.mjs");
  const release = { project, build, server: join(dir, "desktop.mjs") };
  const client = () => connect(clients, board, reviewer, undefined, release);
  let call = await client();
  await call("register_session", { label: "Installed rehearsal" });
  const info = await call("get_server_info");
  assert.equal(info.transport, "stdio");
  assert.equal(info.reloadRequired, false);
  for (const id of [info.loadedBuild, info.diskBuild, info.configuredBuild])
    assert.equal(id, build);
  const { tools } = await clients[0].listTools();
  const allowed = z
    .array(z.string())
    .parse(
      JSON.parse(
        readFileSync(new URL("./tools.json", import.meta.url), "utf8"),
      ),
    );
  assert.deepEqual(
    tools.map((tool) => tool.name).sort(),
    allowed.filter((name) => visibleTo("coordinator", name)),
  );
  const workerCount = await verifyDesktopWorker(
    process.execPath,
    release.server,
    allowed,
  );
  console.log("Verified", workerCount, "dedicated Desktop Worker tools.");
  for (const name of ["show_board", "show_mission_control"]) {
    const uri = tools.find((tool) => tool.name === name)._meta.ui.resourceUri;
    const { contents } = await clients[0].readResource({ uri });
    assert.match(contents[0].text, /<script type="module">/);
    assert.deepEqual(contents[0]._meta.ui.csp, {
      resourceDomains: [],
      connectDomains: [],
    });
  }
  console.log(
    "Verified isolated pin,",
    tools.length,
    "reviewer tools and both offline views.",
  );
  const home = join(project, "home");
  const bin = ".local/opencode-v2/bin";
  const data = join(home, ".local/share/opencode");
  mkdirSync(join(home, bin), { recursive: true });
  mkdirSync(data, { recursive: true });
  const env = {
    HOME: home,
    COORDINATOR_MINIMAX_CREDENTIAL_SOURCE: subscription
      ? "opencode-subscription"
      : "opencode",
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
  // An empty account must not fall back to a shared install on PATH.
  assert.equal(control("status").opencode.state, "missing");
  symlinkSync(join(homedir(), bin, "opencode"), join(home, bin, "opencode"));
  const status = control("status");
  assert.equal(status.state, "stopped");
  assert.deepEqual(status.opencode, { state: "available", version: "2.6.7" });
  console.log("Isolated release", build, "OpenCode", status.opencode.version);
  const preload = join(project, "scripted.mjs");
  writeFileSync(
    preload,
    `
 import {existsSync,appendFileSync,readFileSync} from 'node:fs';
 import {join} from 'node:path';
 import assert from 'node:assert/strict';
 import {setTimeout as delay} from "node:timers/promises";
 import processes from "node:child_process";
 import {syncBuiltinESMExports} from "node:module";
 const secret=${JSON.stringify(syntheticKey)};
 const spawn=processes.spawn;
 processes.spawn=(executable,args,options)=>{
   if (args.at(-1)==="acp") {
     assert.equal(executable,"/usr/bin/sandbox-exec");
     assert.equal(args[0],"-p");
     assert.match(args[1],/deny network-outbound/);
     assert.equal(args[2],join(process.env.HOME,".local/opencode-v2/bin/opencode"));
     assert.equal(args.length,4);
     const local=options.env.MINIMAX_API_KEY;
     const config=readFileSync(join(options.env.XDG_CONFIG_HOME,"opencode/opencode.json"),"utf8");
     if(process.env.MINIMAX_API_KEY || !/^[0-9a-f]{64}$/.test(local) || JSON.stringify([args,options,config]).includes(secret) || config.includes(local))
       throw Error("Unexpected child credential");
     appendFileSync("checked-child","x");
   }
   return spawn(executable,args,options);
 };
 syncBuiltinESMExports();
 const response=${response.toString()};
 globalThis.fetch=async(url,options)=>{
   if(${subscription} && url==="https://api.minimax.io/backend/account/token_plan/remains_percent"){
     if(options.headers.Authorization!=="Bearer "+secret||options.body||options.redirect!=="error")throw Error("Invalid quota check");
     appendFileSync("quota-checks","x");
     return Response.json({base_resp:{status_code:0},model_remains:[{model_name:"general",current_interval_status:1,current_weekly_status:1}]});
   }
   if(url!=="https://api.minimax.io/anthropic/v1/messages")throw Error("Unexpected request");
   if(options.body.includes(secret)||options.headers.Authorization!=="Bearer "+secret)throw Error("Unexpected credential placement");
   const {model,output_config,tools}=JSON.parse(options.body);
   assert.equal(model,"MiniMax-M3.1-Flash");
   assert.equal(output_config.effort,"medium");
   assert.deepEqual(tools.map(t=>t.name).sort(),["coordinator_complete_task","coordinator_fail_task","coordinator_report_blocker","coordinator_update_progress"]);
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
  function start(once = false, environmentKey = syntheticKey) {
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
        env: once
          ? {
              ...env,
              COORDINATOR_MINIMAX_CREDENTIAL_SOURCE: "env",
              MINIMAX_API_KEY: environmentKey,
            }
          : env,
        stdio: ["ignore", "pipe", "pipe"],
      },
    );
    for (const stream of [child.stdout, child.stderr])
      stream.on("data", (chunk) => {
        logs += chunk;
      });
    exited = new Promise((resolve, reject) => {
      child.once("error", reject);
      child.once("close", resolve);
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
  async function task() {
    const { taskId } = await call("create_task", {
      title: "Synthetic addition",
      criteria: "Sum 4, 6 and 8.",
    });
    return taskId;
  }
  async function launch(taskId) {
    const input = {
      taskId,
      requestId: randomUUID(),
      model: "minimax/MiniMax-M3.1-Flash",
      effort: "medium",
    };
    await call("launch_worker", input);
    return input;
  }
  const tasks = [await task(), await task()];
  const operator = (action, args = [], input) =>
    z
      .object({
        id: z.uuid(),
        state: z.string(),
        remaining: z.object({
          requests: z.int(),
          inputBytes: z.int(),
          outputTokens: z.int(),
        }),
        unconfirmed: z.int(),
      })
      .parse(
        JSON.parse(
          execFileSync(process.execPath, [runner, action, reviewer, ...args], {
            env,
            cwd: project,
            encoding: "utf8",
            input: JSON.stringify(input),
          }),
        ),
      );
  await assert.rejects(launch(tasks[0]), /approval missing/);
  assert.equal(count(), 0);
  const grant = operator(
    "approve",
    [],
    fixtureApproval(tasks, {
      model: "minimax/MiniMax-M3.1-Flash",
      efforts: ["medium"],
      requests: 3,
      ...(subscription
        ? { subscription: { automaticCredits: "verified-off" } }
        : {}),
    }),
  );
  const first = await launch(tasks[0]);
  const check = (input) =>
    call("get_worker_status", { runId: input.requestId });
  const queued = await check(first);
  assert.equal(queued.state, "queued");
  assert.equal(control("status").queued, 1);
  // The selected store must fail closed even if the environment has a key.
  const missing = spawnSync(
    process.execPath,
    ["--import", preload, runner, "start", reviewer, "--once"],
    {
      cwd: project,
      env: { ...env, MINIMAX_API_KEY: syntheticKey },
      encoding: "utf8",
      timeout: 10000,
    },
  );
  assert.equal(missing.status, 1);
  // The installed CLI exposes fixed diagnostics only. Credential parsing and
  // source-specific errors are tested inside the process in minimax-credentials.
  assert.deepEqual(JSON.parse(missing.stderr), diagnostic("OPERATION_FAILED"));
  assert(
    !missing.stderr.includes(syntheticKey) &&
      !missing.stdout.includes(syntheticKey),
  );
  assert.equal(control("status").queued, 1);
  assert.deepEqual(await check(first), queued);
  assert.deepEqual(operator("budget"), grant);
  assert.equal(count(), 0);
  console.log(
    "Missing saved key left the job queued and all limits unchanged.",
  );
  writeFileSync(
    join(data, "auth.json"),
    JSON.stringify({
      minimax: { type: "api", key: syntheticKey },
    }),
    { mode: 0o600 },
  );
  start();
  await until(() => count() === 1);
  const before = await check(first);
  assert.equal(before.state, "busy");
  assert.equal(control("status").active, first.requestId);
  await clients[0].close();
  call = await client();
  const replay = await call("launch_worker", first);
  assert.equal(before.sessionId, replay.sessionId);
  assert.equal(replay.turns.length, 1);
  assert.equal(count(), 1);
  if (subscription) {
    // The old ACP process exceeded the trial cutoff before a slow first reply.
    await delay(15000);
    assert.equal((await check(first)).state, "busy");
    assert.equal(count(), 1);
    console.log("Waited 15 seconds for the first response without a resend.");
  }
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
  const second = await launch(tasks[1]);
  await until(() => count() > prior);
  assert.equal(control("stop").state, "stopping");
  await until(() => child.exitCode !== null);
  assert.equal(await exited, 0);
  const stopped = await check(second);
  assert.equal(stopped.state, "stopped");
  assert.equal(stopped.receipt, null);
  assert.equal(control("status").state, "stopped");
  const after = count();
  if (subscription) {
    assert.equal(
      readFileSync(join(project, "quota-checks"), "utf8").length,
      1 + after,
    );
    console.log("Subscription startup and every send checked quota.");
  }
  if (subscription) {
    const beforeRestart = logs.length;
    start(true);
    await until(() => child.exitCode !== null);
    assert.equal(await exited, 1);
    assert.deepEqual(
      JSON.parse(logs.slice(beforeRestart)),
      diagnostic("OPERATION_FAILED"),
    );
    assert.equal(count(), after);
    assert.deepEqual(await check(second), stopped);
    console.log("Refused a subscription key in metered environment mode.");
  }
  // A fresh, unrelated environment key must not revive stopped work.
  const restartKey = randomUUID();
  start(true, restartKey);
  await until(() => child.exitCode !== null);
  assert.equal(await exited, 0);
  assert.equal(count(), after);
  assert.deepEqual(await call("launch_worker", second), stopped);
  assert.equal((await check(first)).receipt.decision, "accept");
  const budget = operator("budget");
  assert.equal(budget.remaining.requests, 0);
  assert.equal(budget.unconfirmed, 2);
  assert.equal(operator("revoke", [grant.id]).state, "revoked");
  assert.equal((await check(first)).receipt.decision, "accept");
  assert.equal(control("disable").enabled, false);
  assert.equal(readFileSync(join(project, "checked-child"), "utf8"), "xx");
  assert(
    logs.includes(build) &&
      !logs.includes(syntheticKey) &&
      !logs.includes(restartKey),
  );
  for (const file of [board, `${board}-wal`])
    if (existsSync(file)) {
      assert(!readFileSync(file).includes(syntheticKey));
      assert(!readFileSync(file).includes(restartKey));
    }
  console.log(
    "Two isolated child credentials. Three reservations, two unconfirmed. No key in request bodies, board or runner logs.",
  );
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
  assert.equal(pinned(), originalPin);
}
