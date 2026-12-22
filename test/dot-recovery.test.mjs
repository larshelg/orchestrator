import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { createServer } from "node:http";
import { test } from "node:test";
import { promisify } from "node:util";
import { z } from "zod";
import { handoff } from "../scripts/dot-handoff.mjs";
import {
  nextReview,
  publishReview,
  reviewRoute,
} from "../scripts/dot-recovery.mjs";

function fixture(t, mode = "reports") {
  let now = Date.now();
  const p = handoff(() => now, mode);
  t.after(() => p.close());
  const { dot, queue, requestId, db, reviewer } = p;
  const sid = randomUUID();
  const { challenge, proof } = dot.pair(sid, queue);
  p.approve(challenge);
  const objective = p.submit(requestId);
  assert.equal(p.submit(requestId), objective);
  if (mode === "reports") p.writeReports();
  now = Date.now();
  const link = { online: true, expires: now + 900000 };
  const route = reviewRoute(p, () => link.online && now < link.expires);
  const input = ({ reference }) => ({ queue, proof, reference });
  const notices = [];
  const send = async (notice) => {
    notices.push(notice);
    return true;
  };
  return {
    p,
    db,
    reviewer,
    sid,
    objective,
    route,
    link,
    notices,
    send,
    input,
    advance: (ms) => {
      now += ms;
    },
  };
}

test("a lost publisher reuses the accepted event ID until its receipt commits", async (t) => {
  const { p, db, reviewer, route, advance, input, sid } = fixture(t);
  const received = [];
  const server = createServer(async (req, res) => {
    let body = "";
    for await (const chunk of req) body += chunk;
    const event = z
      .object({
        eventId: z.literal(req.headers["webhook-id"]),
        name: z.literal("coordinator.attention_required"),
        data: z.strictObject({ reference: z.uuid() }),
      })
      .parse(JSON.parse(body));
    received.push(event);
    res.writeHead(202).end();
  });
  server.listen(0, "127.0.0.1");
  t.after(() => server.close());
  await once(server, "listening");
  const { reference } = p.reviewNotice();
  // Separate processes own the SQLite delivery lease. Only the test receiver
  // sees these synthetic webhooks. No subscription or credential is inherited.
  const run = async (point) =>
    promisify(execFile)(
      process.execPath,
      [
        "--input-type=module",
        "-e",
        `
    import {Store} from "./dist/store.js";
    import {publishReview} from "./scripts/dot-recovery.mjs";
    import {deliverEvent} from "skybridge/server";
    import {randomBytes} from "node:crypto";
    const [file,reviewer,time,url,reference,point]=process.argv.slice(1);
    const db=new Store(file,()=>Number(time),"","existing");
    const sub={id:"test",url,expiresAt:new Date(Date.now()+60000),secret:"whsec_"+randomBytes(32).toString("base64")};
    if(point==="unsent")process.kill(process.pid,"SIGKILL");
    const r=await publishReview(db,reviewer,()=>true,async id=>{
      const res=await deliverEvent(sub,{name:"coordinator.attention_required",id,data:{reference}});
      if(res.ok&&point==="accepted")process.kill(process.pid,"SIGKILL");
      return res.ok;
    });
    db.db.close();
    if(!r.sent)throw Error("No send");
  `,
        db.db.location(),
        reviewer,
        String(db.now()),
        `http://127.0.0.1:${server.address().port}`,
        reference,
        point,
      ],
      {
        env: { NODE_ENV: "test", SKYBRIDGE_TELEMETRY_DISABLED: "1" },
        timeout: 15000,
      },
    );
  await assert.rejects(run("unsent"), { signal: "SIGKILL" });
  assert.equal(received.length, 0);
  assert.equal(db.one("SELECT sum(tries) n FROM deliveries").n, 0);
  await assert.rejects(run("accepted"), { signal: "SIGKILL" });
  assert.equal(received.length, 1);
  assert.equal(route.next() - db.now(), 30000);
  advance(29999);
  assert(!(await route.publish(assert.fail)).sent);
  advance(1);
  await run("confirm");
  assert.equal(received.length, 2);
  assert.deepEqual(received[0], received[1]);
  assert.equal(route.next() - db.now(), 300000);
  advance(300000);
  await run("next");
  assert.notEqual(received[2].eventId, received[0].eventId);
  const auth = input(received[1].data);
  const [a, b] = route.read(sid, auth).reports;
  const accept = { ...auth, messageId: a.id, decision: "accept" };
  route.decide(sid, accept);
  // A duplicate wake and an older one both reconcile the outstanding row.
  for (const index of [2, 2, 0]) {
    const replay = input(received[index].data);
    assert.deepEqual(
      route.read(sid, replay).reports.map((r) => r.id),
      [b.id],
    );
    route.decide(sid, { ...accept, ...replay });
  }
  assert.throws(() => route.decide(sid, { ...accept, decision: "requeue" }));
  route.decide(sid, { ...auth, messageId: b.id, decision: "requeue" });
  assert.deepEqual(route.read(sid, input(received[0].data)).reports, []);
  assert.equal(route.next(), undefined);
  assert.equal(db.one("SELECT count(*) n FROM attempts").n, 3);
  assert.equal(
    db.one("SELECT count(*) n FROM events WHERE kind IN ('accept','requeue')")
      .n,
    2,
  );
});

