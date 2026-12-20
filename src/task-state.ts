// Lifecycle edges only. Role, attempt, prerequisite and receipt checks remain
// independent preconditions in Store and SQLite.
export const taskStates = [
  "queued",
  "assigned",
  "running",
  "blocked",
  "review",
  "done",
  "failed",
  "cancelled",
] as const;
export type TaskState = (typeof taskStates)[number];
export type AttemptOutcome = "completed" | "failed" | "cancelled" | "abandoned";
export type DeliveryState =
  "pending" | "leased" | "awaiting_ack" | "acknowledged" | "needs_attention";

const transitions: Record<TaskState, readonly TaskState[]> = {
  queued: ["assigned", "cancelled"],
  assigned: ["running", "blocked", "queued", "cancelled"],
  running: ["running", "blocked", "review", "failed", "queued", "cancelled"],
  blocked: ["running", "blocked", "review", "failed", "queued", "cancelled"],
  review: ["done", "queued", "failed"],
  done: [],
  failed: ["queued", "failed"],
  cancelled: [],
};
export function assertTransition(from: TaskState, to: TaskState) {
  if (!transitions[from].includes(to))
    throw Error(`Invalid task transition ${from} to ${to}.`);
}
export const recoveryLimit = 2;
export const staleAfterMs = 15 * 60 * 1000;
export type Activity = { id: number; kind: string; created_at: number };
export function signal(
  task: {
    state: TaskState;
    attempt_id: number | null;
    orchestrator: string | null;
    updated_at: number;
  },
  latest: Activity | undefined,
  now: number,
): "stale" | "stopped" | "interrupted" | "recovery_hold" | null {
  if (task.state === "blocked" && task.attempt_id === null)
    return "recovery_hold";
  if (task.orchestrator || !["assigned", "running"].includes(task.state))
    return null;
  if (latest?.kind === "stopped" || latest?.kind === "interrupted")
    return latest.kind;
  return now - task.updated_at >= staleAfterMs ? "stale" : null;
}
