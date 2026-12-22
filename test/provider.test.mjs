import { spawn } from "node:child_process";
import { once } from "node:events";
import assert from "node:assert/strict";
import { test } from "node:test";
import { randomUUID } from "node:crypto";
import { dirname } from "node:path";
import { rmSync } from "node:fs";
import { AcpRuns, initAcp, models } from "../dist/acp-runs.js";
import { Store } from "../dist/store.js";
import { sendRequest } from "../dist/opencode.js";
import { relay, streamObserver } from "../dist/minimax-relay.js";
import { z } from "zod";

function setup(t) {
  const file = initAcp();
  let now = Date.now();
  t.after(() => rmSync(dirname(file), { recursive: true, force: true }));
  function connect() {
    const db = new Store(file, () => now);
    t.after(() => db.db.close());
    return new AcpRuns(db);
  }
  const runs = connect(),
    owner = randomUUID();
  runs.db.register(owner, undefined, "Test");
  runs.setEnabled(owner, true);
  const { taskId } = runs.db.create(owner, "Synthetic", "Report answer");
  const launch = {
    taskId,
    requestId: randomUUID(),
    model: models[1],
    effort: "medium",
  };
  const policy = {
    provider: "minimax",
    model: models[1],
    efforts: ["medium"],
    taskIds: [taskId],
    data: "text",
    followUps: true,
    expiresAt: now + 10000,
    requests: 2,
    inputBytes: 50000,
    outputTokens: 8192,
  };
  const calls = [];
  function start(input = launch) {
    runs.launch(owner, input);
    const job = runs.take(owner);
    runs.db.claim(runs.identity(job, true), job.attemptId);
    runs.ready(job, randomUUID(), job.model, "medium");
    const turn = runs.next(job);
    return { job, turn };
  }
  const send = async (
    { job, turn },
    overrides = {},
    transport = async (url, options) => {
      calls.push({ url, options });
      return new Response("ok");
    },
  ) =>
    sendRequest(
      job,
      {
        key: "synthetic-provider-key",
        transport,
        canSend: () => runs.canSend(job) && turn.request,
        reserve: (...args) => runs.reserve(job, ...args),
      },
      "private-local-token",
      turn.request,
      JSON.stringify({
        model: models[1].split("/")[1],
        stream: true,
        max_tokens: 8192,
        output_config: { effort: "medium" },
        tools: [{ name: "coordinator_complete_task" }],
        ...overrides,
      }),
    );
  return {
    file,
    connect,
    runs,
    owner,
    policy,
    launch,
    start,
    calls,
    send,
    expire: () => {
      now += 10000;
    },
  };
}

test("missing, expired and revoked approvals allow zero sends and leave existing receipts readable", async (t) => {
  const { connect, runs, owner, launch, start, policy, calls, send, expire } =
    setup(t);
  assert.throws(() => runs.launch(owner, launch), /approval/i);
  assert.equal(runs.db.board(owner).attempts.length, 0);
  const operator = connect();
  const grant = operator.approve(owner, policy);
  const first = start();
  const receipt = runs.db.finish(
    runs.identity(first.job),
    first.job.attemptId,
    "completed",
    "result",
    "proof",
  );
  operator.revoke(owner, grant.id);
  await assert.rejects(send(first));
  const status = runs.status(owner, first.job.runId);
  assert.equal(status.receipt.messageId, receipt.messageId);
  assert.equal(status.provider.state, "revoked");
  const { taskId } = runs.db.create(owner, "New", "Check");
  operator.approve(owner, { ...policy, taskIds: [taskId] });
  const second = start({ ...launch, requestId: randomUUID(), taskId });
  expire();
  await assert.rejects(send(second));
  assert.equal(runs.status(owner, second.job.runId).provider.state, "expired");
  assert.equal(calls.length, 0);
});

