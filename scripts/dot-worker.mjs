// Stage 15B.3. Use in a dedicated replay process only. The scripted
// transport is mandatory, including when the operator has provider access.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { z } from "zod";
import { runOne } from "../dist/acp-driver.js";
import { openCode } from "../dist/opencode.js";
import { response } from "./acp-fixture.mjs";

export function checkedReservation(pilot, reserve, turn, charge) {
  return pilot.db.transaction(() => {
    const grant = pilot.runs.providerStatus(pilot.reviewer);
    if (grant?.unconfirmed !== 0)
      throw Error("Inspect the outstanding send before dispatch.");
    return reserve(turn, charge);
  });
}

export async function runDotWorker(pilot, signal, record, queueMs = 0) {
  const { db, reviewer, runs, requestId } = pilot;
  const previous = process.env.COORDINATOR_DB;
  const status = () => runs.status(reviewer, requestId);
  assert.equal(status().state, "queued");
  let calls = 0,
    worker,
    exited = false;
  const transport = async (_url, { body }) => {
    const request = z
      .object({
        model: z.literal("MiniMax-M3.1-Flash"),
        output_config: z.object({ effort: z.literal("medium") }),
        tools: z.array(z.object({ name: z.string() })),
      })
      .parse(JSON.parse(body));
    assert.deepEqual(request.tools.map((t) => t.name).sort(), [
      "coordinator_complete_task",
      "coordinator_fail_task",
      "coordinator_report_blocker",
      "coordinator_update_progress",
    ]);
    if (++calls === 1) {
      assert(body.includes("Sum 4, 6 and 8"));
      record("Worker claimed. Scripted request 1");
      return response(1, request.model, {
        name: "coordinator_complete_task",
        input: { summary: "18", evidence: "4+6+8" },
      });
    }
    assert.equal(calls, 2);
    assert(body.includes("messageId"));
    assert.equal(status().receipt?.kind, "completed");
    assert.equal(status().state, "busy");
    assert.equal(pilot.reconcile(), undefined);
    record("Report committed while OpenCode is busy. Scripted request 2");
    return response(2, request.model, null);
  };
  // Separate the two dot turns without holding an open model exchange.
  await delay(queueMs, undefined, { signal });
  const bounded = AbortSignal.any([signal, AbortSignal.timeout(12_000)]);
  process.env.COORDINATOR_DB = db.db.location();
  try {
    const took = await runOne(
      runs,
      reviewer,
      async (job, activity, canSend, reserve) => {
        assert.equal(job.runId, requestId);
        const agent = await openCode(job, activity, {
          key: randomUUID(),
          transport,
          canSend,
          reserve: (turn, charge) =>
            checkedReservation(pilot, reserve, turn, charge),
        });
        worker = job;
        return {
          ...agent,
          async close() {
            await agent.close();
            exited = true;
            record("OpenCode exited");
          },
        };
      },
      bounded,
    );
    bounded.throwIfAborted();
    assert(took && exited && worker);
    const run = status();
    assert.equal(run.state, "finished");
    assert.equal(run.turns.length, 1);
    assert.equal(run.receipt?.kind, "completed");
    assert.equal(run.provider.unconfirmed, 0);
    assert.equal(calls, 2);
    assert.equal(db.one("SELECT count(*) n FROM acp_runs").n, 1);
    assert.equal(
      db.one(
        "SELECT count(*) n FROM events WHERE kind='claimed' AND attempt_id=?",
        run.attemptId,
      ).n,
      1,
    );
    assert.equal(
      db.one(
        "SELECT count(*) n FROM messages WHERE attempt_id=?",
        run.attemptId,
      ).n,
      1,
    );
    assert.throws(() =>
      db.finish(
        runs.identity(worker),
        run.attemptId,
        "completed",
        "late",
        "late",
      ),
    );
    assert.deepEqual(pilot.inspect(requestId), [
      { label: "A", answer: "18", expression: "4+6+8", decision: null },
    ]);
    record("Verified one launch, claim and report. Late completion denied");
    const event = pilot.reconcile();
    assert(event);
    return event;
  } finally {
    if (previous === undefined) delete process.env.COORDINATOR_DB;
    else process.env.COORDINATOR_DB = previous;
  }
}

// Standalone offline control. The dot and notifications are scripted here.
if (import.meta.main) {
  const { handoff } = await import("./dot-handoff.mjs");
  const pilot = handoff(Date.now, "local");
  try {
    const session = randomUUID();
    const { queue, dot, requestId } = pilot;
    const { proof, challenge } = dot.pair(session, queue);
    pilot.approve(challenge);
    pilot.submit(requestId);
    const launch = { queue, proof, ...pilot.launchEvent() };
    assert.equal(dot.launch(session, launch).state, "queued");
    assert.equal(dot.launch(session, launch).state, "queued");
    const notice = await runDotWorker(
      pilot,
      new AbortController().signal,
      console.log,
    );
    const scope = { queue, proof, ...notice };
    assert.throws(() => dot.read(session, launch));
    const { reports } = dot.read(session, scope);
    assert.equal(reports.length, 1);
    assert.equal(Number(reports[0].answer), 4 + 6 + 8);
    dot.decide(session, {
      ...scope,
      messageId: reports[0].id,
      decision: "accept",
    });
    assert.equal(pilot.inspect(requestId)[0].decision, "accept");
    console.log("Verified the scripted review. No real model or dot calls.");
  } finally {
    pilot.close();
  }
}
