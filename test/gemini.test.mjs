import { dropOperational } from "../scripts/upgrade-fixture.mjs";
import assert from "node:assert/strict";
import { test } from "node:test";
import { randomUUID } from "node:crypto";
import { execFileSync, spawnSync } from "node:child_process";
import {
  mkdtempSync,
  rmSync,
  writeFileSync,
  readFileSync,
  mkdirSync,
} from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { DatabaseSync } from "node:sqlite";
import { Store } from "../dist/store.js";
import { AcpRuns, models } from "../dist/acp-runs.js";
import { verifySettings } from "../dist/acp-stdio.js";
import { runOne } from "../dist/acp-driver.js";
import { profile, allowOnce, verifySession } from "../dist/antigravity.js";
import { dropGemini, fixtureApproval } from "../scripts/acp-fixture.mjs";

const harness = "antigravity",
  model = "gemini-4-neon";
function fixture(t, installed = false) {
  const dir = mkdtempSync(join(tmpdir(), "coord-gemini-")),
    path = join(dir, "fixture.sqlite"),
    root = join(dir, "source");
  mkdirSync(root);
  let now = Date.now();
  const owner = randomUUID(),
    other = randomUUID();
  const scope = installed ? { project: dir, build: "0123456789ab" } : undefined;
  const db = new Store(path, () => now, root);
  const runs = new AcpRuns(db, scope, harness);
  t.after(() => {
    for (const w of db.all(
      "SELECT location FROM workspaces WHERE retired IS NULL",
    ))
      if (w.location) rmSync(w.location, { recursive: true, force: true });
    db.db.close();
    rmSync(dir, { recursive: true, force: true });
  });
  db.register(owner, undefined, "A");
  db.register(other, undefined, "B");
  runs.setEnabled(owner, true);
  const request = {
    harness,
    taskId: db.create(owner, "Sum", "Check").taskId,
    requestId: randomUUID(),
    model,
    effort: "medium",
  };
  const grant = ({ harness: _, workspace, ...request }, turns = 1) =>
    runs.grantGemini(owner, {
      ...request,
      data: workspace ?? "text",
      turns,
      expiresAt: now + 12000,
      tier: "g1-pro-tier",
      useG1Credits: false,
    });
  const start = (input = request) => {
    const r = runs.launch(owner, input);
    if (installed) runs.startRunner(owner);
    const job = runs.take(owner);
    runs.prepare(job);
    db.claim(runs.identity(job, true), r.attemptId);
    runs.ready(job, randomUUID(), job.model, job.effort);
    const turn = runs.next(job);
    return { r, job, turn, who: runs.identity(job) };
  };
  return {
    path,
    root,
    dir,
    db,
    owner,
    other,
    runs,
    scope,
    request,
    grant,
    start,
    advance: (delta = 20000) => {
      now += delta;
    },
  };
}

test("Gemini launch grant matches reviewer, release, task, model, effort and data, independently of MiniMax", (t) => {
  const { db, runs, request, owner, other, scope, grant, start } = fixture(
    t,
    true,
  );
  const oc = new AcpRuns(db, scope);
  const before = oc.approve(owner, fixtureApproval([request.taskId]));
  assert.throws(() => runs.launch(owner, request), /grant/);
  assert.throws(() =>
    grant({ ...request, useG1Credits: true, apiKey: "forbidden" }),
  );
  assert.throws(() => grant({ ...request, effort: "max" }));
  grant(request);
  assert.throws(() => runs.launch(other, request));
  for (const mismatch of [
    { effort: "high" },
    { model: models[0] },
    { taskId: db.create(owner, "Other", "Check").taskId },
    { workspace: { base: "1".repeat(40), paths: ["a"] } },
    { harness: "opencode" },
  ])
    assert.throws(() => runs.launch(owner, { ...request, ...mismatch }));
  assert.throws(() =>
    new AcpRuns(db, { ...scope, build: "222222222222" }).launch(owner, request),
  );
  const queued = runs.launch(owner, request);
  assert.equal(queued.observedEffort, null);
  oc.startRunner(owner);
  assert.equal(oc.take(owner), undefined);
  oc.releaseRunner(owner);
  const { job, r, turn } = start();
  assert.equal(r.attemptId, queued.attemptId);
  assert.throws(() => runs.status(owner, r.runId), /harness/);
  assert.throws(() => runs.status(other, r.runId, harness));
  assert.throws(() =>
    runs.reserve(job, turn.request, {
      effort: "medium",
      inputBytes: 1,
      outputTokens: 1,
    }),
  );
  assert.deepEqual(oc.providerStatus(owner), before);
  runs.end(job, turn.request, "end_turn", null);
  assert.throws(
    () => runs.message(owner, r.runId, randomUUID(), "x", harness),
    /denied/,
  );
  assert.throws(
    () => runs.message(owner, r.runId, randomUUID(), "x"),
    /harness/,
  );
});

