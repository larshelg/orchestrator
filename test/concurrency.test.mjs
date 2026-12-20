import assert from "node:assert/strict";
import { test } from "node:test";
import { fixture, integrity } from "../scripts/concurrency/fixture.mjs";
import { randomUUID } from "node:crypto";

test("disposable process measures committed and rejected transactions separately", async () => {
  await fixture(async ({ start, s }) => {
    const reviewer = randomUUID(),
      worker = randomUUID();
    s.register(reviewer, undefined, "Reviewer");
    const task = s.create(reviewer, "Task", "Check").taskId;
    const actor = await start();
    const request = () =>
      actor.request({ op: "assign", reviewer, task, worker });
    const assigned = await request();
    assert.equal(assigned.commits, 1);
    assert(assigned.rows > 0);
    const rejected = await request();
    assert(rejected.error);
    assert.equal(rejected.commits, 0);
    assert.equal(rejected.locks, 1);
    assert.equal(s.one("SELECT count(*) n FROM attempts").n, 1);
    integrity(s);
  });
});
