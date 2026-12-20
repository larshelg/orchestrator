import assert from "node:assert/strict";
import { Store } from "../../dist/store.js";
import { clock, settings } from "./fixture.mjs";
import { AcpRuns } from "../../dist/acp-runs.js";
import * as desktop from "../../dist/desktop-delivery.js";
import * as reminders from "../../dist/dispatcher.js";
import { publish } from "../../dist/workspace-files.js";
import { installFault, simulateSend } from "./faults.mjs";

assert(process.send && process.env.COORDINATOR_DB && process.env.OPTIONS);
const { plain, variant, fault } = JSON.parse(process.env.OPTIONS);
const options = { plain, variant, fault };
const s = new Store(
  process.env.COORDINATOR_DB,
  Date.now,
  process.env.COORDINATOR_WORKSPACE_ROOT,
  "existing",
);

const runs = new AcpRuns(s, { project: "fixture", build: "fixture" });
const runnerHint = ["R", "B", "C"].includes(variant);
const deliveryHint = ["D", "B", "C"].includes(variant);
const target = deliveryHint ? desktop.pollDesktop : desktop.deliverDesktop;
const inbox = deliveryHint ? reminders.pollInbox : reminders.dispatch;
const forbidden = async () => {
  throw Error("Unexpected delivery");
};
let sample;

// Observe the native call boundary only on the fixture connection.
if (!plain) {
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
// Faults are confined to this fork and its private board.
installFault(s, options);
const changes = () => s.one("select total_changes() n").n;
async function execute({
  op,
  reviewer,
  worker,
  task,
  attempt,
  receipt,
  detail,
  publicationMs,
}) {
  switch (op) {
    case "cancel":
      return s.cancel(reviewer, task).cancelled;
    case "revoke":
      return !runs.setEnabled(reviewer, false).enabled;
    case "apply":
      return s.workspaces.apply(reviewer, task, detail).applied;
    case "deliver":
      return simulateSend(
        s,
        { reviewer, worker, attempt, reply: false },
        options,
      );
    case "setup":
      runs.startRunner(reviewer);
      return true;
    case "tick":
      assert(runs.pulseRunner(reviewer));
      assert(
        runnerHint ? runs.ownsRunner(reviewer) : runs.pulseRunner(reviewer),
      );
      if (!runnerHint || runs.hasQueued(reviewer))
        assert.equal(runs.take(reviewer), undefined);
      return true;
    case "target":
      assert.equal(
        await target(s, { reviewer, worker, reply: false }, forbidden),
        undefined,
      );
      return true;
    case "inbox":
      assert.equal((await inbox(s, reviewer, forbidden)).count, 0);
      return true;
    case "publish":
      assert(
        Number.isInteger(publicationMs) &&
          publicationMs >= 0 &&
          publicationMs <= 2000,
      );
      return s.transaction(() => {
        const before = clock();
        publish(
          s.workspaces.root,
          [{ path: "probe", content: "published" }],
          [{ path: "probe", content: null, mode: null }],
        );
        Atomics.wait(
          new Int32Array(new SharedArrayBuffer(4)),
          0,
          0,
          publicationMs,
        );
        sample.publication = clock() - before;
        s.event(reviewer, null, null, "fixture", "publication");
        return true;
      });
    case "assign":
      return s.assign(reviewer, task, worker, "Worker").attemptId;
    case "claim":
      return s.claim(worker, attempt).taskId;
    case "progress":
      return s.progress(worker, attempt, detail).updated;
    case "report":
      return s.finish(worker, attempt, "completed", "done", `checked-${task}`)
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
let tail = Promise.resolve();
process.on("message", (message) => {
  tail = tail.then(() => handle(message));
});
async function handle({ seq, command }) {
  const send = (reply) => process.send({ seq, ...reply });
  if (command.op === "checkpoint")
    return send(s.one("PRAGMA wal_checkpoint(PASSIVE)"));
  if (command.op === "usage") return send(process.resourceUsage());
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
  const before = plain ? 0 : changes();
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
  const stats = plain ? {} : { ...sample, rows: changes() - before };
  sample = undefined;
  send({ value, error, started, elapsed: clock() - started, ...stats });
}