test("Antigravity requires the Pro session, an intact no-credit profile and a scoped one-time permission", (t) => {
  const { dir, request } = fixture(t);
  const { verify, dir: home } = profile(dir, request);
  verify();
  assert.throws(() => verifySession({}));
  assert.throws(() =>
    verifySession({ _meta: { antigravity: { tier: { id: "other" } } } }),
  );
  const args = {
    ServerName: "coordinator",
    ToolName: "complete_task",
    Arguments: {},
  };
  const p = {
    sessionId: "a",
    options: [{ optionId: "yes", kind: "allow_once" }],
    toolCall: { name: "call_mcp_tool", args, rawInput: args },
  };
  assert.equal(allowOnce(p, "a", request), "yes");
  assert.equal(allowOnce(p, "b", request), undefined);
  for (const change of [
    { ServerName: "other" },
    { ToolName: "read_file" },
    { ToolName: "run_command" },
  ]) {
    const bad = { ...args, ...change };
    assert.equal(
      allowOnce(
        { ...p, toolCall: { ...p.toolCall, args: bad, rawInput: bad } },
        "a",
        request,
      ),
      undefined,
    );
  }
  const hook = join(home, "config/guard.cjs");
  for (const name of [
    "run_command",
    "manage_task",
    "read_resource",
    "list_resources",
    "browser",
    "subagent",
    "call_mcp_tool",
  ]) {
    const out = execFileSync(process.execPath, [hook], {
      encoding: "utf8",
      input: JSON.stringify({
        modelName: "gemini-4-neon-medium",
        toolCall: { name, args },
      }),
    });
    assert.equal(out.includes("deny"), name !== "call_mcp_tool");
  }
  writeFileSync(
    join(home, "antigravity-cli/settings.json"),
    '{"useG1Credits":true}',
  );
  assert.throws(verify, /changed/);
});

for (const reason of ["expiry", "revoke", "stop", "runner lost", "disable"])
  test(`Gemini write fence on ${reason}`, (t) => {
    const { db, runs, owner, request, grant, start, advance } = fixture(
      t,
      true,
    );
    grant(request, 2);
    const { r, job, who } = start();
    if (reason === "expiry") advance(12001);
    if (reason === "revoke") runs.revokeGemini(owner, r.runId);
    if (reason === "stop") runs.stop(owner, r.runId);
    if (reason === "runner lost") runs.releaseRunner(owner);
    if (reason === "disable") runs.setEnabled(owner, false);
    assert.equal(runs.canSend(job), false);
    assert.throws(() => db.finish(who, r.attemptId, "completed", "late", "x"));
    assert.equal(runs.status(owner, r.runId, harness).receipt, null);
  });

