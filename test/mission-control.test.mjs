import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { readBoard } from "../dist/board-page.js";
import { Store } from "../dist/store.js";
import { connect } from "../scripts/acp-fixture.mjs";

const attention = { section: "tasks", filter: "attention" };
const owner = randomUUID();
function fixture(t) {
  const db = new Store(":memory:", () => 1800000000000, "");
  t.after(() => db.db.close());
  db.register(owner, undefined, "Lead");
  function start(reviewer, worker) {
    const { taskId } = db.create(reviewer, worker, "Verify");
    const { attemptId } = db.assign(reviewer, taskId, worker, worker);
    db.claim(worker, attemptId);
    return attemptId;
  }
  return { db, start };
}

test("attention counts distinct tasks beyond the preview and pages full details without changing decisions", (t) => {
  const { db, start } = fixture(t);
  const question = "Which target? ".repeat(200);
  const summary = "Complete ".repeat(400);
  const blocked = start(owner, "Playback");
  db.progress("Playback", blocked, "First question", true);
  db.progress("Playback", blocked, question, true);
  db.finish("Quality", start(owner, "Quality"), "completed", summary, "proof");
  const report = db.finish(
    "Media",
    start(owner, "Media"),
    "failed",
    "Missing file",
    "log",
  );
  const stalled = start(owner, "Interface");
  db.progress("Interface", stalled, "Preparing thumbnails");
  db.hook("Interface", "turn", "Interrupt");
  const { messageId } = db.send("Playback", owner, "Ordinary message");
  db.run(
    "UPDATE deliveries SET state='needs_attention' WHERE message_id=?",
    messageId,
  );
  const queued = db.create(owner, "New assignment", "Verify");
  db.assign(owner, queued.taskId, "New", "New");
  for (let n = 0; n < 12; n++) db.create(owner, "Later", "Verify");
  const before = db.board(owner);
  const inbox = db.inbox(owner);
  const changes = () => db.one("SELECT total_changes() AS n").n;
  const count = changes();
  const board = readBoard(db, owner);
  assert(Buffer.byteLength(JSON.stringify(board)) <= 32768);
  assert(board.tasks.every((task) => task.state === "queued"));
  assert.equal(board.counts.blocked, 1);
  assert.equal(board.counts.review, 1);
  assert.equal(board.counts.failed, 1);
  assert.equal(board.counts.running, 1);
  assert.equal(board.counts.active, 2);
  assert.equal(board.counts.attention, 4);
  assert.equal(board.counts.exhausted, 1);
  const reminders = readBoard(db, owner, {
    section: "deliveries",
    filter: "exhausted",
  });
  assert.deepEqual(
    reminders.deliveries.map((d) => d.message_id),
    [messageId],
  );
  const first = readBoard(db, owner, { ...attention, limit: 2 });
  const cursor = first.page.nextCursor;
  assert(cursor);
  assert.throws(
    () => readBoard(db, owner, { section: "tasks", filter: "open", cursor }),
    /cursor/,
  );
  const second = readBoard(db, owner, { ...attention, limit: 2, cursor });
  assert.equal(second.page.nextCursor, null);
  assert.deepEqual(
    [...first.tasks, ...second.tasks].map((task) => [
      task.workerLabel,
      task.attentionDetail,
    ]),
    [
      ["Interface", "Preparing thumbnails"],
      ["Media", "Missing file"],
      ["Quality", summary],
      ["Playback", question],
    ],
  );
  assert.equal(changes(), count);
  assert.deepEqual(db.board(owner), before);
  assert.deepEqual(db.inbox(owner), inbox);
  db.acknowledge(owner, report.messageId, "escalate", "No retry");
  const updated = readBoard(db, owner, attention);
  assert.equal(updated.counts.failed, 1);
  assert.equal(updated.counts.attention, 3);
  assert(!updated.tasks.some((task) => task.state === "failed"));
});

