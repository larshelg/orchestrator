import assert from "node:assert/strict";
import { test } from "node:test";
import { randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { Store } from "../dist/store.js";
import { connect } from "../scripts/acp-fixture.mjs";
import { createReader } from "../src/mission-control.ts";

function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), "coord-observer-"));
  const path = join(dir, "board.sqlite");
  const owner = randomUUID(),
    director = randomUUID(),
    team = randomUUID(),
    worker = randomUUID();
  const clients = [];
  const db = new Store(path);
  t.after(async () => {
    await Promise.all(clients.map((c) => c.close()));
    db.db.close();
    rmSync(dir, { recursive: true, force: true });
  });
  db.register(owner, undefined, "Owner");
  const objective = db.delegate(
    owner,
    "Project",
    "Secret scope",
    "Secret criteria",
    team,
    "Team",
  );
  db.claim(team, objective.attemptId);
  function start(id, title) {
    const { taskId } = db.create(team, title, "Secret criteria");
    const { attemptId } = db.assign(team, taskId, id, "Design");
    db.claim(id, attemptId);
    return attemptId;
  }
  db.progress(worker, start(worker, "Build timeline"), "Secret blocker", true);
  const other = randomUUID();
  db.finish(
    other,
    start(other, "Test export"),
    "completed",
    "Secret report",
    "Secret proof",
  );
  db.send(owner, team, "Secret message");
  const second = randomUUID();
  db.register(second, undefined, "Other");
  db.create(second, "Other board", "Hidden");
  const cli = (id = owner, user = director) =>
    execFileSync(process.execPath, ["dist/cli.mjs", "observe", id], {
      env: { ...process.env, COORDINATOR_DB: path, CODEX_THREAD_ID: user },
      stdio: ["ignore", "pipe", "pipe"],
      encoding: "utf8",
    });
  const open = async (id) => {
    const call = await connect(clients, path, id);
    return { call, client: clients.at(-1) };
  };
  return {
    db,
    open,
    cli,
    owner,
    director,
    worker,
    team,
    second,
    file: `${path}.observer-${director}`,
  };
}

test("a Director can use the startup catalog without rediscovery after binding", async (t) => {
  const { open, cli, director, owner } = fixture(t);
  const { call, client } = await open(director);
  const { tools } = await client.listTools();
  const mission = tools.find((tool) => tool.name === "show_mission_control");
  assert.ok(mission, "Mission Control must be discoverable before binding");
  const uri = mission._meta.ui.resourceUri;
  const show = () => call(mission.name);
  const view = () => client.readResource({ uri });
  await assert.rejects(show(), /register_session/);
  await assert.rejects(view(), /register_session/);

  const { pairingCode } = JSON.parse(cli());
  assert.deepEqual(await call("register_session", { pairingCode }), {
    observer: true,
    board: owner,
  });
  assert.equal((await show()).observer, true);
  assert.match((await view()).contents[0].text, /Mission Control/);
  assert.equal((await show()).counts.tasks, 3);
  await assert.rejects(call("show_board"), /Observer/);
  cli("off");
  await assert.rejects(show(), /revoked/);
  await assert.rejects(view(), /revoked/);
});

