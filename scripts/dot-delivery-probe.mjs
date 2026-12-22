// Stage 16.7 offline characterization. Never opens a configured board or starts a real sender.
// Run explicitly after a build. These checks now exercise the candidate.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { mkdirSync, mkdtempSync, rmSync, watch } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { pollDesktop } from "../dist/desktop-delivery.js";
import { pollInbox } from "../dist/dispatcher.js";
import { RequestBoard } from "../dist/dot-requests.js";
import { Store } from "../dist/store.js";
import { followReview, reviewRoute } from "./dot-recovery.mjs";

const question = "Which file should I check?";
const cite = JSON.stringify([{ path: "file.js", line: 1 }]);
const start = 1_800_000_000_000;
const budget = 5000;

export async function fixture(workers, run) {
  const dir = mkdtempSync(join(tmpdir(), "coord-167-"));
  const file = join(dir, "board.sqlite");
  const root = join(dir, "repo");
  const previous = process.env.TMPDIR;
  process.env.TMPDIR = dir;
  const connections = [];
  const clock = { now: start };
  const now = () => clock.now;
  const id = randomUUID(),
    operator = randomUUID(),
    owner = randomUUID(),
    reviewer = randomUUID(),
    requester = randomUUID();
  try {
    mkdirSync(root);
    const db = new RequestBoard(file, "create", now, root);
    connections.push(db);
    assert.equal(db.one("PRAGMA journal_mode").journal_mode, "wal");
    const brief = {
      title: "Offline review",
      project: "fixture",
      revision: "a".repeat(40),
      inputs: ["file.js"],
      criteria: "Cite a line.",
      workers,
      corrections: 0,
      expiresAt: start + 3600000,
      stopWhen: "Stop on uncertainty.",
    };
    db.register(owner, undefined, "Owner");
    db.approveRequest({ id, operator, owner, reviewer, requester, brief });
    db.requester(operator, requester)({ op: "submit", id, brief });
    const pair = db.pairReviewer(id, reviewer);
    const grant = pair.confirm(operator, pair.challenge);
    const route = reviewRoute(grant, () => true);
    const access = {
      queue: grant.queue,
      proof: pair.proof,
      reference: grant.reference,
    };
    const events = [],
      prompts = [];
    const send = async (to, text) => {
      prompts.push({ to, text });
    };
    const publish = () =>
      route.publish(async ({ id, reference }) => {
        assert.equal(reference, grant.reference);
        events.push(id);
        return true;
      });
    async function worker(workspace, path = "file.js") {
      const store = new Store(file, now, root, "existing");
      connections.push(store);
      const worker = randomUUID();
      const task = store.create(
        reviewer,
        "Check file",
        "Report any issue",
      ).taskId;
      const { attemptId } = store.assign(
        reviewer,
        task,
        worker,
        `Scripted Worker ${task}`,
        undefined,
        workspace ? { kind: "isolated_directory", paths: [path] } : undefined,
      );
      const target = { reviewer, worker, reply: true, attempt: attemptId };
      const deliver = () => pollDesktop(store, target, send);
      if (workspace) {
        assert.equal((await deliver()).state, "queued");
        assert.equal(await deliver(), undefined);
      }
      const claim = store.claim(worker, attemptId);
      return {
        store,
        worker,
        attemptId,
        deliver,
        directory: claim.workspace?.directory,
      };
    }
    await run({
      clock,
      file,
      db,
      id,
      pair,
      operator,
      owner,
      reviewer,
      worker,
      grant,
      route,
      access,
      events,
      prompts,
      publish,
      send,
    });
    route.stop();
    if (db.db.isOpen) {
      assert.equal(db.one("PRAGMA integrity_check").integrity_check, "ok");
      assert.deepEqual(db.all("PRAGMA foreign_key_check"), []);
    }
  } finally {
    for (const c of connections) if (c.db.isOpen) c.db.close();
    if (previous === undefined) delete process.env.TMPDIR;
    else process.env.TMPDIR = previous;
    rmSync(dir, { recursive: true, force: true });
  }
}

