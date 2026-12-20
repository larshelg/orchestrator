import assert from "node:assert/strict";
import { Store } from "../../dist/store.js";
import { clock, settings } from "./fixture.mjs";

assert(process.send && process.env.COORDINATOR_DB && process.env.OPTIONS);
const options = JSON.parse(process.env.OPTIONS);
const s = new Store(
  process.env.COORDINATOR_DB,
  Date.now,
  process.env.COORDINATOR_WORKSPACE_ROOT,
  "existing",
);
let sample;

// Observe the native call boundary only on the fixture connection.
if (!options.plain) {
  const exec = s.db.exec.bind(s.db),
    run = s.run.bind(s);
  let acquired;
  s.db.exec = (sql) => {
    if (!sample) return exec(sql);
    const before = clock();
    if (sql === "BEGIN IMMEDIATE") {
      sample.requests++;
      try {
        exec(sql);
        acquired = clock();
        sample.locks++;
      } finally {
        sample.wait += clock() - before;
      }
    } else if (acquired && (sql === "COMMIT" || sql === "ROLLBACK")) {
      sample.body += before - acquired;
      exec(sql);
      if (sql === "COMMIT") {
        sample.commits++;
        sample.commit += clock() - before;
      }
      acquired = undefined;
    } else return exec(sql);
  };
  s.run = (...args) => {
    if (!sample || s.db.isTransaction) return run(...args);
    const before = clock();
    sample.implicit++;
    try {
      return run(...args);
    } finally {
      sample.implicitMs += clock() - before;
    }
  };
}
const changes = () => s.one("select total_changes() n").n;
async function execute({
  op,
  reviewer,
  worker,
  task,
  attempt,
  receipt,
  detail,
}) {
  switch (op) {
    case "assign":
      return s.assign(reviewer, task, worker, "Worker").attemptId;
    case "claim":
      return s.claim(worker, attempt).taskId;
    case "progress":
      return s.progress(worker, attempt, detail).updated;
    case "report":
      return s.finish(worker, attempt, "completed", "done", "checked-" + task)
        .messageId;
    case "inspect":
      return s.inspectAttempt(reviewer, attempt).receipt?.messageId;
    case "review":
      return s.acknowledge(reviewer, receipt, "accept", "verified").decision;
    default:
      throw Error("Unknown command");
  }
}
process.on("disconnect", () => s.db.close());
process.on("message", async ({ seq, command }) => {
  const send = (reply) => process.send({ seq, ...reply });
  if (command.op === "ready") return send({ settings: settings(s) });
  if (command.op === "hold") {
    s.db.exec("BEGIN IMMEDIATE");
    send({ held: true });
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, command.ms);
    s.db.exec("ROLLBACK");
    return;
  }
  if (command.op === "timeout") {
    s.db.exec("PRAGMA busy_timeout=60");
    return send({});
  }
  const started = clock();
  const before = options.plain ? 0 : changes();
  sample = {
    requests: 0,
    locks: 0,
    commits: 0,
    wait: 0,
    body: 0,
    commit: 0,
    implicit: 0,
    implicitMs: 0,
  };
  let value, error;
  try {
    value = await execute(command);
  } catch (e) {
    error = e.errcode === 5 ? "busy" : e.message;
  }
  const stats = options.plain ? {} : { ...sample, rows: changes() - before };
  sample = undefined;
  send({ value, error, started, elapsed: clock() - started, ...stats });
});
