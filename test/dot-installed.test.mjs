import assert from "node:assert/strict";
import { fork, spawnSync } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { once } from "node:events";
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  rmdirSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { setTimeout as sleep } from "node:timers/promises";
import { z } from "zod";
import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import { RequestBoard } from "../dist/dot-requests.js";
import { Store } from "../dist/store.js";
import { desktopTrial } from "../dist/desktop-trial.js";
import { dispatch } from "../dist/dispatcher.js";
import { crashWriter } from "../scripts/dot-delivery-probe.mjs";
import { visibleTo } from "../dist/desktop-catalog.js";
import {
  activate,
  checkRelease,
  install,
  pinned,
  releaseDir,
} from "../scripts/installation.mjs";
import { reviewReceiver } from "../scripts/dot-test-host.mjs";
import { verifyCloud } from "../scripts/cloud-catalog.mjs";
import { connect } from "../scripts/acp-fixture.mjs";
import { verifyDesktopWorker } from "../scripts/verify-desktop-worker.mjs";

function fixture(t) {
  const original = pinned();
  const project = realpathSync(mkdtempSync(join(tmpdir(), "coord-review-")));
  const build = install("dist", project);
  const dir = releaseDir(build, project);
  const path = join(project, "board.sqlite");
  const reviewer = randomUUID(),
    worker = randomUUID();
  const children = new Set();
  const boards = [];
  const reviewers = [];
  const env = {
    HOME: project,
    PATH: project,
    NODE_ENV: "production",
    SKYBRIDGE_TELEMETRY_DISABLED: "1",
    COORDINATOR_PROJECT_ROOT: project,
    COORDINATOR_DB: path,
    COORDINATOR_BUILD: build,
  };
  activate(build, process.execPath, project);
  assert.equal(pinned(project), build);
  t.after(async () => {
    for (const client of reviewers) await client.close();
    for (const child of children) {
      const exited = once(child, "exit");
      child.kill("SIGKILL");
      await exited;
    }
    for (const board of boards) if (board.db.isOpen) board.db.close();
    rmSync(project, { recursive: true, force: true });
    assert(!existsSync(project));
    assert.equal(pinned(), original);
  });
  function launch(overrides, recorder = false, privateDesktop = false) {
    const child = fork(
      join(dir, "review.mjs"),
      privateDesktop ? ["--private-desktop"] : [],
      {
        cwd: project,
        env: { ...env, NODE_ENV: "test", ...overrides },
        silent: true,
        execArgv: [
          "--permission",
          ...(recorder ? ["--allow-child-process"] : []),
          `--allow-fs-read=${project}`,
          `--allow-fs-write=${project}`,
          ...(process.allowedNodeEnvironmentFlags.has("--allow-net")
            ? ["--allow-net"]
            : []),
        ],
      },
    );
    children.add(child);
    const closed = once(child, "close");
    child.once("exit", () => children.delete(child));
    let logs = "";
    for (const stream of [child.stdout, child.stderr])
      stream.on("data", (data) => {
        logs += data;
      });
    let seq = 0;
    async function call(request) {
      const response = once(child, "message", {
        signal: AbortSignal.timeout(5000),
      });
      child.send({ seq: ++seq, ...request });
      const [reply] = await response;
      assert.equal(reply.seq, seq);
      if (reply.error) throw Error(reply.error);
      return reply.result;
    }
    return {
      child,
      call,
      async exit(code = 0) {
        assert.deepEqual(await closed, [code, null], logs);
        return logs;
      },
    };
  }
  return {
    project,
    dir,
    build,
    path,
    env,
    reviewer,
    worker,
    launch,
    boards,
    reviewers,
  };
}