test("two runner processes race for one reservation, then the winner dies during delivery", async (t) => {
  const { file, runs, owner, launch, start, policy, connect } = setup(t);
  const { taskId } = runs.db.create(owner, "Two", "Second attempt");
  runs.approve(owner, {
    ...policy,
    requests: 1,
    taskIds: [launch.taskId, taskId],
  });
  const jobs = [start(), start({ ...launch, requestId: randomUUID(), taskId })];
  const contenders = jobs.map(({ job, turn }) => {
    const child = spawn(
      process.execPath,
      [
        "--input-type=module",
        "-e",
        `
      import {openAcp} from "./dist/acp-worker.js";
      import {sendRequest} from "./dist/opencode.js";
      import {writeSync} from "node:fs";
      import {once} from "node:events";
      const runs=openAcp();
      const {job,turn}=JSON.parse(process.env.SYNTHETIC);
      writeSync(1,"ready");
      await once(process.stdin,"data");
      try {
        await sendRequest(job,{
          key:"fixture",canSend:()=>runs.canSend(job)&&turn,
          reserve:(...args)=>runs.reserve(job,...args),
          transport:async()=>process.exit(23)
        },"local-token",turn,JSON.stringify({
          model:"MiniMax-M3.1-Flash",stream:true,max_tokens:10,
          output_config:{effort:"medium"},tools:[{name:"coordinator_complete_task"}]
        }));
      } catch(err) {
        if(!/request denied/.test(err.message)) throw err;
        process.exit(24);
      }
    `,
      ],
      {
        env: {
          COORDINATOR_DB: file,
          SYNTHETIC: JSON.stringify({ job, turn: turn.request }),
        },
        stdio: ["pipe", "pipe", "inherit"],
        timeout: 10000,
      },
    );
    const exit = once(child, "exit").then(([code]) => code);
    const ready = Promise.race([
      once(child.stdout, "data"),
      exit.then((code) => {
        throw Error(`early exit ${code}`);
      }),
    ]);
    return { child, exit, ready };
  });
  await Promise.all(contenders.map((c) => c.ready));
  for (const { child } of contenders) child.stdin.end("go");
  const codes = await Promise.all(contenders.map((c) => c.exit));
  assert.deepEqual([...codes].sort(), [23, 24]);
  const restarted = connect();
  const { job, turn } = jobs[codes.indexOf(23)];
  const budget = restarted.providerStatus(owner);
  assert.equal(budget.remaining.requests, 0);
  assert.equal(budget.unconfirmed, 1);
  assert.equal(restarted.take(owner), undefined);
  assert.throws(
    () =>
      restarted.reserve(job, turn.request, {
        effort: "medium",
        inputBytes: 100,
        outputTokens: 10,
      }),
    /denied/,
  );
  assert.equal(
    restarted.status(owner, job.runId).providerDenial,
    "requests_exhausted",
  );
  assert.equal(restarted.db.all("SELECT * FROM acp_sends").length, 1);
  assert.throws(
    () =>
      restarted.db.run(
        "INSERT INTO acp_sends(approval,turn,reserved,input_bytes,output_tokens) VALUES(?,?,?,1,1)",
        budget.id,
        turn.request,
        Date.now(),
      ),
    /Unauthorized/,
  );
});

test("one reservation per validated call covers follow-ups, trailing exchanges and unknown usage", async (t) => {
  const { runs, owner, policy, start, calls, send } = setup(t);
  runs.approve(owner, { ...policy, requests: 5 });
  const first = start();
  const { job, turn } = first;
  await assert.rejects(send(first, { model: "another/provider" }));
  await assert.rejects(send(first, { tools: [{ name: "shell" }] }));
  await assert.rejects(send(first, { messages: ["private-local-token"] }));
  await assert.rejects(send(first, { messages: [job.lease] }));
  await assert.rejects(send(first, { messages: ["synthetic-provider-key"] }));
  assert.equal(calls.length, 0);
  const { complete } = await send(first, { messages: ["ø"] });
  complete();
  complete();
  const { url, options } = calls[0];
  assert.equal(url, "https://api.minimax.io/anthropic/v1/messages");
  assert.equal(options.redirect, "error");
  assert.equal(options.headers.Authorization, "Bearer synthetic-provider-key");
  assert(!options.body.includes("synthetic-provider-key"));
  z.object({ max_tokens: z.literal(4096) }).parse(JSON.parse(options.body));
  const remaining = runs.providerStatus(owner).remaining;
  assert.deepEqual(remaining, {
    requests: 4,
    inputBytes: policy.inputBytes - Buffer.byteLength(options.body),
    outputTokens: 4096,
  });
  assert(runs.end(job, turn.request, "end_turn", null));
  const id = randomUUID();
  runs.message(owner, job.runId, id, "follow-up");
  const next = { job, turn: runs.next(job) };
  await assert.rejects(send(first));
  await assert.rejects(
    send(next, {}, async () => {
      throw Error("connection lost");
    }),
    /connection lost/,
  );
  const { messageId } = runs.db.finish(
    runs.identity(job),
    job.attemptId,
    "completed",
    "Done",
    "Checked",
  );
  await assert.rejects(send(next), /denied/);
  const status = runs.status(owner, job.runId);
  assert.equal(status.providerDenial, "output_tokens_exhausted");
  assert.equal(status.provider.unconfirmed, 1);
  assert.equal(status.receipt.messageId, messageId);
  assert.equal(status.turns[0].tokens, null);
  assert.equal(status.provider.remaining.requests, 3);
  assert.equal(calls.length, 1);
  for (const table of [
    "acp_approvals",
    "acp_runs",
    "acp_sends",
    "acp_turns",
    "events",
  ])
    assert(
      !JSON.stringify(runs.db.all(`SELECT * FROM ${table}`)).includes(
        "synthetic-provider-key",
      ),
    );
});

