import { realpathSync } from "node:fs";
import { isAbsolute } from "node:path";
import { efforts } from "./reasoning.js";
import { adapter as lookup } from "./acp-registry.js";
import type { Adapter } from "./acp-adapter.js";
import { z } from "zod";
import type { RunScope } from "./acp-runs.js";
import type { Store } from "./store.js";
import { validatePaths } from "./workspace-files.js";

const grant = z.strictObject({
  requestId: z.uuid(),
  taskId: z.int().positive(),
  model: z.string().min(1),
  effort: z.enum(efforts),
  data: z.union([
    z.literal("text"),
    z.strictObject({
      base: z.string().regex(/^[a-f0-9]{40}$/),
      paths: z.array(z.string()).min(1).max(64),
    }),
  ]),
  turns: z.int().min(1).max(4),
  expiresAt: z.int().positive(),
});
export function workspacePlan(
  db: Store,
  workspace?: { base: string; paths: string[] },
) {
  if (!workspace) return null;
  validatePaths(workspace.paths);
  const root = db.workspaces.root;
  if (!root || !isAbsolute(root) || !/^[a-f0-9]{40}$/.test(workspace.base))
    throw Error("ACP requires an explicit workspace root and full base.");
  return JSON.stringify({
    root: realpathSync(root),
    base: workspace.base,
    paths: [...workspace.paths].sort(),
  });
}

export function approveTurns(
  adapter: Adapter,
  db: Store,
  scope: RunScope | undefined,
  actor: string,
  input: unknown,
) {
  if (adapter.policy.unit !== "turns")
    throw Error("Expected a turn grant adapter.");
  const parsed = grant.safeParse(adapter.policy.validateGrant(input));
  if (!parsed.success) throw Error("Invalid turn grant.");
  const g = parsed.data;
  adapter.validate(g.model, g.effort);
  const now = db.now();
  if (g.expiresAt <= now || g.expiresAt > now + 3600000)
    throw Error("Choose a future expiry within one hour.");
  if (!db.one("SELECT 1 FROM tasks WHERE id=? AND reviewer=?", g.taskId, actor))
    throw Error("Expected a task assigned to this reviewer.");
  const plan = workspacePlan(db, g.data === "text" ? undefined : g.data);
  db.run(
    "INSERT INTO acp_turn_grants(harness,id,reviewer,project,build,task,model,effort,plan,expires,turns) VALUES(?,?,?,?,?,?,?,?,?,?,?)",
    adapter.id,
    g.requestId,
    actor,
    scope?.project ?? null,
    scope?.build ?? null,
    g.taskId,
    g.model,
    g.effort,
    plan,
    g.expiresAt,
    g.turns,
  );
  return { ...g, harness: adapter.id };
}

export function turnStatus(db: Store, id: string, harness: string) {
  const g = db.one<{
    expires: number;
    revoked: number | null;
    remaining: number;
  }>(
    "SELECT expires,revoked,turns-(SELECT count(*) FROM acp_turns WHERE run=g.id) remaining FROM acp_turn_grants g WHERE id=? AND harness=?",
    id,
    harness,
  );
  if (!g) return null;
  const policy = lookup(harness).policy;
  if (policy.unit !== "turns") throw Error("Unexpected turn grant.");
  return {
    state:
      g.revoked !== null
        ? "revoked"
        : g.expires <= db.now()
          ? "expired"
          : "active",
    expiresAt: g.expires,
    remainingTurns: g.remaining,
    ...policy.controls,
  };
}