function checkBoard(db) {
  assert.equal(db.one("PRAGMA integrity_check").integrity_check, "ok");
  assert.deepEqual(db.all("PRAGMA foreign_key_check"), []);
  assert(!db.one("SELECT 1 FROM cloud_routes WHERE approved=1"));
  assert(!db.one("SELECT 1 FROM deliveries WHERE state='leased'"));
  assert(!db.one("SELECT 1 FROM acp_runs"));
  assert(!db.one("SELECT 1 FROM acp_approvals WHERE revoked IS NULL"));
  assert(!db.one("SELECT 1 FROM acp_turn_grants WHERE revoked IS NULL"));
}

function recordedReviewer(installation, root) {
  const { env, dir, project, reviewer } = installation;
  const settings = {
    ...env,
    CODEX_THREAD_ID: reviewer,
    ...(root && { COORDINATOR_WORKSPACE_ROOT: root }),
  };
  const log = join(project, "queue");
  writeFileSync(log, "");
  writeFileSync(
    join(project, "codex"),
    '#!/bin/sh\nprintf "%s\\n" "$*" >> "$HOME/queue"\n',
    { mode: 0o700 },
  );
  const sends = () =>
    readFileSync(log, "utf8").trim().split("\n").filter(Boolean);
  function cli(command, ...args) {
    const result = spawnSync(
      process.execPath,
      [join(dir, "cli.mjs"), command, ...args],
      {
        cwd: project,
        env: settings,
        encoding: "utf8",
        timeout: 10000,
      },
    );
    if (result.status !== 0) throw Error(result.stderr || "Command refused");
    return JSON.parse(result.stdout);
  }
  async function open() {
    const client = new Client({ name: "packaged-desktop", version: "1" });
    await client.connect(
      new StdioClientTransport({
        command: process.execPath,
        args: [join(dir, "desktop.mjs"), "--stdio"],
        cwd: project,
        env: settings,
      }),
    );
    installation.reviewers.push(client);
    return async (name, args = {}) => {
      const r = await client.callTool({ name, arguments: args });
      assert.ok(!r.isError, JSON.stringify(r.content));
      return r.structuredContent;
    };
  }
  return {
    cli,
    open,
    sends,
    allow: (...args) => cli("delivery", "allow", reviewer, ...args),
    off: () => cli("delivery", "off", reviewer),
  };
}

test("only a scoped installed reviewer can queue research, and revocation covers open connections", async (t) => {
  const setup = fixture(t);
  const { path, reviewer, worker, boards, project, build } = setup;
  const db = new Store(path, Date.now, "");
  boards.push(db);
  const { allow, off, open, sends, cli } = recordedReviewer(setup);
  const lead = await open();
  assert.equal((await lead("register_session")).delivery, undefined);
  assert.throws(() => allow());
  assert.throws(() => allow(worker)); // managed work needs a source root
  assert.throws(() => allow("--research", worker, "--reply-to", worker));
  const b = randomUUID(),
    old = randomUUID();
  const create = () => db.create(reviewer, "Research", "read only").taskId;
  db.assign(reviewer, create(), old, "Earlier", undefined, undefined, true);
  const scope = allow("--research", old, worker, b);
  assert.equal(scope.afterAttempt, 1);
  assert.throws(() => allow("--inbox"));
  assert.equal((await lead("register_session")).delivery.mode, "research");
  const { attemptId } = await lead("assign_task", {
    taskId: create(),
    workerId: worker,
    label: "A",
    readOnlyResearch: true,
  });
  assert.equal(sends().length, 1);
  assert.match(sends()[0], /read-only Coordinator research/);
  db.claim(worker, attemptId);
  const another = await open();
  await another("register_session");
  const { messageId } = db.finish(
    worker,
    attemptId,
    "completed",
    "Read",
    "Evidence",
  );
  const until = performance.now() + 5000;
  while (sends().length < 2 && performance.now() < until) await sleep(10);
  assert.equal(sends().length, 2);
  assert.equal(
    sends()[1],
    `queue --thread ${reviewer} --message Check your Coordinator inbox.`,
  );
  await lead("review_result", { messageId, decision: "accept", note: "ok" });
  assert.equal(
    cli("desktop-receipts", "--research", reviewer)[0].state,
    "received",
  );
  off();
  await lead("assign_task", {
    taskId: create(),
    workerId: b,
    label: "B",
    readOnlyResearch: true,
  });
  await another("get_inbox");
  assert.equal(sends().length, 2);
  assert.equal(db.one("SELECT count(*) n FROM desktop_sends").n, 1);
  allow("--inbox");
  const config = join(project, ".codex", "config.toml");
  const source = readFileSync(config, "utf8");
  writeFileSync(config, source.replaceAll(build, "000000000000"));
  assert.equal(
    (await another("register_session")).delivery.state,
    "unavailable",
  );
  writeFileSync(config, source);
  off();
  assert.equal((await another("register_session")).delivery, undefined);
  checkBoard(db);
});