for (const [options, body, reason] of [
  [{ inputBytes: 1 }, {}, "input_bytes_insufficient"],
  [{ outputTokens: 100 }, {}, "output_tokens_insufficient"],
  [{}, { output_config: { effort: "high" } }, "outside_approval"],
  [{}, { output_config: undefined }, "outside_approval"],
]) {
  test(`deny before transport for ${reason} ${JSON.stringify(body)}`, async (t) => {
    const { runs, owner, policy, start, calls, send } = setup(t);
    runs.approve(owner, { ...policy, ...options });
    const active = start();
    await assert.rejects(send(active, body), /denied/);
    assert.equal(calls.length, 0);
    assert.equal(runs.status(owner, active.job.runId).providerDenial, reason);
    assert.equal(runs.providerStatus(owner).remaining.requests, 2);
  });
}

test("approval scope cannot widen on launch, follow-up, replacement or disable", (t) => {
  const { runs, owner, policy, launch, start } = setup(t);
  const { taskId } = runs.db.create(owner, "Other", "Unapproved");
  for (const changes of [
    { provider: "other" },
    { efforts: ["none"] },
    { taskIds: [999] },
    { requests: -1 },
    { key: "not allowed" },
  ])
    assert.throws(() => runs.approve(owner, { ...policy, ...changes }));
  const grant = runs.approve(owner, { ...policy, followUps: false });
  assert.throws(() => runs.approve(owner, policy), /Revoke/);
  for (const changes of [
    { taskId },
    { model: models[0], effort: undefined },
    { effort: "high" },
    { effort: undefined },
  ])
    assert.throws(
      () => runs.launch(owner, { ...launch, ...changes }),
      /outside MiniMax/,
    );
  assert.equal(runs.db.board(owner).attempts.length, 0);
  const { job, turn } = start();
  assert(runs.end(job, turn.request, "end_turn", 7));
  assert.throws(
    () => runs.message(owner, job.runId, randomUUID(), "new"),
    /denied/,
  );
  runs.revoke(owner, grant.id);
  const replacement = runs.approve(owner, policy);
  assert.notEqual(replacement.id, grant.id);
  assert.equal(runs.launch(owner, launch).provider.state, "revoked");
  assert.equal(runs.canSend(job), false);
  runs.setEnabled(owner, false);
  runs.setEnabled(owner, true);
  assert.equal(runs.providerStatus(owner), null);
});

test("subscription approval and saved key mode must match before pickup and reservation", (t) => {
  const { runs, owner, policy, launch } = setup(t);
  for (const subscription of [
    {},
    { automaticCredits: true },
    { automaticCredits: "unknown" },
  ]) {
    assert.throws(
      () => runs.approve(owner, { ...policy, subscription }),
      /Invalid MiniMax/,
    );
  }
  runs.approve(owner, {
    ...policy,
    subscription: { automaticCredits: "verified-off" },
  });
  runs.launch(owner, launch);
  assert.throws(() => runs.take(owner), /credential mode/);
  assert.equal(runs.launch(owner, launch).state, "queued");
  const job = runs.take(owner, true);
  runs.db.claim(runs.identity(job, true), job.attemptId);
  runs.ready(job, randomUUID(), job.model, "medium");
  const turn = runs.next(job);
  assert.throws(
    () =>
      runs.reserve(job, turn.request, {
        effort: "medium",
        inputBytes: 40,
        outputTokens: 100,
      }),
    /denied/,
  );
  assert.equal(
    runs.launch(owner, launch).providerDenial,
    "credential_mismatch",
  );
  assert.equal(runs.providerStatus(owner).remaining.requests, 2);
});

