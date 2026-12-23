import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { EventEmitter, once } from "node:events";
import { stat } from "node:fs/promises";
import { test } from "node:test";
import { setTimeout as sleep } from "node:timers/promises";
import { observeBoard } from "../dist/board-changes.js";
import { crashWriter, fixture } from "../scripts/dot-delivery-probe.mjs";
import { host, restart } from "../scripts/dot-deadline-probe.mjs";

const tick = () => new Promise((resolve) => setImmediate(resolve));

test("watch startup and WAL reuse or truncation preserve external commits", async () => {
  await fixture(1, async (f) => {
    const a = await f.worker(false);
    let changes = 0;
    // Start during I/O and write before the OS has armed the watch.
    await stat(f.file);
    const stop = observeBoard(f.db, () => changes++, assert.fail);
    try {
      await tick();
      for (const kind of ["PASSIVE", "FULL", "RESTART", "TRUNCATE"]) {
        const expected = changes + 1;
        assert.equal(a.store.one(`PRAGMA wal_checkpoint(${kind})`).busy, 0);
        a.store.progress(a.worker, a.attemptId, kind);
        const until = performance.now() + 5000;
        while (changes < expected && performance.now() < until) await sleep(10);
        assert.equal(changes, expected, kind);
      }
    } finally {
      stop();
    }
  });
});

test("a silent late writer wakes only the paired reviewer after SQLite recreates the WAL", async () => {
  await fixture(1, async (f) => {
    const a = await f.worker(false);
    const started = f.clock.now;
    const original = host(f, { observe: true });
    await original.signal();
    await original.advance(started + 300000);
    assert.deepEqual(original.state.overdue, [a.attemptId]);
    original.stop();
    const fresh = await restart(f, a);
    const h = host(fresh, { observe: true });
    try {
      await h.signal();
      assert.deepEqual(h.state.overdue, [a.attemptId]);
      assert.equal(h.due, fresh.grant.expires);
      const before = h.checks;
      const exited = await crashWriter(f.file, a, f.clock.now);
      // Observe only the sink. Never signal the host or read the board to wake it.
      while (!f.events.length && performance.now() < exited + 5000)
        await sleep(10);
      assert.equal(f.events.length, 1);
      assert.equal(h.checks, before + 1);
      assert.equal(h.state.inbox[0].tries, 1);
      assert.equal(h.state.inbox[0].attempt, a.attemptId);
      await Promise.all(Array.from({ length: 8 }, () => h.signal()));
      assert.equal(f.events.length, 1);
      await h.quiet(119999);
      await h.advance(f.clock.now + 1);
      assert.equal(f.events.length, 2);
      const { id } = h.state.inbox[0];
      fresh.route.decide(f.reviewer, {
        ...fresh.access,
        messageId: id,
        decision: "accept",
      });
      await h.signal();
      assert.equal(h.state.step, "submit");
      await h.quiet(fresh.grant.expires - f.clock.now - 1);
      assert.equal(f.events.length, 2);
    } finally {
      h.stop();
      fresh.route.stop();
      fresh.db.db.close();
    }
  });
});

// Give the observer one early hint while a separate process still owns
// SQLite's write lock. No second hint, application callback or exit relay.
for (const outcome of ["COMMIT", "ROLLBACK"])
  test(`an early WAL hint waits for ${outcome}`, async () => {
    await fixture(1, async (f) => {
      const a = await f.worker(false);
      const events = new EventEmitter();
      events.close = () => events.emit("close");
      const observed = [];
      const stop = observeBoard(
        f.db,
        () => {
          assert.equal(f.db.db.isTransaction, false);
          observed.push(f.db.inbox(f.reviewer).length);
        },
        assert.fail,
        (_file, _options, hint) => events.on("hint", hint),
      );
      const child = spawn(
        process.execPath,
        [
          "--input-type=module",
          "-e",
          `
      import {Store} from "./dist/store.js";
      const [file,worker,id,outcome]=process.argv.slice(1);
      const db=new Store(file,Date.now,"","existing");
      db.db.exec("BEGIN IMMEDIATE");
      db.finishInTransaction(worker,Number(id),"completed","Result","Evidence");
      process.stdout.write("ready");
      for await (const _ of process.stdin) break;
      db.db.exec(outcome);
      process.kill(process.pid,"SIGKILL");
    `,
          f.file,
          a.worker,
          String(a.attemptId),
          outcome,
        ],
        { timeout: 15000, stdio: ["pipe", "pipe", "inherit"] },
      );
      const exited = once(child, "exit");
      try {
        await tick();
        await tick();
        await Promise.race([
          once(child.stdout, "data"),
          exited.then(() => {
            throw Error("Writer exited early");
          }),
        ]);
        assert.deepEqual(f.db.inbox(f.reviewer), []);
        f.db.db.exec("PRAGMA busy_timeout=325");
        for (let i = 0; i < 8; i++) events.emit("hint", "change");
        await tick();
        assert.equal(f.db.one("PRAGMA busy_timeout").timeout, 325);
        assert.deepEqual(observed, []);
        child.stdin.end("finish");
        assert.deepEqual(await exited, [null, "SIGKILL"]);
        const until = performance.now() + (outcome === "COMMIT" ? 5000 : 300);
        while (!observed.length && performance.now() < until) await sleep(10);
        assert.deepEqual(observed, outcome === "COMMIT" ? [1] : []);
        assert.equal(f.db.one("PRAGMA busy_timeout").timeout, 325);
        events.emit("hint", "change");
        await tick();
        assert.deepEqual(observed, outcome === "COMMIT" ? [1] : []);
      } finally {
        stop();
        if (child.exitCode === null && !child.signalCode) child.kill();
        await exited;
      }
    });
  });

test("a blocked observer reports contention within five seconds and stops retrying", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  await fixture(1, async (f) => {
    const a = await f.worker(false);
    const failures = [];
    const stop = observeBoard(f.db, assert.fail, (reason) =>
      failures.push(reason),
    );
    a.store.db.exec("BEGIN IMMEDIATE");
    try {
      await tick();
      await tick();
      assert.deepEqual(failures, []);
      for (let i = 0; i < 500; i++) t.mock.timers.tick(10);
      assert.deepEqual(failures, ["SQLite 5"]);
      assert.equal(f.db.one("PRAGMA busy_timeout").timeout, 5000);
    } finally {
      a.store.db.exec("ROLLBACK");
      stop();
    }
  });
});

test("watch errors and disappearance are visible once, scheduled reads stop on close", async () => {
  await fixture(1, async ({ db }) => {
    const failures = [];
    for (const event of ["throw", "error", "close", "rename", "stop", "gone"]) {
      const source = new EventEmitter();
      source.close = () => source.emit("close");
      const stop = observeBoard(
        db,
        assert.fail,
        () => failures.push(event),
        (_file, _options, hint) => {
          if (event === "throw") throw Error("EMFILE");
          return source.on("hint", hint);
        },
      );
      source.emit("hint", "change");
      if (event === "error") source.emit("error", Error("EMFILE"));
      if (event === "close") source.close();
      if (event === "rename") source.emit("hint", "rename");
      if (event === "gone") {
        db.db.close();
        source.emit("hint", "rename");
      }
      stop();
      source.emit("hint", "change");
      source.close();
      await tick();
    }
    assert.deepEqual(failures, ["throw", "error", "close", "gone"]);
  });
});
