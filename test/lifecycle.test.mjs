import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import {
  existsSync,
  copyFileSync,
  renameSync,
  linkSync,
  rmdirSync,
  symlinkSync,
  unlinkSync,
} from "node:fs";
import { request } from "node:http";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { test } from "node:test";
import { integrity } from "../scripts/concurrency/fixture.mjs";
import { hours } from "../scripts/hours-fixture.mjs";
import {
  grant,
  request as direct,
} from "../scripts/implementation-channel.mjs";
import { backup } from "node:sqlite";
import { build, managed, protocol } from "../scripts/lifecycle-client.mjs";
import { fixture } from "../scripts/research-fixture.mjs";

const unavailable = { state: "unavailable" },
  submitted = { state: "submitted" };
const options = { timeout: 20000 };

function setup(t) {
  const children = [];
  t.after(async () => {
    for (const { child, exited } of children) {
      if (child.exitCode === null && child.signalCode === null)
        child.kill("SIGKILL");
      await exited;
    }
  });
  const f = fixture(t);
  const { root, scope, objective } = hours(f.dir);
  const db = f.open(root);
  db.register(f.reviewer, undefined, "Reviewer");
  const key = randomUUID();
  grant(db, f.reviewer, key, scope);
  const envelope = { version: 1, kind: "implementation", id: randomUUID() };
  const submit = { ...envelope, op: "submit", ...scope, objective };
  const status = { ...envelope, op: "status" };
  const directory = `${f.path}.d`,
    endpoint = `${directory}/s`;
  const ask = (input) => managed(endpoint, key, input);
  const saved = () =>
    db.one("SELECT request FROM implementation_grant").request;

  async function start(
    path = f.path,
    args = ["scripts/lifecycle-service.mjs"],
  ) {
    const child = spawn(process.execPath, args, {
      env: { PATH: process.env.PATH, COORDINATOR_DB: path },
    });
    const exited = once(child, "close");
    children.push({ child, exited });
    let error = "";
    child.stderr.on("data", (chunk) => {
      error += chunk;
    });
    const lines = createInterface({ input: child.stdout })[
      Symbol.asyncIterator
    ]();
    const next = async () => (await lines.next()).value;
    const ready = await next();
    if (!ready) {
      assert.deepEqual(await exited, [1, null]);
      assert.match(error, /Owner present|unavailable/);
      return null;
    }
    assert.equal(ready, endpoint);
    return { child, exited, next };
  }
  async function stop(owner) {
    owner.child.kill("SIGINT");
    assert.equal(await owner.next(), "draining");
    assert.deepEqual(await owner.exited, [0, null]);
    assert(!existsSync(directory));
    integrity(db);
  }
  return {
    ...f,
    db,
    key,
    submit,
    status,
    ask,
    saved,
    start,
    stop,
    directory,
    endpoint,
  };
}

test(
  "a simultaneous alias start has one winner and reconnect keeps the same board",
  options,
  async (t) => {
    const f = setup(t);
    const alias = join(f.dir, "alias"),
      folder = join(f.dir, "folder");
    symlinkSync(f.path, alias);
    symlinkSync(f.dir, folder);
    const owners = await Promise.all([f.start(), f.start(alias)]);
    const winners = owners.filter(Boolean);
    assert.equal(winners.length, 1);
    const [owner] = winners;
    assert.equal(await f.start(join(folder, "board.sqlite")), null);
    assert.equal(await f.start(), null);
    const link = join(f.dir, "link");
    linkSync(f.path, link);
    assert.equal(await f.start(link), null);
    assert.deepEqual(await f.ask(f.submit), unavailable);
    unlinkSync(link);
    assert.deepEqual(
      await f.ask({ ...f.submit, objective: "a".repeat(17000) }),
      unavailable,
    );
    assert.deepEqual(
      await managed(f.endpoint, randomUUID(), f.submit),
      unavailable,
    );
    assert.equal(f.saved(), null);
    assert.deepEqual(await f.ask(f.submit), submitted);
    // The client closes each connection. The direct pilot remains the reference.
    assert.deepEqual(await f.ask(f.status), submitted);
    assert.deepEqual(
      await f.ask({ ...f.submit, objective: "changed" }),
      unavailable,
    );
    assert.equal(f.saved(), f.submit.id);
    await f.stop(owner);
    assert.deepEqual(await f.ask(f.status), unavailable);
    assert.deepEqual(direct(f.path, f.key, f.status), submitted);
    const fresh = await f.start(alias);
    assert.deepEqual(await f.ask(f.status), submitted);
    await f.stop(fresh);
  },
);

