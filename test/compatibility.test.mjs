import assert from "node:assert/strict";
import { test } from "node:test";
import { randomUUID } from "node:crypto";
import { execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import {
  mkdtempSync,
  realpathSync,
  readFileSync,
  writeFileSync,
  mkdirSync,
  rmSync,
  cpSync,
} from "node:fs";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { setTimeout as delay } from "node:timers/promises";
import { build } from "esbuild";
import { connect } from "../scripts/acp-fixture.mjs";
import {
  activate,
  install,
  digest,
  releaseDir,
} from "../scripts/installation.mjs";

// Compile only this test's registration into the two isolated entry points.
async function extension(outdir) {
  cpSync("dist", outdir, { recursive: true });
  const registration = readFileSync("dist/acp-registry.js", "utf8");
  const contents =
    'import {example} from "../scripts/acp-example/adapter.mjs";\n' +
    registration.replace("registry([", "registry([example,");
  assert.notEqual(contents.indexOf("[example,"), -1);
  // Include every release marker and the Node require shim that follows them.
  const banner = readFileSync("dist/acp.mjs", "utf8").match(
    /^(?:\/\/ Coordinator [^\n]+\n)+import \{createRequire[^\n]+/,
  );
  assert(banner, "Missing Node bundle header");
  await build({
    entryPoints: { desktop: "dist/__entry.js", acp: "dist/acp.js" },
    outdir,
    outExtension: { ".js": ".mjs" },
    platform: "node",
    format: "esm",
    target: "node24",
    external: ["vite"],
    bundle: true,
    banner: { js: banner[0] },
    define: {
      EXAMPLE_AGENT: JSON.stringify(resolve("scripts/acp-example/agent.mjs")),
    },
    plugins: [
      {
        name: "example",
        setup(api) {
          api.onLoad({ filter: /\/acp-registry\.js$/ }, () => ({
            contents,
            resolveDir: resolve("dist"),
          }));
        },
      },
    ],
  });
  writeFileSync(join(outdir, "build-id.txt"), digest(outdir));
}

test("registration alone extends the installed reviewer, runner and scoped server", {
  timeout: 45000,
}, async (t) => {
  const project = realpathSync(mkdtempSync(join(tmpdir(), "coord-compat-")));
  const source = join(project, "source"),
    board = join(project, "board.sqlite"),
    reviewer = randomUUID(),
    clients = [];
  let child, exit;
  t.after(async () => {
    if (child?.exitCode === null) {
      child.kill();
      await exit;
    }
    await Promise.all(clients.map((c) => c.close()));
    rmSync(project, { recursive: true, force: true });
  });
  const out = join(project, "candidate");
  await extension(out);
  const build = install(out, project);
  activate(build, process.execPath, project);
  const dir = releaseDir(build, project),
    runner = join(dir, "acp.mjs");
  mkdirSync(source);
  const git = (...args) =>
    execFileSync(
      "git",
      [
        "-C",
        source,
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
  git("init", "-q");
  writeFileSync(join(source, "value.txt"), "41");
  git("add", "value.txt");
  git("commit", "-qm", "base");
  const workspace = { base: git("rev-parse", "HEAD"), paths: ["value.txt"] };
  const call = await connect(clients, board, reviewer, source, {
    build,
    project,
    server: join(dir, "desktop.mjs"),
  });
  await call("register_session", { label: "Reviewer" });
  assert.equal((await call("get_server_info")).loadedBuild, build);
  const harness = "example",
    model = "fixture-only",
    effort = "low";
  const opts = {
    cwd: project,
    env: {
      NODE_ENV: "production",
      COORDINATOR_PROJECT_ROOT: project,
      COORDINATOR_DB: board,
      COORDINATOR_BUILD: build,
      COORDINATOR_WORKSPACE_ROOT: source,
      COORDINATOR_HARNESS: harness,
    },
  };
  const control = (action, input) =>
    execFileSync(process.execPath, [runner, action, reviewer], {
      ...opts,
      input: JSON.stringify(input),
    });
  control("enable");
  for (const title of ["Increment", "Drift", "Hold"]) {
    const { taskId } = await call("create_task", {
      title,
      criteria: "Use only the approved tools.",
    });
    const requestId = randomUUID(),
      managed = title === "Increment";
    const request = {
      harness,
      model,
      effort,
      requestId,
      taskId,
      ...(managed ? { workspace } : {}),
    };
    await assert.rejects(call("launch_worker", request), /grant/);
    control("grant-turns", {
      taskId,
      requestId,
      model,
      effort,
      data: managed ? workspace : "text",
      turns: 1,
      expiresAt: Date.now() + 60000,
    });
    await assert.rejects(
      call("launch_worker", { ...request, harness: "antigravity" }),
    );
    const run = await call("launch_worker", request);
    const status = () =>
      call("get_worker_status", { runId: requestId, harness });
    assert.equal(run.route.billing, "local");
    assert.deepEqual(await call("launch_worker", request), run);
    child = spawn(process.execPath, [runner, "start", reviewer, "--once"], {
      ...opts,
      stdio: ["ignore", "ignore", "inherit"],
    });
    exit = once(child, "exit");
    if (title === "Hold") {
      const deadline = Date.now() + 10000;
      while ((await status()).lastActivity !== "pending") {
        assert(Date.now() < deadline && child.exitCode === null);
        await delay(35);
      }
      await call("stop_worker", { runId: requestId });
    }
    assert.equal((await exit)[0], 0);
    const s = await status();
    assert.equal(s.observedEffort, effort);
    assert.equal(s.observedModel, model);
    assert.equal(s.turns.length, 1);
    assert.equal(s.turns[0].tokens, null);
    assert.equal(s.subscription.remainingTurns, 0);
    if (managed) {
      const attemptId = s.attemptId;
      assert.equal(s.state, "finished");
      const patch = await call("inspect_workspace", {
        attemptId,
        includeContents: true,
      });
      assert.equal(patch.changes[0].content, "42");
      assert.equal(readFileSync(join(source, "value.txt"), "utf8"), "41");
      const review = {
        messageId: s.receipt.messageId,
        decision: "accept",
        note: "Verified the file.",
      };
      await call("review_result", review);
      await call("review_result", review);
      assert.equal(
        (await call("launch_worker", request)).receipt.decision,
        "accept",
      );
      await call("cleanup_workspace", { attemptId, writersStopped: true });
    } else {
      assert.equal(s.receipt, null);
      assert.equal(
        s.closeReason,
        title === "Hold" ? "cancelled" : "disconnected",
      );
    }
  }
  control("disable");
  assert.equal(git("status", "--porcelain"), "");
  assert.equal(
    git("worktree", "list", "--porcelain").split("worktree ").length,
    2,
  );
});
