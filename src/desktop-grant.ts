import { randomUUID } from "node:crypto";
import {
  existsSync,
  lstatSync,
  readFileSync,
  realpathSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { isAbsolute, join } from "node:path";
import { z } from "zod";
import { defaultPath } from "./database.js";
import { desktopWindowMs } from "./desktop-delivery.js";
import { desktopScope, desktopTrial } from "./desktop-trial.js";
import { requireDesktopReviewer } from "./dispatcher.js";
import { checkRelease } from "./release.js";
import { runtimeInfo } from "./runtime.js";
import { Store } from "./store.js";

// Like observer grants, one private sidecar per board and intended thread.
// No MCP operation creates a grant. Revocation invalidates open connections.
const permission = z.strictObject({
  generation: z.uuid(),
  build: z.string(),
  identity: z.string(),
  scope: desktopScope,
});
function file(board: string, reviewer: string) {
  return `${board}.delivery-${z.uuid().parse(reviewer)}`;
}
function identity(board: string) {
  const s = statSync(board, { bigint: true });
  return `${s.dev}:${s.ino}`;
}
function release(verify = false) {
  const root = process.env.COORDINATOR_PROJECT_ROOT;
  const build = process.env.COORDINATOR_BUILD;
  const info = runtimeInfo();
  if (
    !root ||
    !build ||
    info.reloadRequired ||
    info.loadedBuild !== build ||
    info.configuredBuild !== build ||
    import.meta.dirname !==
      realpathSync(join(root, ".coordinator", "releases", build))
  )
    throw Error("Delivery requires the pinned release.");
  if (verify) checkRelease(import.meta.dirname, build);
  return build;
}
function read(path: string) {
  const s = lstatSync(path);
  if (
    !s.isFile() ||
    s.nlink !== 1 ||
    s.uid !== process.getuid?.() ||
    s.mode & 0o077 ||
    s.size > 16384
  )
    throw Error("Expected a private delivery grant.");
  return readFileSync(path, "utf8");
}

export function desktopPermission(args: string[]) {
  const [action, reviewer, ...targets] = args;
  if (!isAbsolute(defaultPath)) throw Error("Expected an absolute board path.");
  const board = realpathSync(defaultPath),
    path = file(board, reviewer);
  if (action === "off" && targets.length === 0) {
    if (existsSync(path)) {
      read(path);
      rmSync(path);
    }
    return { reviewer, active: false };
  }
  if (action !== "allow")
    throw Error(
      "Use delivery allow REVIEWER --inbox or [--research] WORKERS... [--reply-to WORKER], or delivery off REVIEWER.",
    );
  const build = release(true);
  const mode =
    targets[0] === "--research"
      ? "research"
      : targets[0] === "--inbox"
        ? "inbox"
        : "managed";
  if (mode !== "managed") targets.shift();
  const replyTo =
    targets.at(-2) === "--reply-to" ? targets.splice(-2)[1] : undefined;
  if (mode !== "inbox" && !process.env.COORDINATOR_DB)
    throw Error("Select an explicit board for Worker delivery.");
  const db = new Store(board, Date.now, undefined, "readonly");
  try {
    if (mode === "research") db.coordinator(reviewer);
    else db.reviewer(reviewer);
    if (mode === "managed" && !db.workspaces.root)
      throw Error("Select the workspace root.");
    requireDesktopReviewer(db, reviewer);
    const scope = desktopScope.parse({
      board,
      reviewer,
      workers: targets,
      replyTo,
      mode,
      afterAttempt: db.one<{ id: number }>(
        "SELECT coalesce(max(id),0) id FROM attempts",
      )?.id,
      expiresAt: db.now() + desktopWindowMs,
    });
    const data = permission.parse({
      generation: randomUUID(),
      scope,
      build,
      identity: identity(board),
    });
    // A second issuer must explicitly end the old scope, even after expiry.
    writeFileSync(path, JSON.stringify(data), { flag: "wx", mode: 0o600 });
    return scope;
  } finally {
    db.db.close();
  }
}

export function authorizedDelivery(db: Store, reviewer: string) {
  const board = db.db.location();
  if (!board || !process.env.COORDINATOR_BUILD) return;
  const path = file(board, reviewer);
  if (!existsSync(path)) return;
  const contents = read(path);
  const grant = permission.parse(JSON.parse(contents));
  const { scope } = grant;
  if (scope.expiresAt <= db.now()) return;
  if (
    scope.board !== board ||
    scope.reviewer !== reviewer ||
    grant.build !== release(true) ||
    grant.identity !== identity(board)
  )
    throw Error("Delivery scope changed.");
  return desktopTrial(db, scope, undefined, () => {
    try {
      return (
        read(path) === contents &&
        grant.build === release() &&
        grant.identity === identity(board)
      );
    } catch {
      return false;
    }
  });
}