test("the listener verifies its own bytes, pin and trial board before pairing", {
  timeout: 20000,
}, async (t) => {
  const { dir, path, build, launch, project } = fixture(t);
  const ordinary = new Store(path);
  ordinary.db.close();
  await launch().exit(1);
  assert(!existsSync(`${path}.review`));
  const trial = join(project, "trial.sqlite");
  new RequestBoard(trial, "create").db.close();
  await launch({ COORDINATOR_DB: trial, NODE_ENV: "production" }).exit(1);
  await launch({
    COORDINATOR_DB: trial,
    COORDINATOR_BUILD: "000000000000",
  }).exit(1);
  const file = join(dir, "review.mjs");
  appendFileSync(file, "\n// changed");
  assert.throws(() => checkRelease(dir, build), /contents/);
  await launch({ COORDINATOR_DB: trial }).exit(1);
  rmSync(file);
  assert.throws(() => checkRelease(dir, build), /review.mjs/);
  assert(!existsSync(`${trial}.review`));
});

async function request(t, echo) {
  const installation = fixture(t);
  const { path, reviewer, boards } = installation;
  const db = new RequestBoard(path, "create");
  boards.push(db);
  const owner = randomUUID(),
    operator = randomUUID(),
    requester = randomUUID(),
    id = randomUUID();
  const brief = {
    title: "Review",
    project: "fixture",
    revision: "a".repeat(40),
    inputs: ["a.js"],
    criteria: "Check one result",
    workers: 1,
    corrections: 0,
    expiresAt: Date.now() + 600000,
    stopWhen: "Any missing input",
  };
  db.register(owner, undefined, "Owner");
  db.approveRequest({ owner, operator, requester, reviewer, id, brief });
  db.requester(operator, requester)({ op: "submit", id, brief });
  const key = randomBytes(32);
  const { callback, received } = await reviewReceiver(t, () => key, echo);
  const subject = randomUUID();
  const authInfo = {
    token: randomUUID(),
    clientId: "fixture",
    scopes: [],
    extra: { subject },
  };
  const start = { id, reviewer, subject, callback, mode: "verified-subject" };
  return {
    ...installation,
    db,
    operator,
    id,
    key,
    callback,
    received,
    authInfo,
    start,
  };
}