test("observer connection has only a bounded Mission Control view and leaves the board unchanged", async (t) => {
  const { db, open, cli, owner, director, worker, team, file } = fixture(t);
  const { call, client } = await open(director);
  const before = db.one("PRAGMA data_version").data_version;
  const { pairingCode } = JSON.parse(cli());
  assert(!readFileSync(file, "utf8").includes(pairingCode));
  const args = { pairingCode };
  await assert.rejects((await open(worker)).call("register_session", args));
  await assert.rejects(
    (await open(randomUUID())).call("register_session", args),
  );
  assert.deepEqual(await call("register_session", args), {
    observer: true,
    board: owner,
  });
  const { tools } = await client.listTools();
  assert.deepEqual(tools.map((t) => t.name).sort(), [
    "get_server_info",
    "show_mission_control",
  ]);
  const uri = tools.find((t) => t.name === "show_mission_control")._meta.ui
    .resourceUri;
  assert.deepEqual(
    (await client.listResources()).resources.map((r) => r.uri),
    [uri],
  );
  assert.match(
    (await client.readResource({ uri })).contents[0].text,
    /Mission Control/,
  );
  await assert.rejects(
    client.readResource({ uri: "ui://views/ext-apps/show-board.html" }),
  );
  for (const tool of [
    "register_session",
    "get_board",
    "show_board",
    "get_inbox",
    "retry_delivery",
    "assign_task",
    "review_result",
    "create_task",
    "apply_integration",
  ])
    await assert.rejects(call(tool), /Observer/);
  const show = (page) => call("show_mission_control", { page });
  const changed = await client.callTool({
    name: "show_mission_control",
    arguments: {},
    _meta: { "codex/threadId": worker },
  });
  assert.equal(changed.isError, true);
  const b = await show();
  assert.equal(b.counts.tasks, 3);
  assert.equal(b.counts.attention, 2);
  assert.equal(b.observer, true);
  assert.deepEqual(Object.keys(b).sort(), [
    "asOf",
    "coordinator",
    "counts",
    "events",
    "observer",
    "page",
    "tasks",
  ]);
  const query = { section: "tasks", filter: "attention", limit: 1 };
  const first = await show(query);
  const second = await show({ ...query, cursor: first.page.nextCursor });
  assert.equal(first.tasks[0].title, "Test export");
  assert.equal(second.tasks[0].title, "Build timeline");
  assert.equal(second.tasks[0].reviewerLabel, "Team");
  const active = await show({ section: "tasks", filter: "open" });
  const events = await show({ section: "events", limit: 25 });
  assert.equal(events.events.length, 6);
  const serialized = JSON.stringify([b, first, second, events, active]);
  assert.doesNotMatch(
    serialized,
    /Secret|Other board|inbox|deliveries|evidence|attempt_id|attentionDetail/,
  );
  assert(!serialized.includes(worker) && !serialized.includes(team));
  for (const section of [
    "inbox",
    "deliveries",
    "attempts",
    "evidence",
    "people",
    "workspaces",
    "integrations",
  ])
    await assert.rejects(show({ section }), /observer/);
  await assert.rejects(show({ section: "tasks", filter: "all" }));
  await assert.rejects(show({ ...query, taskId: 1 }));
  await assert.rejects(
    show({ section: "events", cursor: first.page.nextCursor }),
  );
  await assert.rejects(show({ full: true }));
  assert.equal(db.session(director), undefined);
  assert.equal(db.one("PRAGMA data_version").data_version, before);
  const lead = await open(owner);
  const full = await lead.call("show_board");
  assert.equal(full.counts.attention, 0);
  assert.equal(full.counts.tasks, 3);
  await assert.rejects(
    lead.call("get_board", { ...query, cursor: first.page.nextCursor }),
  );
  const reader = createReader(
    b,
    async () => full,
    () => {},
  );
  await assert.rejects(reader.refresh(), /Invalid/);
  cli("off");
  await assert.rejects(show(), /revoked/);
  await assert.rejects(client.readResource({ uri }));
  assert.deepEqual(
    (await client.listTools()).tools.map((t) => t.name),
    ["get_server_info"],
  );
  assert.equal(db.one("PRAGMA data_version").data_version, before);
});

test("operator grants cannot enroll participants, switch existing connections or survive rotation and expiry", async (t) => {
  const { open, cli, owner, worker, team, second, director, file, db } =
    fixture(t);
  assert.throws(() => cli(randomUUID()));
  assert.throws(() => cli(team));
  for (const member of [worker, team, owner])
    assert.throws(() => cli(owner, member));
  const { pairingCode } = JSON.parse(cli());
  const grant = { pairingCode };
  const { call } = await open("");
  await call("register_session", grant);
  assert.equal((await call("show_mission_control")).coordinator.id, owner);
  const { pairingCode: next } = JSON.parse(cli(second));
  await assert.rejects(call("show_mission_control"), /revoked/);
  await assert.rejects(call("register_session", { pairingCode: next }));
  const fresh = await open(director);
  await assert.rejects(fresh.call("register_session", grant));
  await fresh.call("register_session", { pairingCode: next });
  assert.equal((await fresh.call("show_mission_control")).counts.tasks, 1);
  const data = JSON.parse(readFileSync(file, "utf8"));
  writeFileSync(file, JSON.stringify({ ...data, expires: Date.now() - 1 }));
  await assert.rejects(fresh.call("show_mission_control"), /revoked/);
  const again = await open(director);
  const { pairingCode: renewed } = JSON.parse(cli());
  await again.call("register_session", { pairingCode: renewed });
  db.register(director, undefined, "New role");
  await assert.rejects(again.call("show_mission_control"), /revoked/);
  await assert.rejects(again.call("show_board"), /Observer/);
});
