import assert from "node:assert/strict";
import { test } from "node:test";
import { randomUUID } from "node:crypto";
import { registry } from "../dist/acp-adapter.js";
import { adapter, harnesses, modelChoices } from "../dist/acp-registry.js";
import { AcpRuns, models } from "../dist/acp-runs.js";
import { Store } from "../dist/store.js";
import { verifySettings } from "../dist/acp-stdio.js";
import { fixtureApproval } from "../scripts/acp-fixture.mjs";

test("only reviewed adapters and distinct options are selectable", () => {
  assert.deepEqual(harnesses, ["opencode", "antigravity"]);
  assert.equal(modelChoices.includes("fixture-only"), false);
  const builtin = adapter("opencode");
  for (const id of ["__proto__", "constructor", "missing", "/bin/sh"])
    assert.throws(() => adapter(id));
  assert.throws(() => registry([builtin, builtin]));
  assert.throws(() => registry([{ ...builtin, id: "file:///command" }]));
  const option = (id, value) => ({
    id,
    type: "select",
    currentValue: value,
    options: [{ group: "one", options: [{ value }] }],
  });
  const m = option("engine", "a"),
    e = option("intensity", "low");
  const job = { model: "a", effort: "low" };
  const check = (...configOptions) =>
    verifySettings({ configOptions }, job, {
      modelKey: "engine",
      effortKey: "intensity",
    });
  assert.deepEqual(check(e, m), job);
  for (const options of [
    [e],
    [m, m, e],
    [m, { ...e, options: [...e.options, ...e.options] }],
    [option("engine", "b"), e],
    [m, { ...e, type: "boolean" }],
  ])
    assert.throws(() => check(...options));
});
test("schema 13 binds request grants, immutable routes and follow-up replay to the caller scope", (t) => {
  const db = new Store(":memory:");
  t.after(() => db.db.close());
  const actor = randomUUID(),
    scope = { project: "/fixture", build: "111111111111" };
  db.register(actor, undefined, "R");
  const runs = new AcpRuns(db, scope),
    other = new AcpRuns(db, scope, "antigravity");
  runs.setEnabled(actor, true);
  const { taskId } = db.create(actor, "Text", "review");
  const request = { taskId, requestId: randomUUID(), model: models[0] };
  const policy = fixtureApproval([taskId], { followUps: true });
  runs.approve(actor, policy);
  assert.equal(other.providerStatus(actor), null);
  assert.throws(() => other.approve(actor, policy));
  assert.throws(() => runs.launch(actor, { ...request, harness: "missing" }));
  assert.throws(() =>
    runs.launch(actor, { ...request, harness: "antigravity" }),
  );
  assert.equal(db.all("SELECT id FROM attempts").length, 0);
  const run = runs.launch(actor, request);
  assert.equal(run.route.billing, "metered");
  assert.throws(
    () => db.run("UPDATE acp_runs SET harness='antigravity'"),
    /Immutable/,
  );
  assert.throws(() => db.run("UPDATE acp_runs SET approval=NULL"), /Immutable/);
  runs.startRunner(actor);
  const job = runs.take(actor);
  db.claim(runs.identity(job, true), job.attemptId);
  runs.ready(job, randomUUID(), job.model, "none");
  const turn = runs.next(job);
  runs.end(job, turn.request, "end_turn", null);
  const args = [actor, job.runId, randomUUID(), "Continue"];
  const wrong = new AcpRuns(db, { ...scope, project: "/wrong" });
  assert.throws(() => wrong.message(...args), /denied/);
  assert.equal(runs.message(...args).turns.length, 2);
  assert.throws(() => wrong.message(...args), /denied/);
  assert.equal(runs.message(...args).turns.length, 2);
});

test("unsupported ACP versions and missing capabilities stop before creating a session", async (t) => {
  const { spawn } = await import("node:child_process");
  const { stdioAgent } = await import("../dist/acp-stdio.js");
  for (const reply of [
    { protocolVersion: 2, agentCapabilities: {} },
    { protocolVersion: 1 },
  ]) {
    const child = spawn(
      process.execPath,
      [
        "-e",
        `
     process.stdin.once("data",()=>console.log(JSON.stringify({jsonrpc:"2.0",id:1,result:${JSON.stringify(reply)}})));
     process.stdin.resume();
   `,
      ],
      { env: {} },
    );
    const agent = stdioAgent(
      {},
      () => assert.fail(),
      child,
      process.cwd(),
      () => {},
      { modelKey: "engine", effortKey: "intensity", canSend: () => false },
    );
    t.after(() => agent.close());
    await assert.rejects(agent.start(), /protocolVersion|agentCapabilities/);
    await agent.close();
  }
});