test("the private Desktop host binds one assignment, session and webhook destination", {
  timeout: 20000,
}, async (t) => {
  const {
    db,
    path,
    project,
    reviewer,
    worker,
    launch,
    id,
    operator,
    start,
    key,
    received,
    authInfo,
    boards,
  } = await request(t);
  const seed = db.pairReviewer(id, reviewer);
  seed.confirm(operator, seed.challenge).revoke();
  const root = join(project, "repo");
  mkdirSync(root);
  const store = new Store(path, Date.now, root, "existing");
  boards.push(store);
  const { taskId } = store.create(reviewer, "Check file", "Ask first");
  const previous = process.env.TMPDIR;
  let attempt;
  try {
    process.env.TMPDIR = project;
    attempt = store.assign(reviewer, taskId, worker, "Desktop", undefined, {
      kind: "isolated_directory",
      paths: ["a.js"],
    }).attemptId;
  } finally {
    if (previous === undefined) delete process.env.TMPDIR;
    else process.env.TMPDIR = previous;
  }
  const env = { COORDINATOR_WORKSPACE_ROOT: root, NODE_ENV: "production" };
  const assignment = { worker, attempt };
  const scope = {
    mode: "private-desktop",
    subject: start.subject,
    id,
    reviewer,
    assignment,
    replyTo: assignment,
  };
  for (const bad of [
    { assignment: { worker: randomUUID(), attempt } },
    { replyTo: { worker, attempt: attempt + 1 } },
    { callback: start.callback },
  ]) {
    const host = launch(env, false, true);
    await assert.rejects(host.call({ ...scope, ...bad }), /Review unavailable/);
    await host.exit();
  }
  const { child, call, exit } = launch(env, false, true);
  const { challenge } = await call(scope);
  const { proof, filter } = await call({ operator, challenge });
  await assert.rejects(call({ op: "assignment" }), /Review unavailable/);
  await assert.rejects(
    call({
      method: "tools/call",
      authInfo,
      params: {
        name: "read_trial_reports",
        arguments: { queue: filter.queue, reference: randomUUID(), proof },
        _meta: { "openai/session": randomUUID() },
      },
    }),
    /Review unavailable/,
  );
  for (const url of [
    start.callback,
    "https://chatgpt.com.invalid/hook",
    "https://someone@chatgpt.com/hook",
  ]) {
    await assert.rejects(
      call({
        method: "events/subscribe",
        authInfo,
        params: {
          name: "coordinator.attention_required",
          arguments: filter,
          delivery: {
            mode: "webhook",
            url,
            secret: `whsec_${key.toString("base64")}`,
          },
        },
      }),
      /Review unavailable/,
    );
  }
  assert.equal(received.length, 0);
  assert.equal(store.one("SELECT count(*) n FROM desktop_sends").n, 0);
  child.kill("SIGTERM");
  const logs = await exit();
  assert(!logs.includes(proof));
  checkBoard(store);
});