test("MiniMax subscription quota precedes each reservation, delivery is rechecked after lookup", async (t) => {
  const { runs, owner, policy, launch } = setup(t);
  runs.approve(owner, {
    ...policy,
    subscription: { automaticCredits: "verified-off" },
  });
  runs.launch(owner, launch);
  const job = runs.take(owner, true);
  runs.db.claim(runs.identity(job, true), job.attemptId);
  runs.ready(job, randomUUID(), job.model, "medium");
  const turn = runs.next(job);
  let quota = 1,
    checks = 0,
    sent = 0,
    active = true;
  const key = "sk-cp-synthetic";
  const send = () =>
    sendRequest(
      job,
      {
        key,
        subscription: true,
        canSend: () => active && turn.request,
        reserve: (...args) => runs.reserve(job, ...args),
        transport: async (url, opts) => {
          assert.equal(opts.headers.Authorization, `Bearer ${key}`);
          assert.equal(opts.redirect, "error");
          if (
            url ===
            "https://api.minimax.io/backend/account/token_plan/remains_percent"
          ) {
            checks++;
            assert.equal(opts.body, undefined);
            if (checks === 3) active = false;
            return Response.json({
              base_resp: { status_code: 0 },
              model_remains: [
                {
                  model_name: "general",
                  current_interval_status: quota,
                  current_weekly_status: 1,
                },
              ],
            });
          }
          assert.equal(url, "https://api.minimax.io/anthropic/v1/messages");
          sent++;
          return new Response("ok");
        },
      },
      "relay-token",
      turn.request,
      JSON.stringify({
        model: models[1].split("/")[1],
        stream: true,
        max_tokens: 100,
        output_config: { effort: "medium" },
        tools: [{ name: "coordinator_complete_task" }],
      }),
    );
  (await send()).complete();
  quota = 2;
  await assert.rejects(send(), /quota/);
  quota = 1;
  await assert.rejects(send(), /Inactive/);
  assert.equal(checks, 3);
  assert.equal(sent, 1);
  assert.equal(runs.providerStatus(owner).remaining.requests, 1);
});

test("a truncated or failed MiniMax exchange blocks OpenCode retries without losing the reservation", async (t) => {
  for (const truncated of [true, false]) {
    const { runs, owner, policy, start } = setup(t);
    runs.approve(owner, policy);
    const { job, turn } = start();
    let sends = 0;
    const link = await relay(job, {
      key: "synthetic-provider-key",
      canSend: () => turn.request,
      reserve: (...args) => runs.reserve(job, ...args),
      transport: async () => {
        sends++;
        if (!truncated) throw Error("Disconnected");
        return new Response("event: message_start\n\ndata: partial\n\n");
      },
    });
    t.after(link.close);
    async function request(token) {
      const res = await fetch(`${link.url}/messages`, {
        method: "POST",
        headers: { "x-api-key": token },
        body: JSON.stringify({
          model: "MiniMax-M3.1-Flash",
          stream: true,
          max_tokens: 100,
          output_config: { effort: "medium" },
          tools: [{ name: "coordinator_complete_task" }],
        }),
      });
      await res.text();
      return res.status;
    }
    assert.equal(await request("invalid"), 400);
    assert.equal(sends, 0);
    assert.equal(await request(link.token), truncated ? 200 : 400);
    assert.equal(await request(link.token), 400);
    assert.equal(sends, 1);
    const s = runs.status(owner, job.runId);
    assert.equal(s.lastExchange.streamStop, truncated ? 0 : null);
    assert.equal(s.provider.unconfirmed, truncated ? 0 : 1);
    assert.equal(s.provider.remaining.requests, 1);
    assert.equal(s.receipt, null);
  }
});

test("provider diagnostics store only the SSE marker, never payload or unrecognized activity", async (t) => {
  const stream = streamObserver();
  stream.feed(
    Buffer.from(
      "data: event: message_stop\n" +
        "X".repeat(5000) +
        "event: message_stop\n",
    ),
  );
  assert.equal(stream.seen(), false);
  for (const byte of Buffer.from("event: message_stop\r\n"))
    stream.feed(Uint8Array.of(byte));
  assert.equal(stream.seen(), false);
  for (const byte of Buffer.from('data: {"type":"message_stop"}\r\n'))
    stream.feed(Uint8Array.of(byte));
  assert.equal(stream.seen(), false);
  stream.feed(Buffer.from("\r\n"));
  assert(stream.seen());
  for (const line of [
    "",
    "{",
    '{"type":"error"}',
    `${" ".repeat(1200)}{"type":"message_stop"}`,
  ]) {
    const partial = streamObserver();
    partial.feed(Buffer.from(`event: message_stop\ndata: ${line}\n\n`));
    assert.equal(partial.seen(), false);
  }
  const { runs, owner, policy, start, send } = setup(t);
  runs.approve(owner, policy);
  const run = start();
  const { complete } = await send(run);
  runs.activity(run.job, "secret");
  complete(false);
  complete(true);
  const s = runs.status(owner, run.job.runId);
  assert.equal(s.lastActivity, "prompt");
  assert.equal(s.lastExchange.streamStop, 0);
  assert.equal(s.provider.unconfirmed, 0);
  assert.equal(s.provider.remaining.requests, 1);
  assert.equal(s.lastToolAt, null);
});