export async function blocked(order, interrupt = false) {
  await fixture(
    order === "alone" ? 1 : 2,
    async ({
      db,
      reviewer,
      worker,
      clock,
      route,
      grant,
      access,
      send,
      events,
      prompts,
      publish,
    }) => {
      const a = await worker(true);
      const b = order === "alone" ? undefined : await worker(false);
      const finish = () =>
        b.store.finish(b.worker, b.attemptId, "completed", "File checked", cite)
          .messageId;
      // SQLite serializes commits. Both are visible at the same instant before publication.
      let report;
      if (order === "report-first") report = finish();
      const blocker = a.store.progress(
        a.worker,
        a.attemptId,
        question,
        true,
      ).messageId;
      if (order === "blocker-first") report = finish();
      assert.equal(
        db.inbox(reviewer).find((m) => m.id === blocker).body,
        question,
      );
      const read = () => route.read(reviewer, access);
      const delivery = () =>
        db.one(
          "SELECT state,tries,next_at FROM deliveries WHERE message_id=?",
          blocker,
        );
      const desktopRefused = async () => {
        await assert.rejects(
          pollInbox(db, reviewer, send),
          /Reserved for Events/,
        );
      };
      await desktopRefused();
      assert(grant.reviewNotice());
      const first = await publish();
      await publish();
      assert.equal(first.count, b ? 2 : 1);
      assert.equal(events.length, 1);
      const view = read();
      assert.deepEqual(
        view.reports.map((r) => r.id),
        b ? [report] : [],
      );
      assert.deepEqual(view.blockers, [
        { id: blocker, attempt: a.attemptId, question },
      ]);
      assert.throws(
        () =>
          route.decide(reviewer, {
            ...access,
            messageId: blocker,
            decision: "accept",
          }),
        /Request unavailable/,
      );
      assert.equal(route.inspect(900000).step, "review");
      const initial = delivery().state;
      assert.equal(initial, "awaiting_ack");
      const accept = () =>
        route.decide(reviewer, {
          ...access,
          messageId: report,
          decision: "accept",
        });
      if (b && !interrupt) accept();
      assert.equal(route.next(), start + 120000);
      assert.equal(route.inspect(grant.expires - clock.now).delay, 60000);
      clock.now += 119999;
      await publish();
      assert.equal(events.length, 1);
      clock.now++;
      await desktopRefused();
      await publish();
      if (interrupt) accept();
      assert.equal(events.length, 2);
      assert.equal(new Set(events).size, events.length);
      assert(grant.reviewNotice());
      assert.deepEqual(read().reports, []);
      assert.deepEqual(
        db.inbox(reviewer).map((m) => m.id),
        [blocker],
      );
      const pending = delivery();
      assert.equal(pending.tries, 2);
      assert.equal(route.next(), start + 420000);
      assert.equal(route.inspect(grant.expires - clock.now).delay, 300000);
      assert.equal(await a.deliver(), undefined);
      const input = { ...access, messageId: blocker, answer: "Check file.js" };
      const reply = await route.answer(reviewer, input);
      assert.deepEqual(await route.answer(reviewer, input), reply);
      assert.equal(db.inbox(a.worker).length, 1);
      assert.equal(grant.reviewNotice(), undefined);
      assert.equal((await a.deliver()).state, "queued");
      assert.equal(await a.deliver(), undefined);
      assert.deepEqual(prompts, [
        {
          to: a.worker,
          text: `Check your Coordinator assignment. Attempt ${a.attemptId}.`,
        },
        {
          to: a.worker,
          text: `Check your Coordinator inbox for the reply on attempt ${a.attemptId}.`,
        },
      ]);
      a.store.acknowledge(a.worker, reply.messageId, "ack", "");
      assert.equal(
        db.one(
          "SELECT count(*) n FROM desktop_sends WHERE state='received' AND generation=1",
        ).n,
        2,
      );
      await publish();
      assert.equal(db.inbox(reviewer).length, 0);
      console.log({
        order,
        interrupt,
        initial,
        batch: first.count,
        visible: view.reports.length,
        tries: pending.tries,
        localReceipts: 2,
      });
    },
  );
}

// No application signal, IPC or graceful close. Only this child kills itself.
const writer = `
  import { Store } from "./dist/store.js";
  const [worker,id,now,mode]=process.argv.slice(1);
  const db=new Store(process.env.COORDINATOR_DB,()=>Number(now),"","existing");
  const args=[worker,Number(id),"completed","Late report",JSON.stringify([{path:"file.js",line:1}])];
  if(mode==="rollback") db.transaction(()=>{
    db.finishInTransaction(...args);
    process.kill(process.pid,"SIGKILL");
  });
  else {
    db.finish(...args);
    process.kill(process.pid,"SIGKILL");
  }
`;

export async function crashWriter(file, a, time, mode = "commit") {
  const child = spawn(
    process.execPath,
    [
      ...process.execArgv,
      "--input-type=module",
      "-e",
      writer,
      a.worker,
      String(a.attemptId),
      String(time),
      mode,
    ],
    {
      stdio: ["ignore", "ignore", "inherit"],
      env: { COORDINATOR_DB: file, TMPDIR: tmpdir(), NODE_ENV: "test" },
      timeout: 15000,
    },
  );
  const [code, signal] = await once(child, "exit");
  const exited = performance.now();
  assert.equal(code, null);
  assert.equal(signal, "SIGKILL");

  return exited;
}