test("packaged Desktop Worker gets one reply and only the hosted reviewer receives events", async (t) => {
  const {
    db,
    path,
    project,
    dir,
    build,
    reviewer,
    worker,
    launch,
    id,
    operator,
    start,
    callback,
    key,
    received,
    authInfo,
    boards,
  } = await request(t);
  const seed = db.pairReviewer(id, reviewer);
  seed.confirm(operator, seed.challenge).revoke();
  const root = join(project, "repo");
  mkdirSync(root);
  const store = new Store(path, Date.now, root, "existing");
  boards.push(store);
  const authority = {
    board: path,
    reviewer,
    workers: [worker],
    mode: "managed",
    afterAttempt: 0,
    expiresAt: Date.now() + 600000,
  };
  assert.throws(
    () => desktopTrial(store, authority, async () => assert.fail()),
    /Reserved/,
  );
  const { taskId } = store.create(reviewer, "Check file", "Ask first");
  const previous = process.env.TMPDIR;
  let attempt;
  try {
    process.env.TMPDIR = project;
    attempt = store.assign(reviewer, taskId, worker, "Scripted", undefined, {
      kind: "isolated_directory",
      paths: ["a.js"],
    }).attemptId;
  } finally {
    if (previous === undefined) delete process.env.TMPDIR;
    else process.env.TMPDIR = previous;
  }
  const replyTo = { worker, attempt };
  const clients = [];
  t.after(async () => {
    for (const client of clients) await client.close();
  });
  const run = await connect(clients, path, worker, root, {
    project,
    build,
    server: join(dir, "desktop.mjs"),
  });
  // Only this recorder is on the child process PATH.
  writeFileSync(
    join(project, "codex"),
    '#!/bin/sh\nprintf "%s\\n" "$*" >> "$HOME/queue"\n',
    { mode: 0o700 },
  );
  const { child, call, exit } = launch(
    { COORDINATOR_WORKSPACE_ROOT: root },
    true,
  );
  const { challenge } = await call({ ...start, replyTo, assignment: replyTo });
  const { proof, filter } = await call({ operator, challenge });
  await assert.rejects(call({ op: "assignment" }), /Review unavailable/);
  assert.ok(!existsSync(join(project, "queue")));
  await call({
    method: "events/subscribe",
    authInfo,
    params: {
      name: "coordinator.attention_required",
      arguments: filter,
      delivery: {
        mode: "webhook",
        url: callback,
        secret: `whsec_${key.toString("base64")}`,
      },
    },
  });
  assert.equal((await call({ op: "assignment" })).state, "queued");
  assert.equal(await call({ op: "assignment" }), undefined);
  await run("register_session");
  const claim = await run("claim_task", { attemptId: attempt });
  const { messageId } = await run("report_blocker", {
    attemptId: attempt,
    detail: "What next?",
  });
  const blockerDeadline = performance.now() + 5000;
  while (received.length < 2 && performance.now() < blockerDeadline)
    await sleep(10);
  assert.equal(received.length, 2);
  assert.equal(received[0].event.type, "verification");
  const reference = received.at(-1).event.data.reference;
  const requestAnswer = {
    method: "tools/call",
    authInfo,
    params: {
      name: "answer_trial_blocker",
      arguments: {
        queue: filter.queue,
        proof,
        reference,
        messageId,
        answer: "Continue.",
      },
      _meta: { "openai/session": reviewer },
    },
  };
  const reply = await call(requestAnswer);
  assert.deepEqual(await call(requestAnswer), reply);
  const answer = reply.structuredContent.messageId;
  assert.deepEqual(
    (await run("get_inbox")).messages.map((m) => m.id),
    [answer],
  );
  await run("ack_message", { messageId: answer });
  await run("update_progress", { attemptId: attempt, detail: "Resumed" });
  writeFileSync(join(claim.workspace.directory, "a.js"), "export default 1;\n");
  await run("collect_changes", { attemptId: attempt, final: true });
  const report = await run("complete_task", {
    attemptId: attempt,
    summary: "Checked",
    evidence: "Sealed a.js",
  });
  await assert.rejects(
    dispatch(store, reviewer, async () => assert.fail()),
    /Reserved/,
  );
  // The independent stdio writer has no application signal to this listener.
  // Observe only the loopback receiver until the five-second deadline.
  const until = performance.now() + 5000;
  while (received.length < 3 && performance.now() < until) await sleep(10);
  assert.equal(
    received.length,
    3,
    "Missing hosted report while the Desktop writer stays open",
  );
  // Explicit signals after discovery cannot spend a second try.
  await call({ op: "signal" });
  await call({ op: "signal" });
  assert.equal(received.length, 3);
  assert.equal(received[1].sub, received[2].sub);
  assert.notEqual(received[1].id, received[2].id);
  await call({
    method: "tools/call",
    authInfo,
    params: {
      ...requestAnswer.params,
      name: "review_trial_report",
      arguments: {
        queue: filter.queue,
        proof,
        reference: received[2].event.data.reference,
        ...report,
        decision: "accept",
      },
    },
  });
  assert.equal(
    store.one("SELECT decision FROM messages WHERE id=?", report.messageId)
      .decision,
    "accept",
  );
  assert.equal(
    store.one(
      "SELECT count(*) n FROM messages WHERE recipient=? AND kind='message'",
      worker,
    ).n,
    1,
  );
  assert.equal(
    store.one(
      "SELECT count(*) n FROM desktop_sends WHERE state='received' AND generation=1",
    ).n,
    2,
  );
  assert.equal(
    readFileSync(join(project, "queue"), "utf8"),
    `queue --thread ${worker} --message Check your Coordinator assignment. Attempt ${attempt}.\nqueue --thread ${worker} --message Check your Coordinator inbox for the reply on attempt ${attempt}.\n`,
  );
  child.kill("SIGTERM");
  await exit();
  checkBoard(store);
});

