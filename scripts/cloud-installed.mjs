import { visibleTo } from "../src/desktop-catalog.ts";
// A real installed gateway, temporary account keys and a local tunnel stand-in.
// The reviewer and both Workers are scripted. No account or external traffic.
import assert from "node:assert/strict";
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { request } from "node:http";
import { once } from "node:events";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { generateKeyPair, exportJWK, SignJWT } from "jose";
import { z } from "zod";
import { Store } from "../dist/store.js";
import { digest } from "../dist/workspace-files.js";
import { install, activate, releaseDir, pinned } from "./installation.mjs";
import { connect } from "./acp-fixture.mjs";
import { verifyCloud } from "./cloud-catalog.mjs";

const project = realpathSync(mkdtempSync(join(tmpdir(), "coord-6e-")));
const board = join(project, "board.sqlite"),
  root = join(project, "repo"),
  config = join(project, "account.json");
const reviewer = randomUUID(),
  worker = randomUUID(),
  local = randomUUID();
const clients = [];
const saved = pinned();
const db = new Store(board, Date.now, root);
const { privateKey, publicKey } = await generateKeyPair("RS256");
const account = {
  issuer: "https://issuer.invalid",
  subject: randomUUID(),
  resource: "https://worker.invalid/mcp",
  jwks: { keys: [{ ...(await exportJWK(publicKey)), kid: "test" }] },
};
const sign = (claims = {}, key = privateKey, typ = "at+jwt") =>
  new SignJWT({
    iss: account.issuer,
    sub: account.subject,
    aud: account.resource,
    scope: "coordinator.worker",
    exp: Math.floor(Date.now() / 1000) + 300,
    ...claims,
  })
    .setIssuedAt()
    .setProtectedHeader({ alg: "RS256", kid: "test", typ })
    .sign(key);
const token = await sign();
let child,
  exited,
  logs = "";
