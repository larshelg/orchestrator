import assert from "node:assert/strict";
import { fork } from "node:child_process";
import { once } from "node:events";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
} from "node:fs";
import { cpus, tmpdir, totalmem, release } from "node:os";
import { join } from "node:path";
import { Store } from "../../dist/store.js";
import { snapshot } from "../releases.mjs";

export const clock = () => Number(process.hrtime.bigint()) / 1e6;
export function settings(s) {
  const keys = [
    "user_version",
    "synchronous",
    "journal_mode",
    "busy_timeout",
    "foreign_keys",
    "wal_autocheckpoint",
    "page_size",
  ];
  const values = Object.fromEntries(
    keys.map((k) => [k, Object.values(s.one(`PRAGMA ${k}`))[0]]),
  );
  assert.deepEqual(
    { ...values, page_size: 0 },
    {
      user_version: 16,
      synchronous: 2,
      journal_mode: "wal",
      busy_timeout: 5000,
      foreign_keys: 1,
      wal_autocheckpoint: 1000,
      page_size: 0,
    },
  );
  return { ...values, sqlite: s.one("SELECT sqlite_version() v").v };
}
export function host() {
  return {
    ...snapshot(),
    build: readFileSync("dist/build-id.txt", "utf8").trim(),
    node: process.version,
    os: [process.platform, release(), process.arch],
    cpu: cpus()[0].model,
    cores: cpus().length,
    ram: totalmem(),
  };
}
export function integrity(s) {
  assert.equal(s.one("pragma integrity_check").integrity_check, "ok");
  assert.deepEqual(s.all("pragma foreign_key_check"), []);
}
export async function fixture(fn, prepare) {
  const dir = mkdtempSync(join(tmpdir(), "coord-89-")),
    file = join(dir, "board.sqlite"),
    root = join(dir, "repo");
  const children = [];
  let s;
  try {
    mkdirSync(root);
    prepare?.(file, root);
    s = new Store(file, Date.now, root);
    const expected = settings(s);
    async function start(options = {}, queue) {
      const child = fork(
        new URL(queue ? "client.mjs" : "actor.mjs", import.meta.url),
        [],
        {
          execArgv: [],
          env: {
            PATH: process.env.PATH,
            TMPDIR: dir,
            HOME: dir,
            COORDINATOR_DB: file,
            COORDINATOR_WORKSPACE_ROOT: root,
            OPTIONS: JSON.stringify(options),
          },
        },
      );
      const exited = once(child, "exit");
      children.push({ child, exited });
      let id = 0;
      const pending = new Map();
      child.on("message", ({ seq, ...reply }) =>
        pending.get(seq)?.(null, reply),
      );
      child.on("exit", () => {
        for (const finish of pending.values())
          finish(Error("Actor exited without a receipt"));
      });
      const request = (command) => {
        if (!child.connected) return Promise.reject(Error("Actor unavailable"));
        const seq = ++id;
        const { promise, resolve, reject } = Promise.withResolvers();
        let forwarded = false;
        const fail = (error) => {
          if (error) {
            pending.delete(seq);
            reject(error);
          }
        };
        pending.set(seq, (error, reply) => {
          if (error) return fail(error);
          if (reply.forward && queue && !forwarded) {
            forwarded = true;
            // Use only the operation bound to this channel and sequence.
            // The client cannot provide an actor name or change the payload.
            queue.submit(command).then((receipt) => {
              if (child.connected) child.send({ seq, receipt }, fail);
            }, fail);
            return;
          }
          pending.delete(seq);
          resolve(reply);
        });
        child.send({ seq, command }, fail);
        return promise;
      };
      const ready = await request({ op: "ready" });
      if (queue) assert(ready.ready);
      else assert.deepEqual(ready.settings, expected);
      return { child, request, exited };
    }
    return await fn({ s, start, dir, file, root, settings: expected });
  } finally {
    await Promise.all(
      children.map(async ({ child, exited }) => {
        if (child.connected) child.disconnect();
        const timeout = setTimeout(() => child.kill("SIGKILL"), 2000);
        await exited;
        clearTimeout(timeout);
      }),
    );
    s?.db.close();
    rmSync(dir, { recursive: true, force: true });
    assert(!existsSync(dir));
  }
}

export function reconcile(s, jobs) {
  integrity(s);
  const actual =
    s.all(`SELECT t.id task,t.state,a.id attempt,a.worker,a.outcome,a.evidence,m.id receipt,
 m.sender,m.recipient,m.decision,d.state delivery,x.kind last
 FROM tasks t JOIN attempts a ON t.attempt_id=a.id AND t.id=a.task_id
 JOIN messages m ON m.attempt_id=a.id JOIN deliveries d ON d.message_id=m.id
 JOIN attempt_activity x ON x.attempt_id=a.id
 WHERE t.orchestrator IS NULL AND m.acknowledged_at IS NOT NULL AND a.started_at IS NOT NULL AND a.ended_at IS NOT NULL ORDER BY t.id`);
  assert.equal(actual.length, jobs.length, "missing receipt");
  assert.equal(s.one("SELECT count(*) n FROM messages").n, jobs.length);
  for (const [
    i,
    { task, attempt, worker, reviewer, receipt },
  ] of jobs.entries()) {
    assert.deepEqual(
      { ...actual[i] },
      {
        task,
        state: "done",
        attempt,
        worker,
        outcome: "completed",
        evidence: `checked-${task}`,
        receipt,
        sender: worker,
        recipient: reviewer,
        decision: "accept",
        delivery: "acknowledged",
        last: "accept",
      },
    );
    assert.equal(s.inbox(reviewer).length, 0);
    assert.equal(
      s.inspectAttempt(reviewer, attempt).receipt.messageId,
      receipt,
    );
    assert.deepEqual(
      s
        .all(
          "SELECT kind FROM events WHERE task_id=? AND attempt_id=? AND kind!='progress' ORDER BY id",
          task,
          attempt,
        )
        .map((x) => x.kind),
      jobs[i].directory
        ? [
            "assigned",
            "workspace",
            "claimed",
            "submitted",
            "completed",
            "accept",
          ]
        : ["assigned", "claimed", "completed", "accept"],
    );
  }
}