test("a crash holds the reservation and a disconnect drains callback verification", {
  timeout: 15000,
}, async (t) => {
  const stalled = Promise.withResolvers(),
    resume = Promise.withResolvers();
  const {
    db,
    operator,
    id,
    start,
    launch,
    path,
    authInfo,
    callback,
    key,
    received,
  } = await request(t, async (value) => {
    stalled.resolve();
    await resume.promise;
    return value;
  });
  const lock = `${path}.review`;
  async function pair() {
    const host = launch();
    const { challenge } = await host.call(start);
    return { ...host, ...(await host.call({ operator, challenge })) };
  }
  const first = await pair();
  const killed = once(first.child, "exit");
  first.child.kill("SIGKILL");
  assert.deepEqual(await killed, [null, "SIGKILL"]);
  assert(existsSync(lock));
  await launch().exit(1);
  assert.equal(db.one("SELECT generation FROM dot_requests").generation, 1);
  rmdirSync(lock);
  const next = await pair();
  assert(first.proof !== next.proof);
  const stopped = once(next.child, "exit", {
    signal: AbortSignal.timeout(6000),
  });
  next.child.send({
    authInfo,
    method: "events/subscribe",
    params: {
      name: "coordinator.attention_required",
      arguments: next.filter,
      delivery: {
        mode: "webhook",
        url: callback,
        secret: `whsec_${key.toString("base64")}`,
      },
    },
  });
  try {
    await Promise.race([
      stalled.promise,
      stopped.then(() => assert.fail("Exited before verification")),
    ]);
    next.child.disconnect();
    await launch().exit(1);
    assert(existsSync(lock));
  } finally {
    resume.resolve();
  }
  assert.deepEqual(await stopped, [0, null]);
  assert(!existsSync(lock));
  assert.equal(received.length, 1);
  db.revokeRequest(operator, id);
  checkBoard(db);
});