for (const report of [true, false])
  test(`Gemini interrupted delivery preserves a single turn, receipt=${report}`, (t) => {
    const { path, owner, request, grant, start, advance, db, scope } = fixture(
      t,
      true,
    );
    grant(request);
    const { r, who } = start();
    if (report) db.finish(who, r.attemptId, "completed", "42", "15 + 27");
    advance();
    const again = new Store(path, db.now);
    t.after(() => again.db.close());
    const restarted = new AcpRuns(again, scope, harness);
    restarted.startRunner(owner);
    assert.equal(restarted.take(owner), undefined);
    const replay = restarted.launch(owner, request);
    assert.equal(replay.state, "interrupted");
    assert.equal(replay.turns.length, 1);
    assert.throws(() => db.progress(who, r.attemptId, "late"));
    if (report) {
      for (let i = 0; i < 2; i++)
        again.acknowledge(owner, replay.receipt.messageId, "accept", "checked");
      assert.equal(restarted.launch(owner, request).taskState, "done");
    } else {
      const observedEventId = again.inspectAttempt(
        owner,
        r.attemptId,
      ).observedEventId;
      again.recoverAttempt(owner, {
        attemptId: r.attemptId,
        observedEventId,
        workerStopped: true,
        inspection: "Exited",
        partialWork: "None",
        sideEffects: "reconciled",
      });
      const replacement = { ...request, requestId: randomUUID() };
      assert.throws(() => restarted.launch(owner, replacement), /grant/);
      grant(replacement);
      assert.notEqual(
        restarted.launch(owner, replacement).workerId,
        r.workerId,
      );
      assert.throws(() =>
        db.finish(who, r.attemptId, "completed", "stale", "x"),
      );
    }
  });

for (const error of ["mismatch", "quota"])
  test(`Gemini ${error} fails without resend or provider fallback`, async (t) => {
    const { runs, owner, grant, request } = fixture(t);
    grant(request);
    runs.launch(owner, request);
    let sent = 0;
    await runOne(
      runs,
      owner,
      async () => ({
        start: async () => ({
          model,
          session: "test",
          effort: error === "mismatch" ? "high" : "medium",
        }),
        alive: () => true,
        cancel() {},
        close: async () => {},
        prompt: async () => {
          sent++;
          throw Error("quota exhausted");
        },
      }),
      new AbortController().signal,
    );
    const result = runs.launch(owner, request);
    assert.equal(result.state, "failed");
    assert.equal(result.observedEffort, error === "mismatch" ? null : "medium");
    assert.equal(sent, error === "mismatch" ? 0 : 1);
    assert.equal(runs.take(owner), undefined);
    assert.equal(runs.providerStatus(owner), null);
  });

test("Two Gemini assignments isolate owned files, cross-attempt access, sealed bytes and stale submissions", (t) => {
  const { db, owner, request, runs, root, grant, start } = fixture(t);
  const git = (...args) =>
    execFileSync(
      "git",
      ["-C", root, "-c", "core.hooksPath=/dev/null", ...args],
      { encoding: "utf8" },
    ).trim();
  git("init", "-q");
  for (const path of ["a", "b"]) writeFileSync(join(root, path), "original");
  git("add", ".");
  git(
    "-c",
    "user.name=Fixture",
    "-c",
    "user.email=fixture@example.invalid",
    "commit",
    "-qm",
    "base",
  );
  const base = git("rev-parse", "HEAD");
  const inputs = ["a", "b"].map((path, i) => ({
    ...request,
    taskId: i ? db.create(owner, "Second", "Check").taskId : request.taskId,
    requestId: randomUUID(),
    workspace: { base, paths: [path] },
  }));
  for (const input of inputs) grant(input);
  const a = start(inputs[0]);
  const id = a.r.attemptId;
  const w = db.workspaces;
  assert.equal(w.readAcp(a.who, id, "a").content, "original");
  assert.throws(() => w.readAcp(a.who, id, "b"));
  assert.throws(() =>
    w.submitAcp(a.who, id, [{ path: "b", content: "wrong" }]),
  );
  const receipt = w.submitAcp(a.who, id, [{ path: "a", content: "new" }], {
    summary: "done",
    evidence: "a",
  });
  assert.equal(
    runs.launch(owner, inputs[0]).receipt.messageId,
    receipt.messageId,
  );
  runs.close(a.job, "interrupted");
  const b = start(inputs[1]);
  assert.throws(() => w.readAcp(b.who, id, "a"));
  assert.throws(() => w.readAcp(b.who, b.r.attemptId, "a"));
  assert.throws(() => w.submitAcp(a.who, id, [{ path: "a", content: "late" }]));
  runs.stop(owner, b.r.runId);
  assert.throws(() =>
    w.submitAcp(b.who, b.r.attemptId, [{ path: "b", content: "late" }]),
  );
  assert.equal(readFileSync(join(root, "a"), "utf8"), "original");
  assert.equal(git("status", "--porcelain"), "");
});