test("child reports belong to their reviewer and a recovery hold belongs only to the owner", (t) => {
  const { db, start } = fixture(t);
  const objective = db.delegate(
    owner,
    "Team",
    "Scope",
    "Check",
    "team",
    "Team",
  );
  db.claim("team", objective.attemptId);
  db.progress("Blocked", start("team", "Blocked"), "Team question", true);
  db.finish(
    "Report",
    start("team", "Report"),
    "completed",
    "Team summary",
    "proof",
  );
  db.finish(
    "Failure",
    start("team", "Failure"),
    "failed",
    "Team failure",
    "log",
  );
  const attemptId = start("team", "Held");
  const hold = db.recoverAttempt("team", {
    attemptId,
    observedEventId: db.inspectAttempt("team", attemptId).observedEventId,
    workerStopped: true,
    inspection: "Verify side effects",
    sideEffects: "uncertain",
    partialWork: "Partial output",
  });
  db.send(owner, "team", "Private team mail");
  db.register("other", undefined, "Other");
  db.progress(
    "Other worker",
    start("other", "Other worker"),
    "Other board",
    true,
  );
  const lead = readBoard(db, owner, attention);
  assert.equal(lead.counts.tasks, 5);
  assert.equal(lead.counts.blocked, 2);
  assert.equal(lead.counts.review, 1);
  assert.equal(lead.counts.attention, 1);
  assert.equal(lead.tasks.length, 1);
  assert.equal(lead.tasks[0].recoverySignal, "recovery_hold");
  assert.match(
    lead.tasks[0].attentionDetail,
    /Uncertain side effects.*Verify side effects/,
  );
  assert.doesNotMatch(
    JSON.stringify(lead),
    /Private team mail|Team question|Team summary|Team failure|Other board/,
  );
  const team = readBoard(db, "team", attention);
  assert.equal(team.counts.attention, 3);
  assert.deepEqual(
    team.tasks.map((task) => task.attentionDetail),
    ["Team failure", "Team summary", "Team question"],
  );
  const { nextCursor } = readBoard(db, "team", { ...attention, limit: 1 }).page;
  assert.throws(
    () => readBoard(db, owner, { ...attention, cursor: nextCursor }),
    /cursor/,
  );
  db.resolveRecovery(owner, hold.messageId, "cancel", "No more work");
  assert.equal(readBoard(db, owner).counts.attention, 0);
});

test("Mission Control and refresh use the same read-only summary and enforce reviewer access over stdio", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "mission-control-"));
  const path = join(dir, "board.sqlite");
  const clients = [];
  t.after(async () => {
    await Promise.all(clients.map((client) => client.close()));
    rmSync(dir, { recursive: true, force: true });
  });
  const lead = await connect(clients, path, owner);
  await assert.rejects(lead("show_mission_control"), /register_session/);
  await lead("register_session");
  assert.equal((await lead("show_mission_control")).counts.tasks, 0);
  const orchestratorId = randomUUID();
  const objective = await lead("delegate_objective", {
    orchestratorId,
    title: "Team",
    scope: "UI",
    criteria: "Check",
    label: "Team",
  });
  const team = await connect(clients, path, orchestratorId);
  await team("claim_task", { attemptId: objective.attemptId });
  const { taskId } = await team("create_task", {
    title: "Playback",
    criteria: "Check",
  });
  const workerId = randomUUID();
  const { attemptId } = await team("assign_task", {
    taskId,
    workerId,
    label: "Worker",
  });
  const work = await connect(clients, path, workerId);
  await work("claim_task", { attemptId });
  await work("report_blocker", { attemptId, detail: "Which format?" });
  await assert.rejects(work("show_mission_control"), /role/);
  await assert.rejects(work("get_board", attention), /role/);
  const uri = (await clients[0].listTools()).tools.find(
    (tool) => tool.name === "show_mission_control",
  )._meta.ui.resourceUri;
  const worker = clients.at(-1);
  assert(
    !(await worker.listResources()).resources.some((item) => item.uri === uri),
  );
  await assert.rejects(worker.readResource({ uri }), /role/);
  const before = await team("get_inbox");
  const { asOf, ...opened } = await team("show_mission_control");
  const { asOf: refreshed, ...snapshot } = await team("get_board");
  assert(refreshed >= asOf);
  assert.deepEqual(opened, snapshot);
  assert.equal(opened.counts.attention, 1);
  assert.equal(opened.self.role, "orchestrator");
  assert.equal(
    (await team("get_board", attention)).tasks[0].attentionDetail,
    "Which format?",
  );
  assert.equal((await lead("show_mission_control")).counts.attention, 0);
  assert.deepEqual(await team("get_inbox"), before);
});

test("both offline views have distinct resources, inline and fullscreen metadata and closed CSP", async (t) => {
  const clients = [];
  t.after(() => Promise.all(clients.map((client) => client.close())));
  const lead = await connect(clients, ":memory:", owner);
  await lead("register_session");
  const [client] = clients;
  const { tools } = await client.listTools();
  const { resources } = await client.listResources();
  for (const name of ["show_board", "show_mission_control"]) {
    const tool = tools.find((tool) => tool.name === name);
    assert.equal(tool.annotations.readOnlyHint, true);
    const uri = tool._meta.ui.resourceUri;
    const file = `${name.replaceAll("_", "-")}.html`;
    assert.equal(uri.split("?")[0], `ui://views/ext-apps/${file}`);
    const resource = resources.find((r) => r.uri === uri);
    assert.deepEqual(resource._meta["openai/ui"].availableDisplayModes, [
      "inline",
      "fullscreen",
    ]);
    const {
      contents: [view],
    } = await client.readResource({ uri });
    assert.deepEqual(view._meta.ui.csp, {
      resourceDomains: [],
      connectDomains: [],
    });
    assert.equal(view.text, readFileSync(join("dist/assets", file), "utf8"));
    assert.match(view.text, /<script type="module">/);
    assert.doesNotMatch(
      view.text,
      /_skybridge\/view|<script[^>]* src=|<link[^>]* href=|import\s*\(/,
    );
  }
});