test("installed foreground review uses one verified host and one sender", {
  timeout: 25000,
}, async (t) => {
  const {
    dir,
    path,
    project,
    build,
    env,
    reviewer,
    worker,
    launch,
    db,
    operator,
    id,
    key,
    callback,
    received,
    authInfo,
    start,
  } = await request(t);
  const denied = /Review unavailable/;
  const unsupported = launch();
  await assert.rejects(unsupported.call({ ...start, mode: "private" }), denied);
  await unsupported.exit();
  const { child, call, exit } = launch();
  const ready = await call(start);
  assert.equal(ready.build, build);
  const alias = join(project, "alias");
  symlinkSync(path, alias);
  await launch({ COORDINATOR_DB: alias }).exit(1);
  const { proof, filter } = await call({
    operator,
    challenge: ready.challenge,
  });
  assert.deepEqual(await call({ op: "health" }), { build, step: "subscribe" });
  const rpc = (method, params = {}, identity = authInfo) =>
    call({ method, params, authInfo: identity });
  const name = "coordinator.attention_required";
  assert.deepEqual(
    (await rpc("events/list")).events.map((e) => e.name),
    [name],
  );
  assert.deepEqual((await rpc("tools/list")).tools.map((t) => t.name).sort(), [
    "answer_trial_blocker",
    "read_trial_reports",
    "review_trial_report",
  ]);
  const delivery = {
    mode: "webhook",
    url: callback,
    secret: `whsec_${key.toString("base64")}`,
  };
  const sub = { name, arguments: filter, delivery };
  for (const identity of [
    null,
    { clientId: "private" },
    { ...authInfo, extra: { subject: worker } },
  ])
    await assert.rejects(rpc("events/subscribe", sub, identity), denied);
  assert.equal(received.length, 0);
  const subscription = await rpc("events/subscribe", sub);
  assert.equal(received[0].event.type, "verification");
  const { taskId } = db.create(reviewer, "Read", "Check");
  const { attemptId } = db.assign(reviewer, taskId, worker, "Scripted");
  db.claim(worker, attemptId);
  const exited = await crashWriter(path, { worker, attemptId }, Date.now());
  while (received.length < 2 && performance.now() < exited + 5000)
    await sleep(10);
  assert.equal(received.length, 2);
  const [{ id: messageId }] = db.inbox(reviewer);
  for (const args of [
    ["delivery", "allow", reviewer, "--inbox"],
    ["delivery", "allow", reviewer, worker],
  ]) {
    const result = spawnSync(
      process.execPath,
      [join(dir, "cli.mjs"), ...args],
      {
        env: { ...env, COORDINATOR_WORKSPACE_ROOT: project },
        cwd: project,
        encoding: "utf8",
        timeout: 5000,
      },
    );
    assert.equal(result.status, 1);
    assert.match(result.stderr, /PERMISSION_REQUIRED/);
  }
  await assert.rejects(
    dispatch(db, reviewer, async () => assert.fail()),
    /Reserved/,
  );
  assert.equal(
    db.one("SELECT tries FROM deliveries WHERE message_id=?", messageId).tries,
    1,
  );
  for (let i = 0; i < 2; i++)
    assert.equal((await call({ op: "signal" })).step, "review");
  assert.equal(received.length, 2);
  const wake = received[1];
  assert.equal(wake.sub, subscription.id);
  assert.equal(wake.event.eventId, wake.id);
  const access = {
    queue: filter.queue,
    proof,
    reference: wake.event.data.reference,
  };
  const tool = (name, args, session = reviewer) =>
    rpc("tools/call", {
      name,
      arguments: args,
      _meta: { "openai/session": session },
    });
  await assert.rejects(tool("read_trial_reports", access, worker), denied);
  await assert.rejects(tool("claim_task", {}), denied);
  const read = await tool("read_trial_reports", access);
  assert.equal(read.structuredContent.reports[0].id, messageId);
  const decision = { ...access, messageId, decision: "accept" };
  await tool("review_trial_report", decision);
  await assert.rejects(tool("review_trial_report", decision), denied);
  assert.equal(
    db.one("SELECT decision FROM messages WHERE id=?", messageId).decision,
    "accept",
  );
  assert.equal((await call({ op: "health" })).step, "submit");
  await rpc("events/unsubscribe", { ...sub, delivery: { url: callback } });
  assert.equal((await call({ op: "health" })).step, "subscribe");
  child.kill("SIGTERM");
  const logs = await exit();
  for (const secret of [proof, callback, authInfo.token, delivery.secret])
    assert(!logs.includes(secret));
  assert(!existsSync(`${path}.review`));
  // Restart needs fresh pairing. A lost project pin ends even that connection.
  const replacement = launch();
  const { challenge } = await replacement.call(start);
  const next = await replacement.call({ operator, challenge });
  assert(next.proof !== proof);
  assert.equal((await replacement.call({ op: "signal" })).step, "subscribe");
  const config = join(project, ".codex", "config.toml");
  const saved = readFileSync(config, "utf8");
  try {
    writeFileSync(config, saved.replaceAll(build, "000000000000"));
    await assert.rejects(replacement.call({ op: "health" }), denied);
    await replacement.exit();
  } finally {
    writeFileSync(config, saved);
  }
  assert(!existsSync(`${path}.review`));
  assert.equal(pinned(project), build);
  db.revokeRequest(operator, id);
  assert(!db.one("SELECT 1 FROM dot_requests WHERE revoked IS NULL"));
  checkBoard(db);
  checkRelease(dir, build);
});