// Expect/continue gives a real admission barrier without sleeping in the
// server. Leave the request body outstanding until shutdown has started.
async function admitted(f) {
  const req = request({
    socketPath: f.endpoint,
    method: "POST",
    agent: false,
    headers: {
      authorization: f.key,
      expect: "100-continue",
      "x-coordinator-pilot": protocol,
    },
  });
  const ready = once(req, "continue");
  req.flushHeaders();
  await ready;
  return req;
}

test(
  "drain stops admission, keeps ownership and finishes an admitted submission",
  options,
  async (t) => {
    const f = setup(t),
      owner = await f.start();
    const req = await admitted(f);
    const response = once(req, "response");
    owner.child.kill("SIGTERM");
    assert.equal(await owner.next(), "draining");
    assert(existsSync(f.directory));
    assert.deepEqual(await f.ask(f.submit), unavailable);
    assert.equal(f.saved(), null);
    assert.equal(await f.start(), null);
    req.end(JSON.stringify(f.submit));
    const [res] = await response;
    let body = "";
    for await (const chunk of res) body += chunk;
    assert.deepEqual(JSON.parse(body), submitted);
    assert.deepEqual(await owner.exited, [0, null]);
    assert.equal(f.saved(), f.submit.id);
    assert(!existsSync(f.directory));
    integrity(f.db);
  },
);

test(
  "abandoned uploads do not pin the owner or commit partial requests",
  options,
  async (t) => {
    const f = setup(t),
      owner = await f.start();
    const req = await admitted(f);
    const closed = once(req, "close").catch((error) => error.code);
    req.write("{");
    req.destroy();
    await closed;
    assert.equal(f.saved(), null);
    assert.deepEqual(await f.ask(f.submit), submitted);
    await f.stop(owner);
  },
);

test(
  "a stalled client cannot hold drain open indefinitely",
  options,
  async (t) => {
    const f = setup(t),
      owner = await f.start();
    const req = await admitted(f);
    const closed = once(req, "close").catch((error) => error.code);
    req.write("{");
    owner.child.kill("SIGTERM");
    assert.equal(await owner.next(), "draining");
    await closed;
    assert.deepEqual(await owner.exited, [0, null]);
    assert.equal(f.saved(), null);
    assert(!existsSync(f.directory));
    integrity(f.db);
  },
);

test(
  "startup requires an existing pilot grant and releases its own failed reservation",
  options,
  async (t) => {
    const f = setup(t);
    const missing = join(f.dir, "missing");
    assert.equal(await f.start(missing), null);
    assert(!existsSync(missing));
    f.db.run("DELETE FROM implementation_grant");
    assert.equal(await f.start(), null);
    assert(!existsSync(f.directory));
    integrity(f.db);
  },
);