test("interrupted schema 11 migration preserves approved OpenCode delivery and creates no Gemini grants", (t) => {
  const { dir } = fixture(t);
  const path = join(dir, "older.sqlite"),
    owner = randomUUID();
  const old = new Store(path);
  old.register(owner, undefined, "A");
  const oc = new AcpRuns(old);
  oc.setEnabled(owner, true);
  const taskId = old.create(owner, "Old job", "keep").taskId;
  oc.approve(owner, fixtureApproval([taskId]));
  const launch = { taskId, model: models[0], requestId: randomUUID() };
  const before = oc.launch(owner, launch);
  old.db.exec(`${dropOperational}${dropGemini}PRAGMA user_version=11;`);
  old.db.close();
  const crash = spawnSync(process.execPath, [
    "--input-type=module",
    "-e",
    `
 import {DatabaseSync} from "node:sqlite";
 import {Store} from "./dist/store.js";
 const exec=DatabaseSync.prototype.exec;
 DatabaseSync.prototype.exec=function(s){const v=exec.call(this,s);if(s.includes("CREATE TABLE gemini_grants")&&this.isTransaction)process.exit(23);return v};
 new Store(process.argv[1],undefined,undefined,{from:11,check:()=>{}});`,
    path,
  ]);
  assert.equal(crash.status, 23);
  const check = new DatabaseSync(path, { readOnly: true });
  assert.equal(check.prepare("PRAGMA user_version").get().user_version, 11);
  check.close();
  for (let i = 0; i < 2; i++) {
    const upgraded = new Store(
      path,
      undefined,
      undefined,
      i === 0 ? { from: 11, check: () => {} } : "open",
    );
    try {
      assert.deepEqual(new AcpRuns(upgraded).launch(owner, launch), before);
      assert.deepEqual(upgraded.all("SELECT * FROM acp_turn_grants"), []);
      assert.equal(
        upgraded.one("PRAGMA integrity_check").integrity_check,
        "ok",
      );
      assert.deepEqual(upgraded.all("PRAGMA foreign_key_check"), []);
    } finally {
      upgraded.db.close();
    }
  }
});

test("missing, duplicated or changed thought level or model cannot confirm the requested session", () => {
  const option = (id, value) => ({
    id,
    currentValue: value,
    options: [{ value }],
  });
  const m = option("model", model),
    e = option("thought_level", "medium");
  const verify = (...configOptions) =>
    verifySettings(
      { configOptions },
      { model, effort: "medium" },
      { modelKey: "model", effortKey: "thought_level" },
    );
  verify(m, e);
  for (const options of [
    [m],
    [e],
    [m, e, e],
    [m, option("effort", "medium")],
    [m, option("thought_level", "high")],
    [option("model", "other"), e],
    [m, { ...e, options: [] }],
  ])
    assert.throws(() => verify(...options));
});

test("a follow-up requires the original Gemini project and build, including across reconnects", (t) => {
  const { runs, scope, db, owner, request, grant, start } = fixture(t, true);
  grant(request, 2);
  const { job, turn } = start();
  runs.end(job, turn.request, "end_turn", null);
  const args = [owner, request.requestId, randomUUID(), "continue", harness];
  for (const other of [
    undefined,
    { ...scope, build: "222222222222" },
    { ...scope, project: "/different" },
  ]) {
    assert.throws(() => new AcpRuns(db, other).message(...args), /denied/);
  }
  const delivered = new AcpRuns(db, scope).message(...args);
  assert.equal(delivered.turns.length, 2);
  assert.deepEqual(runs.message(...args), delivered);
  assert.throws(() => new AcpRuns(db).message(...args), /denied/);
});