const status = z.object({
  ready: z.boolean(),
  endpoint: z.url().optional(),
  authentication: z.enum(["oauth", "private"]),
  catalog: z.string(),
  build: z.string(),
  tunnel: z.string(),
});
const registration = z.object({ proof: z.string(), challenge: z.uuid() });
try {
  const build = install("dist", project);
  activate(build, process.execPath, project, true);
  const dir = releaseDir(build, project),
    gateway = join(dir, "cloud.mjs");
  const review = verifyCloud(build, null, project);
  const env = {
    NODE_ENV: "production",
    COORDINATOR_PROJECT_ROOT: project,
    COORDINATOR_BUILD: build,
    COORDINATOR_DB: board,
    HOME: project,
    PATH: "/usr/bin:/bin",
  };
  const control = (action, ...args) =>
    JSON.parse(
      execFileSync(
        process.execPath,
        [gateway, action, reviewer, ...args.map(String)],
        {
          cwd: project,
          encoding: "utf8",
          timeout: 6000,
          env,
          stdio: ["ignore", "pipe", "pipe"],
        },
      ),
    );
  const start = async (mode = "rehearse") => {
    child = spawn(process.execPath, [gateway, mode, reviewer, config], {
      env,
      cwd: project,
      stdio: ["ignore", "pipe", "pipe"],
    });
    exited = once(child, "exit");
    for (const stream of [child.stdout, child.stderr])
      stream.on("data", (chunk) => {
        logs += chunk;
      });
    for (let i = 0; i < 30; i++) {
      if (child.exitCode !== null)
        throw Error("Isolated gateway exited before readiness.");
      await delay(120);
      if (!logs.includes(build)) continue;
      try {
        const info = status.parse(control("status"));
        if (info.ready) return info;
      } catch {
        /* Socket not yet ready. */
      }
    }
    throw Error("Timed out waiting for isolated gateway");
  };
  const stop = async () => {
    control("stop");
    assert.equal((await exited)[0], 0);
  };
  mkdirSync(root);
  const git = (...args) => execFileSync("git", ["-C", root, ...args]);
  git("init", "-q");
  writeFileSync(join(root, "base"), "unchanged");
  writeFileSync(
    join(root, "sum.test.mjs"),
    `import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
assert.equal(Number(readFileSync("a.txt")) + Number(readFileSync("b.txt")),42);
`,
  );
  git("add", "base", "sum.test.mjs");
  git(
    "-c",
    "user.name=Trial",
    "-c",
    "user.email=trial@example.invalid",
    "-c",
    "commit.gpgsign=false",
    "commit",
    "-qm",
    "fixture",
  );
  const release = { project, build, server: join(dir, "desktop.mjs") };
  const reviewCall = await connect(clients, board, reviewer, root, release);
  await reviewCall("register_session", { label: "Reviewer" });
  const serverInfo = await reviewCall("get_server_info");
  assert.equal(serverInfo.reloadRequired, false);
  for (const id of [
    serverInfo.loadedBuild,
    serverInfo.diskBuild,
    serverInfo.configuredBuild,
  ])
    assert.equal(id, build);
  const desktop = await clients[0].listTools();
  assert.deepEqual(
    desktop.tools.map((tool) => tool.name).sort(),
    z
      .array(z.string())
      .parse(
        JSON.parse(
          readFileSync(new URL("./tools.json", import.meta.url), "utf8"),
        ),
      )
      .filter((name) => visibleTo("coordinator", name)),
  );
  console.log(
    "Desktop stdio verified",
    desktop.tools.length,
    "tools on the same pin.",
  );
  async function assign(workerId, path, kind) {
    const task = await reviewCall("create_task", {
      title: path,
      criteria: "Return a verified number",
    });
    const { attemptId } = await reviewCall("assign_task", {
      taskId: task.taskId,
      workerId,
      label: path,
    });
    const workspace = await reviewCall("prepare_workspace", {
      attemptId,
      kind,
      paths: [path],
    });
    return { attemptId, ...workspace };
  }
  const a = await assign(local, "a.txt", "local_worktree");
  const b = await assign(worker, "b.txt", "cloud_sandbox");
  const localCall = await connect(clients, board, local, root, release);
  await localCall("register_session", { label: "Local" });
  writeFileSync(config, JSON.stringify({ account }));
  let info = await start();
  assert.equal(info.build, build);
  assert.equal(info.tunnel, "off");
  assert.equal(info.authentication, "oauth");
  assert.equal(info.catalog, review.id);
  assert.notEqual(
    spawnSync(process.execPath, [gateway, "rehearse", reviewer, config], {
      env,
      cwd: project,
      timeout: 4000,
    }).status,
    0,
  );
  const metadata = await fetch(
    new URL("/.well-known/oauth-protected-resource/mcp", info.endpoint),
    { headers: { connection: "close" } },
  );
  assert.deepEqual(await metadata.json(), {
    resource: account.resource,
    authorization_servers: [account.issuer],
    scopes_supported: ["coordinator.worker"],
    bearer_methods_supported: ["header"],
  });
  const rpc = (method, params, bearer) =>
    fetch(info.endpoint, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(bearer ? { authorization: `Bearer ${bearer}` } : {}),
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
      signal: AbortSignal.timeout(5000),
    });
  const list = z.object({
    result: z.object({ tools: z.array(z.looseObject({ name: z.string() })) }),
  });
  const { tools } = list.parse(
    await (await rpc("tools/list", {})).json(),
  ).result;
  const expected = z
    .object({ tools: z.array(z.unknown()) })
    .parse(JSON.parse(readFileSync(join(dir, "cloud-tools.json"), "utf8")));
  assert.deepEqual(
    tools.sort((x, y) => x.name.localeCompare(y.name)),
    expected.tools,
  );
  assert.equal(tools.length, 7);
  const def = z.object({
    _meta: z.object({ securitySchemes: z.array(z.unknown()) }),
  });
  for (const tool of tools)
    assert.deepEqual(def.parse(tool)._meta.securitySchemes, [
      { type: "oauth2", scopes: ["coordinator.worker"] },
    ]);
  const access = (name, args, session = "chat") => ({
    name,
    arguments: args,
    _meta: { "openai/session": session },
  });
  const register = access("register_session", { catalog: info.catalog });
  const other = await generateKeyPair("RS256");
  for (const bad of [
    null,
    "invalid",
    await sign({ iss: "https://other.invalid" }),
    await sign({ aud: "other" }),
    await sign({ exp: 1 }),
    await sign({ sub: "other" }),
    await sign({ scope: "other" }),
    await sign({}, other.privateKey),
    await sign({}, privateKey, "JWT"),
  ]) {
    const response = await rpc("tools/call", register, bad);
    assert.equal(response.status, 401);
    assert.match(response.headers.get("www-authenticate"), /resource_metadata/);
    assert.equal(await response.text(), "");
  }
  const result = z.object({
    result: z.object({
      isError: z.boolean().optional(),
      content: z.array(z.object({ text: z.string() })),
    }),
  });
  const call = async (name, args, session = "chat") => {
    const response = await rpc(
      "tools/call",
      access(name, args, session),
      token,
    );
    assert.equal(response.status, 200);
    const body = result.parse(await response.json()).result;
    if (body.isError) throw Error("Rejected");
    return z
      .record(z.string(), z.unknown())
      .parse(JSON.parse(body.content[0].text));
  };
  await assert.rejects(call("register_session", {}));
  await assert.rejects(call("register_session", { catalog: "0".repeat(64) }));
  const grant = async () => {
    const { challenge, proof } = registration.parse(
      await call("register_session", { catalog: info.catalog }),
    );
    const input = { proof, attemptId: b.attemptId };
    await assert.rejects(call("claim_task", input));
    assert.throws(() => control("approve", local, a.attemptId, challenge));
    control("approve", worker, b.attemptId, challenge);
    assert.throws(() => control("approve", worker, b.attemptId, challenge));
    return input;
  };
  const original = await grant();
  await assert.rejects(call("claim_task", original, "other"));
  const claim = await call("claim_task", original);
  assert.equal(claim.title, "b.txt");
  assert(!JSON.stringify(claim).includes(project));
  assert.equal(
    (
      await rpc(
        "tools/call",
        access("update_progress", { ...original, detail: "missing token" }),
      )
    ).status,
    401,
  );
  await call("report_blocker", { ...original, detail: "waiting" });
  control("revoke", b.attemptId);
  await assert.rejects(
    call("update_progress", { ...original, detail: "late" }),
  );
  const renewed = await grant();
  await call("update_progress", { ...renewed, detail: "resumed" });
  await stop();
  console.log(
    "Verified",
    build,
    "and seven Worker tools. OAuth checks, stale catalog, local scope and revocation passed.",
  );
  info = await start();
  await assert.rejects(
    call("update_progress", { ...renewed, detail: "stale" }),
  );
  const fresh = await grant();
  await localCall("claim_task", { attemptId: a.attemptId });
  writeFileSync(join(a.directory, "a.txt"), "17");
  await localCall("collect_changes", { attemptId: a.attemptId, final: true });
  const receipt = await localCall("complete_task", {
    attemptId: a.attemptId,
    summary: "17",
    evidence: "local check",
  });
  const content = "25";
  const upload = {
    ...fresh,
    base: b.base,
    tree: b.tree,
    final: true,
    files: [{ path: "b.txt", content, sha256: digest(content) }],
  };
  await assert.rejects(call("submit_changes", { ...upload, base: "wrong" }));
  await call("submit_changes", upload);
  const report = { ...fresh, summary: "25", evidence: "remote check" };
  const sent = await call("complete_task", report);
  assert.deepEqual(await call("complete_task", report), sent);
  assert.equal(
    db.inbox(reviewer).filter((m) => m.kind === "completed").length,
    2,
  );
  const combined = await reviewCall("prepare_integration", {
    attemptIds: [a.attemptId, b.attemptId],
  });
  const check = (dir) => {
    assert.equal(
      Number(readFileSync(join(dir, "a.txt"))) +
        Number(readFileSync(join(dir, "b.txt"))),
      42,
    );
    return "sum verified";
  };
  check(combined.directory);
  await db.workspaces.verify(reviewer, combined.integrationId, {
    command: ["node", "--test", "sum.test.mjs"],
  });
  for (const message of [receipt.messageId, sent.messageId])
    await reviewCall("review_result", {
      messageId: message,
      decision: "accept",
      note: "independent sum check",
    });
  await reviewCall("apply_integration", {
    integrationId: combined.integrationId,
    digest: combined.digest,
  });
  check(root);
  await reviewCall("cleanup_workspace", {
    integrationId: combined.integrationId,
    writersStopped: true,
  });
  for (const attemptId of [a.attemptId, b.attemptId])
    await reviewCall("cleanup_workspace", { attemptId, writersStopped: true });
  const last = db.create(reviewer, "Failure", "Explain");
  const attempt = db.assign(reviewer, last.taskId, worker, "Failure");
  const failure = registration.parse(
    await call("register_session", { catalog: info.catalog }),
  );
  control("approve", worker, attempt.attemptId, failure.challenge);
  const lastGrant = { proof: failure.proof, attemptId: attempt.attemptId };
  await call("claim_task", lastGrant);
  await call("fail_task", {
    ...lastGrant,
    summary: "No input",
    evidence: "fixture",
  });
  assert.equal(
    db.inbox(reviewer).filter((m) => m.kind === "completed").length,
    0,
  );
  assert.equal(
    db.all(
      "SELECT id FROM messages WHERE kind='completed' AND decision='accept'",
    ).length,
    2,
  );
  assert.equal(db.all("SELECT id FROM messages WHERE kind='failed'").length, 1);
  await stop();
  console.log(
    "Restart fenced stale proof. Two reviewed inputs, verified sum 42, one remote completion despite replay.",
  );
  // Only the fake HOME contains this stand-in. No real runtime client or credential is used.
  const keyFile = join(project, "fake-key");
  const mockSocket = join(project, "mock");
  const tunnel = { id: "tunnel_fixture", keyFile };
  for (const bad of [
    { tunnel },
    { mode: "private" },
    { mode: "private", account, tunnel },
    { mode: "invalid", tunnel },
  ]) {
    writeFileSync(config, JSON.stringify(bad));
    assert.equal(
      spawnSync(process.execPath, [gateway, "start", reviewer, config], {
        env,
        cwd: project,
        timeout: 4000,
      }).status,
      1,
    );
  }
  writeFileSync(keyFile, randomUUID(), { mode: 0o600 });
  mkdirSync(join(project, ".local/bin"), { recursive: true });
  writeFileSync(
    join(project, ".local/bin/tunnel-client"),
    `#!${process.execPath}
import http from 'node:http';
import fs from 'node:fs';
const param=name=>process.argv[process.argv.indexOf(name)+1];
if(new URL(param("--mcp.server-url").split(",")[0].slice(4)).hostname!=="127.0.0.1" || !param("--control-plane.api-key").startsWith("file:") || process.env.COORDINATOR_DB) process.exit(2);
if(param("--log.format")!=="json" || param("--log.level")!=="warn")process.exit(4);
const target=param("--mcp.server-url").match(/unix-socket=([^,]+)/)?.[1];
if(target){
 const link=process.env.COORDINATOR_LINK;
 if(!link||process.argv.join(" ").includes(link)||param("--mcp.oauth-discovery")!=="disabled"||param("--mcp.extra-headers")!=="X-Coordinator-Link: env:COORDINATOR_LINK")process.exit(3);
 // Exercise the forwarding boundary without returning its secret to the driver.
 http.createServer((req,res)=>{
   const headers={host:"127.0.0.1","content-type":"application/json"};
   if(req.url!=="/missing")headers["x-coordinator-link"]=req.url==="/wrong"?"0".repeat(64):link;
   const send=http.request({socketPath:target,path:"/mcp",method:"POST",headers},response=>{
     res.writeHead(response.statusCode);response.pipe(res);
   });
   req.pipe(send);
 }).listen(${JSON.stringify(mockSocket)});
}
setInterval(()=>{if(fs.existsSync(${JSON.stringify(join(project, "fail"))}))process.exit(1)},100);
const server=http.createServer((req,res)=>{res.writeHead(["/healthz","/readyz"].includes(req.url)?200:404);res.end();});
server.listen(0,"127.0.0.1",()=>fs.writeFileSync(param("--health.url-file"),"http://127.0.0.1:"+server.address().port));
`,
    { mode: 0o700 },
  );
  writeFileSync(
    config,
    JSON.stringify({ account, tunnel: { id: "tunnel_fixture", keyFile } }),
  );
  info = await start("start");
  assert.equal(info.tunnel, "ready");
  const marker = join(project, "fail");
  writeFileSync(marker, "fail");
  const timeout = setTimeout(() => child.kill("SIGKILL"), 6500);
  const [failureExit] = await exited;
  clearTimeout(timeout);
  assert.equal(failureExit, 1);
  rmSync(marker);
  info = await start("start");
  assert.equal(info.tunnel, "ready");
  await stop();
  writeFileSync(config, JSON.stringify({ mode: "private", tunnel }));
  info = await start("start");
  assert.equal(info.authentication, "private");
  assert.equal(info.endpoint, undefined);
  assert.equal(info.tunnel, "ready");
  assert.notEqual(info.catalog, review.id);
  const privateRpc = async (method, params, path = "/") => {
    const req = request({
      socketPath: mockSocket,
      path,
      method: "POST",
      agent: false,
      signal: AbortSignal.timeout(5000),
    });
    const reply = once(req, "response");
    req.end(JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }));
    const [response] = await reply;
    let body = "";
    for await (const chunk of response) body += chunk;
    return { code: response.statusCode, body };
  };
  const advertised = list.parse(
    JSON.parse((await privateRpc("tools/list", {})).body),
  ).result.tools;
  const wanted = list.parse({
    result: JSON.parse(
      readFileSync(join(dir, "cloud-private-tools.json"), "utf8"),
    ),
  }).result.tools;
  assert.deepEqual(
    advertised.sort((x, y) => x.name.localeCompare(y.name)),
    wanted,
  );
  for (const tool of advertised)
    assert.deepEqual(def.parse(tool)._meta.securitySchemes, [
      { type: "noauth" },
    ]);
  const privateCall = async (name, args, session = "private") => {
    const response = await privateRpc(
      "tools/call",
      access(name, args, session),
    );
    assert.equal(response.code, 200);
    const parsed = result.parse(JSON.parse(response.body)).result;
    if (parsed.isError) throw Error("Rejected");
    return z
      .record(z.string(), z.unknown())
      .parse(JSON.parse(parsed.content[0].text));
  };
  for (const path of ["/missing", "/wrong"]) {
    const denied = await privateRpc(
      "tools/call",
      access("register_session", { catalog: info.catalog }),
      path,
    );
    assert.equal(denied.code, 403);
  }
  await assert.rejects(privateCall("register_session", { catalog: review.id }));
  const item = await assign(randomUUID(), "c.txt", "cloud_sandbox");
  const remoteWorker = db.one(
    "select worker from attempts where id=?",
    item.attemptId,
  ).worker;
  const priv = registration.parse(
    await privateCall("register_session", { catalog: info.catalog }),
  );
  const permit = { proof: priv.proof, attemptId: item.attemptId };
  await assert.rejects(privateCall("claim_task", permit));
  control("approve", remoteWorker, item.attemptId, priv.challenge);
  await assert.rejects(privateCall("claim_task", permit, "impostor"));
  await assert.rejects(
    privateCall("claim_task", { ...permit, proof: "0".repeat(48) }),
  );
  assert.equal((await privateCall("claim_task", permit)).title, "c.txt");
  await privateCall("report_blocker", { ...permit, detail: "wait" });
  await privateCall("update_progress", { ...permit, detail: "resolved" });
  await privateCall("submit_changes", {
    ...permit,
    base: item.base,
    tree: item.tree,
    final: true,
    files: [{ path: "c.txt", content: "42", sha256: digest("42") }],
  });
  const done = { ...permit, summary: "42", evidence: "verified" };
  assert.deepEqual(
    await privateCall("complete_task", done),
    await privateCall("complete_task", done),
  );
  control("revoke", item.attemptId);
  await assert.rejects(privateCall("complete_task", done));
  const failId = randomUUID();
  const failTask = db.create(reviewer, "Interrupted", "Report failure");
  const failAttempt = db.assign(reviewer, failTask.taskId, failId, "Trial");
  const second = registration.parse(
    await privateCall("register_session", { catalog: info.catalog }, "another"),
  );
  control("approve", failId, failAttempt.attemptId, second.challenge);
  const failInput = { attemptId: failAttempt.attemptId, proof: second.proof };
  await privateCall("claim_task", failInput, "another");
  await privateCall(
    "fail_task",
    { ...failInput, summary: "stopped", evidence: "fixture" },
    "another",
  );
  console.log(
    "Private Unix socket verified seven calls, stale schema, missing or wrong link, cross-session denial, replay and revocation.",
  );
  writeFileSync(join(project, ".codex", "config.toml"), "");
  const deadline = setTimeout(() => child.kill("SIGKILL"), 5000);
  const [exit] = await exited;
  clearTimeout(deadline);
  assert.equal(exit, 1);
  for (const secret of [
    token,
    priv.proof,
    second.proof,
    original.proof,
    renewed.proof,
    fresh.proof,
    failure.proof,
  ]) {
    assert(!logs.includes(secret));
    for (const file of [board, `${board}-wal`])
      if (existsSync(file)) assert(!readFileSync(file).includes(secret));
  }
  assert.equal(db.one("PRAGMA integrity_check").integrity_check, "ok");
  assert.deepEqual(db.all("PRAGMA foreign_key_check"), []);
  assert.equal(pinned(), saved);
  console.log(
    "Scripted tunnel readiness and pin-change shutdown passed. No bearer or proof in board, WAL or logs.",
  );
} finally {
  if (child && child.exitCode === null && !child.signalCode) {
    child.kill("SIGTERM");
    await exited;
  }
  await Promise.all(clients.map((client) => client.close()));
  for (const { location } of db.all(
    "SELECT location FROM workspaces WHERE retired IS NULL UNION SELECT location FROM integrations WHERE retired IS NULL",
  ))
    if (location) rmSync(location, { recursive: true, force: true });
  db.db.close();
  rmSync(project, { recursive: true, force: true });
}
