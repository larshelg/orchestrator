// Offline delivery fixtures. Each run owns its board, clock and recording senders.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { existsSync, mkdirSync, mkdtempSync, rmSync, watch } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pollDesktop } from "../dist/desktop-delivery.js";
import { RequestBoard } from "../dist/dot-requests.js";
import { Store } from "../dist/store.js";
import { followReview, reviewRoute } from "./dot-recovery.mjs";

function pairReviewer(db, id, reviewer, operator, events) {
  const pair = db.pairReviewer(id, reviewer);
  const grant = pair.confirm(operator, pair.challenge);
  const route = reviewRoute(grant, () => true);
  const access = {
    queue: grant.queue,
    proof: pair.proof,
    reference: grant.reference,
  };
  const publish = () =>
    route.publish(async ({ id, reference }) => {
      assert.equal(reference, grant.reference);
      events.push(id);
      return true;
    });
  return { pair, grant, route, access, publish };
}

export async function fixture(workers, run) {
  const dir = mkdtempSync(join(tmpdir(), "coord-167-"));
  const file = join(dir, "board.sqlite");
  const root = join(dir, "repo");
  const previous = process.env.TMPDIR;
  process.env.TMPDIR = dir;
  const connections = [];
  const clock = { now: 1_800_000_000_000 };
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
      expiresAt: clock.now + 3600000,
      stopWhen: "Stop on uncertainty.",
    };
    db.register(owner, undefined, "Owner");
    db.approveRequest({ id, operator, owner, reviewer, requester, brief });
    db.requester(operator, requester)({ op: "submit", id, brief });
    const events = [],
      prompts = [];
    const send = async (to, text) => {
      prompts.push({ to, text });
    };
    const session = pairReviewer(db, id, reviewer, operator, events);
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
      ...session,
      operator,
      owner,
      reviewer,
      worker,
      events,
      prompts,
      send,
    });
    session.route.stop();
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

// Only the clock and sender are scripted. The candidate selects all deadlines.
export function host(f, { observe = false, afterPublish } = {}) {
  const { db, clock, grant, route } = f;
  let state,
    timer,
    checks = 0,
    sql = 0;
  const prepare = db.db.prepare.bind(db.db);
  db.db.prepare = (...args) => {
    sql++;
    return prepare(...args);
  };
  const follow = followReview(
    {
      // Keep the original lost-notification cases as negative controls.
      db: observe ? db : undefined,
      async reconcile() {
        checks++;
        await f.publish();
        afterPublish?.();
        return route.inspect(grant.expires - clock.now);
      },
    },
    (s) => {
      state = s;
    },
    {
      setTimeout(fn, ms) {
        assert(ms > 0 && !timer);
        timer = { fn, at: clock.now + ms };
        return timer;
      },
      clearTimeout() {
        timer = undefined;
      },
    },
  );
  return {
    ...follow,
    get checks() {
      return checks;
    },
    get due() {
      return timer?.at;
    },
    get state() {
      return state;
    },
    async advance(to) {
      assert(to >= clock.now);
      while (timer && timer.at <= to) {
        clock.now = timer.at;
        await timer.fn();
      }
      clock.now = to;
    },
    async quiet(ms) {
      const before = [checks, sql];
      assert(sql > 0);
      await this.advance(clock.now + ms);
      assert.deepEqual([checks, sql], before);
    },
  };
}

export async function restart(f, a) {
  // Only SQLite touches its sidecars. Keep the directory observer open.
  const wal = `${f.file}-wal`;
  assert(existsSync(wal));
  f.route.stop();
  a.store.db.close();
  f.db.db.close();
  assert(!existsSync(wal));
  const db = new RequestBoard(f.file, "existing", () => f.clock.now);
  try {
    const session = pairReviewer(db, f.id, f.reviewer, f.operator, f.events);
    assert.throws(
      () => session.route.read(f.reviewer, f.access),
      /Request unavailable/,
    );
    assert(existsSync(wal));
    return { ...f, db, ...session };
  } catch (error) {
    db.db.close();
    throw error;
  }
}
