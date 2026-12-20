import { realpathSync } from "node:fs";
import { isAbsolute } from "node:path";
import { z } from "zod";
import type { RunScope } from "./acp-runs.js";
import type { Store } from "./store.js";
import { validatePaths } from "./workspace-files.js";

export const geminiModels = [
  "gemini-4-neon",
  "gemini-4-carbon",
  "gemini-helium",
  "gemini-4-hydrogen",
] as const;
export const harnesses = ["opencode", "antigravity"] as const;
export type Harness = (typeof harnesses)[number];
const subscription = z.strictObject({
  requestId: z.uuid(),
  taskId: z.int().positive(),
  model: z.enum(geminiModels),
  effort: z.enum(["low", "medium", "high", "xhigh"]),
  data: z.union([
    z.literal("text"),
    z.strictObject({
      base: z.string().regex(/^[a-f0-9]{40}$/),
      paths: z.array(z.string()).min(1).max(64),
    }),
  ]),
  turns: z.int().min(1).max(4),
  expiresAt: z.int().positive(),
  tier: z.literal("g1-pro-tier"),
  useG1Credits: z.literal(false),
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

export function approveGemini(
  db: Store,
  scope: RunScope | undefined,
  actor: string,
  input: unknown,
) {
  const parsed = subscription.safeParse(input);
  if (!parsed.success) throw Error("Invalid Gemini subscription grant.");
  const g = parsed.data;
  const now = db.now();
  if (g.expiresAt <= now || g.expiresAt > now + 3600000)
    throw Error("Choose a future expiry within one hour.");
  if (!db.one("SELECT 1 FROM tasks WHERE id=? AND reviewer=?", g.taskId, actor))
    throw Error("Expected a task assigned to this reviewer.");
  const plan = workspacePlan(db, g.data === "text" ? undefined : g.data);
  db.run(
    "INSERT INTO gemini_grants(id,reviewer,project,build,task,model,effort,plan,expires,turns) VALUES(?,?,?,?,?,?,?,?,?,?)",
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
  return g;
}

export function geminiStatus(db: Store, id: string) {
  const g = db.one<{
    expires: number;
    revoked: number | null;
    remaining: number;
  }>(
    "SELECT expires,revoked,turns-(SELECT count(*) FROM acp_turns WHERE run=g.id) remaining FROM gemini_grants g WHERE id=?",
    id,
  );
  if (!g) return null;
  return {
    state:
      g.revoked !== null
        ? "revoked"
        : g.expires <= db.now()
          ? "expired"
          : "active",
    expiresAt: g.expires,
    remainingTurns: g.remaining,
    useG1Credits: false,
  };
}