test("competing sends coalesce and three failed deliveries stop for inspection", async (t) => {
  const { route, advance, db } = fixture(t);
  const first = Promise.withResolvers();
  const ids = [];
  const pending = route.publish(async ({ id }) => {
    ids.push(id);
    return first.promise;
  });
  assert(!(await route.publish(assert.fail)).sent);
  first.resolve(false);
  assert(!(await pending).sent);
  for (const ms of [120000, 300000]) {
    advance(ms);
    assert(
      !(
        await route.publish(async ({ id }) => {
          ids.push(id);
          return false;
        })
      ).sent,
    );
  }
  assert.equal(ids.length, 3);
  assert.equal(new Set(ids).size, 1);
  assert.equal(route.next(), undefined);
  assert.equal(
    db.one(
      "SELECT count(*) n FROM deliveries WHERE state='needs_attention' AND tries=3",
    ).n,
    2,
  );
  assert.equal(
    db.one("SELECT count(*) n FROM events WHERE kind='reminder_queued'").n,
    0,
  );
});

test("three accepted wakes without a decision leave visible work when the grant expires", async (t) => {
  const { db, reviewer, route, send, notices, advance, link } = fixture(t);
  for (const gap of [0, 120000, 300000]) {
    advance(gap);
    assert((await route.publish(send)).sent);
  }
  // The last grace period ends at minute 22, beyond the 15-minute pairing.
  // Keep the watch current so this check isolates reviewer expiry.
  link.expires = db.now() + 1200000;
  assert.equal(route.next() - db.now(), 900000);
  advance(900000);
  assert.equal(route.next(), undefined);
  assert(!(await route.publish(send)).sent);
  assert.equal(notices.length, 3);
  assert.equal(db.inbox(reviewer).length, 2);
  assert.equal(
    db.one(
      "SELECT count(*) n FROM deliveries WHERE state='awaiting_ack' AND tries=3",
    ).n,
    2,
  );
});

test("one event route wakes a stopped reviewer before and after its first decision", async (t) => {
  const {
    p,
    db,
    route,
    sid,
    notices,
    input,
    advance,
    send,
    objective,
    reviewer,
  } = fixture(t);
  const publish = () => route.publish(send);
  assert.equal((await publish()).count, 2);
  const auth = input(notices[0]);
  const read = () => route.read(sid, auth).reports;
  assert.equal(read().length, 2);
  advance(119999);
  assert(!(await publish()).sent);
  advance(1);
  assert.equal((await publish()).count, 2);
  const [a, b] = read();
  route.decide(sid, { ...auth, messageId: a.id, decision: "accept" });
  advance(299999);
  assert(!(await publish()).sent);
  advance(1);
  assert.equal((await publish()).count, 1);
  assert.deepEqual(
    read().map((r) => r.id),
    [b.id],
  );
  route.decide(sid, { ...auth, messageId: b.id, decision: "requeue" });
  assert.equal(new Set(notices.map((n) => n.id)).size, 3);
  assert.equal(route.next(), undefined);
  const correction = db.one(
    "SELECT id FROM tasks WHERE objective_id=? AND state='queued'",
    objective,
  );
  db.cancel(reviewer, correction.id);
  db.cancel(db.session(reviewer).owner, objective);
  assert.throws(read);
  route.stop();
  assert.equal(p.current(), false);
  assert.equal(
    db.one("SELECT count(*) n FROM deliveries WHERE state!='acknowledged'").n,
    0,
  );
  assert.equal(
    db.one("SELECT count(*) n FROM attempts WHERE ended_at IS NULL").n,
    0,
  );
  assert.equal(db.one("SELECT count(*) n FROM acp_sends").n, 0);
});