test("installed catalogs and cloud-off Desktop team delivery", {
  timeout: 30000,
}, async (t) => {
  const installation = fixture(t);
  const { project, dir, path, reviewer, worker, build } = installation;
  for (const mode of ["oauth", "private"])
    assert.equal(verifyCloud(build, null, project, mode).count, 7);
  const server = join(dir, "desktop.mjs");
  const allowed = z
    .array(z.string())
    .parse(JSON.parse(readFileSync("scripts/tools.json", "utf8")));
  assert.deepEqual(
    JSON.parse(readFileSync(join(dir, "tools.json"), "utf8")),
    allowed,
  );
  assert.equal(
    await verifyDesktopWorker(process.execPath, server, allowed),
    12,
  );
  const clients = [];
  const root = join(project, "repo");
  mkdirSync(root);
  try {
    const call = await connect(clients, path, reviewer, root, {
      project,
      build,
      server,
    });
    await call("register_session");
    const info = await call("get_server_info");
    assert(!info.reloadRequired);
    assert.deepEqual(
      [info.loadedBuild, info.configuredBuild, info.diskBuild],
      [build, build, build],
    );
    const { tools } = await clients[0].listTools();
    assert.deepEqual(
      tools.map((t) => t.name).sort(),
      allowed.filter((name) => visibleTo("coordinator", name)),
    );
    for (const tool of tools.filter((t) => t.name.startsWith("show_"))) {
      const { contents } = await clients[0].readResource({
        uri: tool._meta.ui.resourceUri,
      });
      assert.match(contents[0].text, /<script type="module">/);
      assert.deepEqual(contents[0]._meta.ui.csp, {
        resourceDomains: [],
        connectDomains: [],
      });
    }
  } finally {
    for (const client of clients) await client.close();
  }
  const db = new Store(path, Date.now, root, "existing");
  const { allow, off, open, sends } = recordedReviewer(installation, root);
  const lead = await open();
  allow(worker, "--reply-to", worker);
  assert.equal((await lead("register_session")).delivery.mode, "managed");
  // Assignment and answer come from a separate connection. Only the
  // registered reviewer observes commits and calls the recording queue.
  const { taskId } = db.create(reviewer, "Private task", "Private criteria");
  const { attemptId } = db.assign(
    reviewer,
    taskId,
    worker,
    "Local",
    undefined,
    { kind: "isolated_directory", paths: ["file.js"] },
  );
  const { location } = db.one(
    "SELECT location FROM workspaces WHERE attempt_id=?",
    attemptId,
  );
  const queued = async (sql) => {
    for (let i = 0; i < 300; i++) {
      if (db.one(sql)) return;
      await sleep(25);
    }
    assert.fail("Missing Desktop receipt");
  };
  try {
    await queued(
      "SELECT 1 FROM desktop_sends WHERE purpose='assignment' AND state='queued'",
    );
    db.claim(worker, attemptId);
    const blocker = db.progress(worker, attemptId, "Private question", true);
    await queued("SELECT 1 FROM deliveries WHERE state='awaiting_ack'");
    // Re-registering while a reminder is outstanding must respect its lease.
    assert.equal((await lead("register_session")).delivery.mode, "managed");
    db.acknowledge(reviewer, blocker.messageId, "ack", "");
    const reply = db.send(reviewer, worker, "Private answer");
    await queued(
      "SELECT 1 FROM desktop_sends WHERE purpose='reply' AND state='queued'",
    );
    await lead("register_session");
    db.acknowledge(worker, reply.messageId, "ack", "");
    assert.deepEqual(sends(), [
      `queue --thread ${worker} --message Check your Coordinator assignment. Attempt ${attemptId}.`,
      `queue --thread ${reviewer} --message Check your Coordinator inbox.`,
      `queue --thread ${worker} --message Check your Coordinator inbox for the reply on attempt ${attemptId}.`,
    ]);
    assert.equal(
      db.one(
        "SELECT count(*) n FROM desktop_sends WHERE generation=1 AND state='received'",
      ).n,
      2,
    );
    assert(!db.one("SELECT 1 FROM sqlite_schema WHERE name='dot_requests'"));
  } finally {
    off();
    try {
      db.cancel(reviewer, taskId);
      db.workspaces.cleanup(reviewer, { attemptId }, true);
      assert(!existsSync(location));
      checkBoard(db);
    } finally {
      db.db.close();
    }
  }
});