// Optional hint source. Startup can throw or emit an error after returning.
export function observe(dir, hint, failed, open = watch) {
  let handle;
  const fail = (error) => {
    handle?.close();
    failed(error.code);
  };
  try {
    handle = open(dir, hint);
    handle.on("error", fail);
  } catch (error) {
    fail(error);
  }
  return () => handle?.close();
}

async function missed(mode) {
  await fixture(
    1,
    async ({
      clock,
      file,
      db,
      reviewer,
      worker,
      grant,
      route,
      access,
      events,
      publish,
    }) => {
      const a = await worker(false);
      let timer,
        state,
        checks = 0,
        firstDelivery;
      const follow = followReview(
        {
          async reconcile() {
            checks++;
            await publish();
            if (events.length) firstDelivery ??= performance.now();
            return route.inspect(grant.expires - clock.now);
          },
        },
        (s) => {
          state = s;
        },
        {
          setTimeout(fn, ms) {
            timer = { fn, at: clock.now + ms };
            return timer;
          },
          clearTimeout() {
            timer = undefined;
          },
        },
      );
      const advance = async (time) => {
        while (timer && timer.at <= time) {
          clock.now = timer.at;
          await timer.fn();
        }
        clock.now = time;
      };
      await follow.signal();
      assert.equal(timer.at, start + 30000);
      await advance(start + 35000);
      assert.equal(checks, 2);
      assert.equal(state.step, "inspect missing report");
      assert.equal(timer.at, start + 60000);
      let wal = 0,
        main = 0,
        pending = Promise.resolve();
      const close = observe(
        tmpdir(),
        (_event, name) => {
          if (name === "board.sqlite") main++;
          if (name !== "board.sqlite-wal") return;
          wal++;
          if (mode === "watch" || mode === "rollback")
            pending = pending.then(() => follow.signal());
        },
        (code) => console.log({ watchError: code }),
      );
      let exited;
      try {
        exited = await crashWriter(file, a, clock.now, mode);
        // Exit is measured by the observer. Never use it to signal the listener.
        await sleep(budget);
      } finally {
        close();
        await pending;
      }
      await advance(start + 35000 + budget);
      const atBound = state.step;
      const recorded = db.inbox(reviewer);
      assert.equal(recorded.length, mode === "rollback" ? 0 : 1);
      const sent = events.length;
      const delay =
        firstDelivery === undefined ? null : Math.round(firstDelivery - exited);
      const observed = { mode, wal, main, checks, atBound, sent, delay };
      if (mode === "watch" && sent) {
        assert(firstDelivery <= exited + budget);
        assert.equal(sent, 1);
        assert.equal(atBound, "review");
        assert.equal(timer.at, start + 35000 + 120000);
      } else {
        assert.equal(sent, 0);
        assert.equal(atBound, "inspect missing report");
        assert.equal(state.inbox.length, 0);
        assert.equal(timer.at, start + 60000);
        if (mode === "silent" || mode === "expiry") assert.equal(checks, 2);
      }
      if (recorded.length) {
        const msg = recorded[0];
        assert.equal(msg.created_at, start + 35000);
        assert.equal(msg.kind, "completed");
        const d = db.one(
          "SELECT state,tries FROM deliveries WHERE message_id=?",
          msg.id,
        );
        assert.equal(d.tries, sent);
        assert.equal(d.state, sent ? "awaiting_ack" : "pending");
        if (mode === "expiry") {
          await advance(grant.expires - 1);
          assert.equal(checks, 5);
          assert.equal(state.inbox[0].tries, 3);
          await advance(grant.expires);
          assert.equal(checks, 6);
          assert.equal(state.step, "pair");
          assert.equal(state.inbox[0].id, msg.id);
          assert.equal(events.length, 3);
          assert.equal(timer, undefined);
          assert.throws(() => route.read(reviewer, access), /suspended/);
          observed.expiry = state.step;
          follow.stop();
          console.log(observed);
          return;
        }
        // Only after the observation window, check explicit reconciliation and duplicates.
        await follow.signal();
        await follow.signal();
        assert.equal(events.length, 1);
        assert.deepEqual(
          route.read(reviewer, access).reports.map((m) => m.id),
          [msg.id],
        );
        route.decide(reviewer, {
          ...access,
          messageId: msg.id,
          decision: "accept",
        });
        await follow.signal();
        assert.equal(events.length, 1);
        assert.equal(db.inbox(reviewer).length, 0);
      } else {
        await follow.signal();
        assert.equal(events.length, 0);
        assert.equal(
          db.one("SELECT state FROM tasks WHERE attempt_id=?", a.attemptId)
            .state,
          "running",
        );
      }
      follow.stop();
      console.log(observed);
    },
  );
}
if (import.meta.main) {
  await blocked("alone");
  await blocked("blocker-first");
  await blocked("report-first");
  await blocked("blocker-first", true);
  await missed("silent");
  await missed("rollback");
  for (let i = 0; i < 3; i++) await missed("watch");
  await missed("expiry");
}