for (const cut of ["before", "after"]) {
  test(
    `interruption ${cut} submission commit holds ownership and never falls back`,
    options,
    async (t) => {
      const f = setup(t);
      // Only the fixture installs the kill point. The pilot UPDATE autocommits
      // before the status read. Exercise both sides of that exact boundary.
      const owner = await f.start(f.path, [
        "--input-type=module",
        "-e",
        `
      import {serve} from "./scripts/lifecycle-service.mjs";
      import {handle} from "./scripts/implementation-channel.mjs";
      import {installFault} from "./scripts/concurrency/faults.mjs";
      await serve(process.env.COORDINATOR_DB,(db,key,input)=>{
        if(process.argv[1]==="before"){
          db.db.function("interrupt",()=>process.kill(process.pid,"SIGKILL"));
          db.db.exec("CREATE TEMP TRIGGER interrupt_submit AFTER UPDATE OF request ON implementation_grant BEGIN SELECT interrupt(); END");
        } else installFault(db,{fault:"after"});
        return handle(db,key,input);
      });
    `,
        cut,
      ]);
      assert.deepEqual(await f.ask(f.submit), unavailable);
      assert.deepEqual(await owner.exited, [null, "SIGKILL"]);
      const expected = cut === "before" ? null : f.submit.id;
      assert.equal(f.saved(), expected);
      assert(existsSync(f.directory));
      assert.equal(await f.start(), null);
      assert.deepEqual(await f.ask(f.status), unavailable);
      assert.deepEqual(await f.ask(f.submit), unavailable);
      assert.equal(f.saved(), expected);
      integrity(f.db);
      // The operator has witnessed this exact child's death and inspected its
      // only possible effect. No automatic removal on an unreachable listener.
      unlinkSync(f.endpoint);
      rmdirSync(f.directory);
      assert.deepEqual(await f.ask(f.submit), unavailable);
      assert.equal(f.saved(), expected);
      const fresh = await f.start();
      if (cut === "before") assert.deepEqual(await f.ask(f.submit), submitted);
      assert.deepEqual(await f.ask(f.status), submitted);
      await f.stop(fresh);
    },
  );
}

test(
  "9.8 health and admission reject incompatible clients and boards without migration",
  options,
  async (t) => {
    const f = setup(t),
      owner = await f.start();
    const health = { op: "health" };
    const version = () => f.db.one("PRAGMA data_version").data_version;
    const before = version();
    assert.deepEqual(await f.ask(health), {
      state: "ready",
      build,
      schema: 15,
    });
    assert.deepEqual(
      await managed(f.endpoint, randomUUID(), health),
      unavailable,
    );
    for (const advertised of [
      undefined,
      "1/000000000000/15",
      `1/${build}/13`,
    ]) {
      const headers = { authorization: f.key };
      if (advertised) headers["x-coordinator-pilot"] = advertised;
      const req = request({
        socketPath: f.endpoint,
        agent: false,
        method: "POST",
        headers,
      });
      const response = once(req, "response");
      req.end(JSON.stringify(f.submit));
      const [res] = await response;
      res.resume();
      assert.equal(res.statusCode, 503);
    }
    assert.equal(f.saved(), null);
    assert.equal(version(), before);
    f.db.db.exec("PRAGMA user_version=14");
    assert.deepEqual(await f.ask(health), unavailable);
    assert.deepEqual(await f.ask(f.status), unavailable);
    assert.deepEqual(await f.ask(f.submit), unavailable);
    assert.equal(f.db.one("PRAGMA user_version").user_version, 14);
    assert.equal(f.saved(), null);
    f.db.db.exec("PRAGMA user_version=15");
    await f.stop(owner);
    assert.deepEqual(await f.ask(health), unavailable);
  },
);

test(
  "9.8 drain and restore the WAL snapshot at the bound path before restart",
  options,
  async (t) => {
    const f = setup(t),
      owner = await f.start();
    assert.deepEqual(await f.ask(f.submit), submitted);
    const snapshot = join(f.dir, "snapshot.sqlite");
    await backup(f.db.db, snapshot);
    await f.stop(owner);
    // The grant is bound to the board's canonical path. A copy is not a second service.
    const staging = join(f.dir, "restore.sqlite");
    copyFileSync(snapshot, staging);
    assert.equal(await f.start(staging), null);
    f.db.db.close();
    try {
      for (const suffix of ["-wal", "-shm"])
        assert(!existsSync(f.path + suffix));
      renameSync(f.path, join(f.dir, "preserved.sqlite"));
      renameSync(staging, f.path);
    } finally {
      f.db.db.open();
    }
    const fresh = await f.start();
    assert.deepEqual(await f.ask({ op: "health" }), {
      state: "ready",
      build,
      schema: 15,
    });
    assert.deepEqual(await f.ask(f.status), submitted);
    assert.deepEqual(await f.ask(f.submit), submitted);
    assert.equal(f.saved(), f.submit.id);
    await f.stop(fresh);
  },
);
