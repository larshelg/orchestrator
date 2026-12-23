// Opt-in child of a trusted host. Only the host handles subscriber identity,
// operator confirmation and private proof delivery. No public control socket.
import { mkdirSync, realpathSync, rmdirSync, statSync } from "node:fs";
import { isAbsolute, join } from "node:path";
import { z } from "zod";
import { reviewListener } from "../dist/dot-events.js";
import { pollDesktop } from "../dist/desktop-delivery.js";
import { RequestBoard } from "../dist/dot-requests.js";
import { checkRelease, releaseFiles } from "../dist/release.js";
import { installedBuild, projectPin } from "../dist/runtime.js";
import { followReview, reviewRoute } from "./dot-recovery.mjs";
import { rpc } from "./dot-rpc.mjs";

const {
  COORDINATOR_BUILD: build,
  COORDINATOR_DB: path,
  COORDINATOR_PROJECT_ROOT: root,
} = process.env;
// Skybridge excludes loopback callbacks in production. Verify the installed
// marker and pin independently of its environment-specific preview label.
const loaded = installedBuild();
const privateDesktop = process.argv[2] === "--private-desktop";
function current() {
  return (
    !!build &&
    loaded === build &&
    installedBuild() === build &&
    projectPin() === build
  );
}
const target = z.strictObject({
  worker: z.uuid(),
  attempt: z.int().positive(),
});
const start = z.strictObject({
  mode: z.literal("verified-subject"),
  subject: z.string().trim().min(1),
  callback: z
    .url()
    .refine((value) => /^http:\/\/127\.0\.0\.1:\d+\//.test(value)),
  reviewer: z.uuid(),
  id: z.uuid(),
  replyTo: target.optional(),
  assignment: target.optional(),
});
// An explicit host opt-in keeps the offline listener loopback-only.
const privateStart = start.omit({ callback: true }).extend({
  mode: z.literal("private-desktop"),
  assignment: target,
});
function privateCallback(raw) {
  const url = URL.parse(raw);
  return Boolean(
    url &&
      url.protocol === "https:" &&
      !url.port &&
      !url.username &&
      !url.password &&
      !url.hash &&
      /^(?:[a-z0-9-]+\.)*(?:chatgpt|openai)\.com$/.test(url.hostname),
  );
}

function open() {
  if (
    process.env.NODE_ENV !== (privateDesktop ? "production" : "test") ||
    !process.send ||
    !current() ||
    !root ||
    !path ||
    !isAbsolute(path)
  )
    throw Error("Expected a pinned foreground host and existing board.");
  const dir = import.meta.dirname;
  if (
    import.meta.filename !== join(dir, "review.mjs") ||
    dir !== realpathSync(join(root, ".coordinator", "releases", build)) ||
    !releaseFiles(dir).includes("review.mjs")
  )
    throw Error("Wrong release.");
  checkRelease(dir, build);
  const board = realpathSync.native(path);
  const file = statSync(board);
  if (!file.isFile() || file.nlink !== 1) throw Error("Unsupported board.");
  // One active objective per disposable board. Hold through drain, including
  // callback verification and any in-flight delivery receipt.
  const lock = `${board}.review`;
  mkdirSync(lock, { mode: 0o700 });
  try {
    return {
      db: new RequestBoard(
        board,
        "existing",
        Date.now,
        process.env.COORDINATOR_WORKSPACE_ROOT,
      ),
      lock,
    };
  } catch (error) {
    rmdirSync(lock);
    throw error;
  }
}

function run({ db, lock }) {
  let scope,
    pair,
    grant,
    listener,
    follow,
    state,
    stopping = false;
  const pending = new Set();
  function track(work) {
    pending.add(work);
    return work.finally(() => pending.delete(work));
  }
  async function stop() {
    if (stopping) return;
    stopping = true;
    follow?.stop();
    listener?.close();
    await Promise.allSettled(pending);
    db.db.close();
    rmdirSync(lock);
    if (process.connected) process.disconnect();
  }
  async function handle(msg) {
    if (!current()) throw Error("Stale build.");
    if (!pair) {
      scope = (privateDesktop ? privateStart : start).parse(msg);
      if (
        (scope.replyTo || scope.assignment) &&
        !isAbsolute(process.env.COORDINATOR_WORKSPACE_ROOT ?? "")
      )
        throw Error("Desktop replies require an absolute workspace root.");
      if (scope.assignment) {
        const { worker, attempt } = scope.assignment;
        if (
          (scope.replyTo &&
            (scope.replyTo.worker !== worker ||
              scope.replyTo.attempt !== attempt)) ||
          !db.one(
            `SELECT 1 FROM dot_requests r JOIN tasks t ON t.objective_id=r.task
                  JOIN attempts a ON a.id=t.attempt_id
                  WHERE r.id=? AND t.reviewer=r.reviewer AND t.reviewer=? AND a.worker=? AND a.id=?`,
            scope.id,
            scope.reviewer,
            worker,
            attempt,
          )
        )
          throw Error("Check Desktop assignment.");
      }
      pair = db.pairReviewer(scope.id, scope.reviewer);
      return { build, challenge: pair.challenge };
    }
    if (!listener) {
      grant = pair.confirm(msg.operator, msg.challenge);
      const { subject, callback } = scope;
      const filter = { queue: grant.queue, challenge: pair.challenge };
      listener = reviewListener(
        {
          subject,
          callback: privateDesktop ? privateCallback : callback,
          ...filter,
        },
        reviewRoute(grant, current, scope.replyTo),
      );
      follow = followReview(
        { db, reconcile: () => track(listener.reconcile()) },
        (next) => {
          state = next;
        },
      );
      await follow.signal();
      return { filter, proof: pair.proof };
    }
    if (msg.op === "health")
      return {
        build,
        step: state.step,
        ...(state.observation && { observation: state.observation }),
        ...(state.overdue?.length && { overdue: state.overdue }),
      };
    if (msg.op === "assignment" && scope.assignment && listener.subscribed()) {
      return pollDesktop(db, {
        ...scope.assignment,
        reviewer: scope.reviewer,
        reply: false,
        expiresAt: grant.expires,
      });
    }
    if (msg.op === "signal") {
      await follow.signal();
      return state;
    }
    const { method, params, authInfo } = msg;
    if (authInfo?.extra?.subject !== scope.subject)
      throw Error("Subscriber required.");
    if (privateDesktop && method === "tools/call") {
      // The hosted session is verified independently from the board UUID.
      if (params?._meta?.["openai/session"] !== scope.subject)
        throw Error("Wrong paired session.");
      params._meta["openai/session"] = scope.reviewer;
    }
    try {
      return await rpc(listener.app, method, params, authInfo);
    } finally {
      // A committed operation may lose its response.
      if (
        !stopping &&
        ["tools/call", "events/subscribe", "events/unsubscribe"].includes(
          method,
        )
      )
        await follow.signal();
    }
  }
  for (const event of ["disconnect", "SIGINT", "SIGTERM"])
    process.on(event, stop);
  process.on("message", (msg) => {
    if (stopping) return;
    const { seq, ...request } = msg ?? {};
    const reply = (body) => {
      if (!stopping && process.connected) process.send({ seq, ...body });
    };
    track(handle(request)).then(
      (result) => reply({ result }),
      () => {
        reply({ error: "Review unavailable." });
        if (!listener || !current()) void stop();
      },
    );
  });
}
try {
  run(open());
} catch {
  console.error(
    "Review unavailable. Check the host, release, board and sender.",
  );
  if (process.connected) process.disconnect();
  process.exitCode = 1;
}