test("disconnect, expired watch, unsubscribe and reviewer revocation fence access independently", async (t) => {
  for (const interruption of [
    "offline",
    "expired",
    "unsubscribe",
    "revoke",
    "deadline",
  ]) {
    const { p, db, link, route, sid, send, notices, advance, input } =
      fixture(t);
    await route.publish(send);
    const auth = input(notices[0]);
    const [a] = route.read(sid, auth).reports;
    advance(120000);
    if (interruption === "offline") link.online = false;
    if (interruption === "expired") link.expires = db.now();
    if (interruption === "unsubscribe") route.stop();
    if (interruption === "revoke") p.revoke();
    if (interruption === "deadline") advance(900000);
    assert.throws(() => route.read(sid, auth));
    assert.throws(() =>
      route.decide(sid, { ...auth, messageId: a.id, decision: "accept" }),
    );
    assert(!(await route.publish(send)).sent);
    assert.equal(route.next(), undefined);
    assert.equal(db.one("SELECT sum(tries) n FROM deliveries").n, 2);
    link.online = true;
    link.expires = db.now() + 900000;
    assert.equal(
      (await route.publish(send)).sent,
      ["offline", "expired"].includes(interruption),
    );
    assert.throws(() => route.read(randomUUID(), auth));
  }
});

test("an uncertain send holds retries, and busy hints outlast the delivery lease", async (t) => {
  const { p, db, reviewer, route, sid, link, input, advance, send } = fixture(
    t,
    "local",
  );
  const auth = input(p.launchEvent());
  link.online = false;
  assert.throws(() => route.launch(sid, auth));
  link.online = true;
  link.expires = db.now();
  assert.throws(() => route.launch(sid, auth));
  link.expires = db.now() + 900000;
  const { runs } = p;
  route.launch(sid, auth);
  const job = runs.take(reviewer);
  db.claim(runs.identity(job, true), job.attemptId);
  runs.ready(job, "ses_recovery", job.model, "medium");
  const turn = runs.next(job);
  const confirm = runs.reserve(job, turn.request, {
    effort: "medium",
    inputBytes: 20,
    outputTokens: 10,
  });
  db.finish(runs.identity(job), job.attemptId, "completed", "18", "4+6+8");
  runs.endDelivery(job, "end_turn");
  runs.close(job, "end_turn");
  assert.equal(nextReview(db, reviewer), undefined);
  assert(!(await publishReview(db, reviewer, () => true, assert.fail)).sent);
  assert.throws(() => route.launch(sid, auth));
  assert.equal(db.one("SELECT tries FROM deliveries").tries, 0);
  assert.equal(db.one("SELECT count(*) n FROM acp_sends").n, 1);
  confirm(true);
  assert((await route.publish(send)).sent);
  db.hook(reviewer, "decision", "UserPromptSubmit");
  advance(120000);
  assert.equal(route.next() - db.now(), 480000);
  assert(!(await route.publish(send)).sent);
  db.hook(reviewer, "decision", "Stop");
  assert((await route.publish(send)).sent);
  route.stop();
  assert.throws(() => route.launch(sid, auth));
  assert.equal(db.one("SELECT count(*) n FROM acp_runs").n, 1);
  assert.equal(
    db.one("SELECT count(*) n FROM acp_sends WHERE responded IS NULL").n,
    0,
  );
});
