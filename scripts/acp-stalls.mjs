// Compare a clean SSE exchange with a clean HTTP EOF inside tool input.
// Live mode requires a fresh operator check of the matching account console.
import { strict as assert } from "node:assert";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { initAcp, models } from "../dist/acp-runs.js";
import { openAcp } from "../dist/acp-worker.js";
import { runOne } from "../dist/acp-driver.js";
import { openCodeAdapter, openCode } from "../dist/opencode.js";
import { fixtureApproval, response } from "./acp-fixture.mjs";
const live = process.argv[2] === "--subscription-auto-credits-verified-off";
assert.deepEqual(
  process.argv.slice(2),
  live ? ["--subscription-auto-credits-verified-off"] : [],
);
delete process.env.MINIMAX_API_KEY;
if (live)
  process.env.COORDINATOR_MINIMAX_CREDENTIAL_SOURCE = "opencode-subscription";
const model = models[1],
  effort = "medium",
  file = "value.json";
assert.equal(openCodeAdapter.probe().state, "available");
for (const mode of live
  ? ["subscription"]
  : ["fragmented", "truncated", "stop-header", "delayed"]) {
  const path = initAcp(),
    dir = dirname(path),
    root = join(dir, "source"),
    reviewer = randomUUID();
  process.env.COORDINATOR_DB = path;
  process.env.COORDINATOR_WORKSPACE_ROOT = root;
  const git = (...args) =>
    execFileSync(
      "git",
      [
        "-C",
        root,
        "-c",
        "core.hooksPath=/dev/null",
        "-c",
        "commit.gpgsign=false",
        "-c",
        "user.name=Fixture",
        "-c",
        "user.email=test@example.invalid",
        ...args,
      ],
      { encoding: "utf8" },
    ).trim();
  mkdirSync(root);
  const runs = openAcp(),
    db = runs.db;
  try {
    git("init", "-q");
    writeFileSync(join(root, file), "[5,8,14]");
    git("add", file);
    git("commit", "-qm", "base");
    db.register(reviewer, undefined, "Reviewer");
    runs.setEnabled(reviewer, true);
    const { taskId } = db.create(
      reviewer,
      "Sum a JSON list",
      "Read value.json once. Replace it with JSON containing total and count as numbers. Include the report with the patch, then stop.",
    );
    const workspace = { base: git("rev-parse", "HEAD"), paths: [file] };
    const request = {
      taskId,
      requestId: randomUUID(),
      model,
      effort,
      workspace,
    };
    runs.approve(
      reviewer,
      fixtureApproval([taskId], {
        model,
        efforts: [effort],
        data: workspace,
        requests: 3,
        outputTokens: 12288,
        inputBytes: 180000,
        expiresAt: Date.now() + 250000,
        ...(live ? { subscription: { automaticCredits: "verified-off" } } : {}),
      }),
    );
    const { runId, attemptId } = runs.launch(reviewer, request);
    const status = () => runs.status(reviewer, runId);
    let count = 0;
    const transport = async () => {
      const n = ++count;
      // A text response has no tool to justify a second request.
      if (mode === "stop-header") {
        const text = await response(n, "MiniMax-M3.1-Flash", null).text();
        return new Response(
          `${text.split("event: message_stop")[0]}event: message_stop\n`,
        );
      }
      const data = response(
        n,
        "MiniMax-M3.1-Flash",
        [
          {
            name: "coordinator_read_file",
            input: { path: file },
          },
          {
            name: "coordinator_submit_changes",
            input: {
              files: [{ path: file, content: '{"total":27,"count":3}' }],
              report: { summary: "27", evidence: "5+8+14" },
            },
          },
        ][n - 1],
      );
      if (n !== 2) return data;
      const stream = await data.text();
      const gap =
        11 * Math.ceil(stream.indexOf("event: content_block_delta") / 11);
      if (mode === "truncated")
        return new Response(
          stream.slice(0, stream.indexOf("event: content_block_delta")),
        );
      return new Response(
        new ReadableStream({
          async start(s) {
            for (let i = 0; i < stream.length; i += 11) {
              if (i === gap && mode === "delayed") await delay(1800);
              s.enqueue(Buffer.from(stream.slice(i, i + 11)));
              await delay(3);
            }
            s.close();
          },
        }),
      );
    };
    const create = live
      ? (await openCodeAdapter.prepare({ runs, reviewer })).create
      : async (job, activity, canSend, reserve) =>
          openCode(job, activity, {
            key: randomUUID(),
            canSend,
            reserve,
            transport,
          });
    const began = Date.now(),
      controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), live ? 210000 : 15000);
    let last;
    const observe = () => {
      const s = status();
      const summary = [
        s.state,
        s.lastActivity,
        s.receipt?.kind,
        s.closeReason,
        s.provider.remaining.requests,
        s.provider.unconfirmed,
        s.lastExchange,
        s.lastToolAt,
      ];
      if (last !== JSON.stringify(summary)) {
        last = JSON.stringify(summary);
        console.log(mode, Date.now() - began, last);
      }
    };
    const monitor = setInterval(observe, 100);
    try {
      await runOne(runs, reviewer, create, controller.signal, live);
    } finally {
      clearTimeout(timer);
      clearInterval(monitor);
    }
    observe();
    const s = status();
    assert.equal(s.turns.length, 1);
    assert.equal(s.observedEffort, effort);
    assert.equal(s.observedModel, model);
    assert.equal(git("status", "--porcelain"), "");
    assert.equal(runs.launch(reviewer, request).attemptId, attemptId);
    assert.equal(runs.take(reviewer, live), undefined);
    const sealed = db.one(
      "SELECT 1 FROM submissions WHERE attempt_id=? AND final=1",
      attemptId,
    );
    const cut = mode === "truncated" || mode === "stop-header";
    if (!live) {
      if (mode === "stop-header") assert.equal(s.lastToolAt, null);
      else assert(s.lastToolAt);
      assert.equal(s.lastExchange.streamStop, cut ? 0 : 1);
    }
    if (cut) {
      const expected = mode === "truncated" ? 2 : 1;
      assert.equal(
        count,
        expected,
        "no automatic retry after a truncated exchange",
      );
      assert.equal(s.provider.remaining.requests, 3 - expected);
      assert.equal(s.provider.unconfirmed, 0);
      assert.equal(s.receipt, null);
      assert(!sealed);
      const seen = db.inspectAttempt(reviewer, attemptId);
      db.recoverAttempt(reviewer, {
        attemptId,
        observedEventId: seen.observedEventId,
        workerStopped: true,
        inspection: "Local peer exited, scripted provider",
        partialWork: "No receipt or seal",
        sideEffects: "reconciled",
      });
    } else {
      assert(sealed);
      assert.equal(s.receipt?.kind, "completed");
      const w = db.workspaces.inspect(reviewer, attemptId, true);
      assert.equal(w.changes.length, 1);
      assert.deepEqual(JSON.parse(w.changes[0].content), {
        total: 27,
        count: 3,
      });
      assert.equal(
        readFileSync(join(w.directory, file), "utf8"),
        w.changes[0].content,
      );
      db.acknowledge(
        reviewer,
        s.receipt.messageId,
        "accept",
        "Verified 27 over three inputs.",
      );
      assert.equal(status().receipt.decision, "accept");
    }
    db.workspaces.cleanup(reviewer, { attemptId }, true);
    console.log(
      mode,
      "reservations",
      3 - s.provider.remaining.requests,
      "seal",
      !!sealed,
    );
  } finally {
    runs.setEnabled(reviewer, false);
    for (const w of db.all(
      "SELECT location FROM workspaces WHERE retired IS NULL",
    )) {
      if (
        w.location &&
        dirname(w.location) === dirname(dir) &&
        /^coordinator-ws-[a-zA-Z0-9]+$/.test(w.location.split("/").at(-1))
      )
        git("worktree", "remove", "--force", w.location);
    }
    db.db.close();
    rmSync(dir, { recursive: true, force: true });
  }
}
