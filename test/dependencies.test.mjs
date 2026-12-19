import assert from "node:assert/strict";
import { test } from "node:test";
import { Store } from "../dist/store.js";

function setup(t) {
  const db = new Store(":memory:", () => 1000);
  t.after(() => db.db.close());
  db.register("lead", undefined, "Coordinator");
  const create = (title, ids = [], actor = "lead") =>
    db.create(actor, title, "Pass checks", ids).taskId;
  const row = (id) => db.board("lead").tasks.find((t) => t.id === id);
  return { db, create, row };
}

test("invalid dependency sets roll back tasks, history and previous edges", (t) => {
  const { db, create, row } = setup(t);
  const a = create("A"),
    b = create("B", [a]),
    c = create("C", [b]),
    d = create("D", [b, c]);
  const extra = create("Extra");
  db.register("other", undefined, "Separate");
  const foreign = create("Foreign", [], "other");
  const before = db.board("lead");
  assert.throws(() => db.setDependencies("lead", a, [a]), /itself/);
  assert.throws(() => db.setDependencies("lead", a, [d]), /cycle/);
  assert.throws(() => db.setDependencies("lead", b, [extra, c]), /cycle/);
  assert.throws(() => db.setDependencies("lead", b, [extra, foreign]), /scope/);
  assert.throws(() => db.setDependencies("lead", b, [99999]), /scope/);
  assert.throws(() => create("Invalid", [a, foreign]), /scope/);
  assert.throws(() => db.setDependencies("other", b, []));
  db.setDependencies("lead", d, [c, b, c]);
  assert.deepEqual(db.board("lead"), before);
  db.setDependencies("lead", b, [extra]);
  assert.deepEqual(
    row(b).prerequisites.map((p) => p.id),
    [extra],
  );
  db.cancel("lead", extra);
  assert.equal(row(b).prerequisites[0].state, "cancelled");
  assert.equal(row(b).ready, false);
  db.setDependencies("lead", b, []);
  assert.equal(row(b).ready, true);
  const { attemptId } = db.assign("lead", b, "worker", "W");
  assert.throws(() => db.setDependencies("lead", b, [a]), /queued/);
  assert.throws(() => db.setDependencies("worker", b, []));
  db.claim("worker", attemptId);
  assert.throws(() => db.setDependencies("lead", b, [a]), /queued/);
});

test("review scope isolates sibling links and allows a Coordinator integration across teams", (t) => {
  const { db, create, row } = setup(t);
  const teams = ["frontend", "backend"];
  const [front, back] = teams.map((team) => {
    const o = db.delegate("lead", team, "Team only", "Checks", team, team);
    db.claim(team, o.attemptId);
    return o.taskId;
  });
  const ui = create("UI", [], "frontend"),
    api = create("Private API", [], "backend");
  const tests = create("Tests", [ui], "frontend");
  const integration = create("Integration", [front, back]);
  assert.deepEqual(db.board("lead").readyTaskIds, []);
  assert.deepEqual(db.board("frontend").readyTaskIds, [ui]);
  assert.equal(row(integration).ready, false);
  assert.throws(() => db.setDependencies("frontend", tests, [front]), /scope/);
  assert.throws(() => db.setDependencies("frontend", tests, [api]), /scope/);
  assert.throws(
    () => db.setDependencies("frontend", tests, [integration]),
    /scope/,
  );
  assert.throws(() => db.setDependencies("backend", tests, []));
  assert.throws(() => db.setDependencies("lead", tests, []));
  assert.doesNotMatch(
    JSON.stringify(db.board("frontend")),
    /Private API|Integration/,
  );
  assert.throws(() => db.assign("frontend", tests, "new", "New"), /UI/);
  assert.equal(db.session("new"), undefined);
  assert.throws(
    () => db.run("UPDATE tasks SET state='assigned' WHERE id=?", tests),
    /Waiting/,
  );
  assert.equal(row(tests).state, "queued");
  assert.equal(row(tests).attempt_id, null);
});

test("a blocked prerequisite stays unmet when its message is acknowledged", (t) => {
  const { db, create, row } = setup(t);
  const first = create("Approval"),
    second = create("Publish", [first]);
  const { attemptId } = db.assign("lead", first, "w", "W");
  db.claim("w", attemptId);
  const blocker = db.progress("w", attemptId, "Missing", true);
  db.acknowledge("lead", blocker.messageId, "ack", "");
  assert.equal(row(second).state, "queued");
  assert.equal(row(second).prerequisites[0].state, "blocked");
  assert.throws(() => db.assign("lead", second, "new", "New"), /blocked/);
  db.progress("w", attemptId, "Resumed");
  assert.throws(() => db.assign("lead", second, "new", "New"), /running/);
  const finished = db.finish(
    "w",
    attemptId,
    "completed",
    "Verified",
    "Fixture",
  );
  assert.throws(() => db.assign("lead", second, "new", "New"), /review/);
  db.acknowledge("lead", finished.messageId, "accept", "Verified");
  assert.equal(row(second).ready, true);
});
