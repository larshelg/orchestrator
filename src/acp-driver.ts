import type { AcpRuns, Job } from "./acp-runs.js";
import type { Charge } from "./acp-provider.js";
import type { Effort } from "./reasoning.js";
import { setTimeout as delay } from "node:timers/promises";

export type Agent = {
  start: () => Promise<{ session: string; model: string; effort: Effort }>;
  prompt: (text: string) => Promise<{ reason: string; tokens: number | null }>;
  cancel: () => void;
  close: () => Promise<void>;
  alive: () => boolean;
};
export type Factory = (
  job: Job,
  activity: (kind: string) => void,
  canSend: () => string | false,
  reserve: (turn: string, charge: Charge) => (streamStop?: boolean) => void,
) => Promise<Agent>;

// An independent foreground process owns one agent through all its turns.
// Never acquire a second time after an uncertain prompt write.
export async function runOne(
  runs: AcpRuns,
  reviewer: string,
  create: Factory,
  signal: AbortSignal,
  subscription = false,
) {
  if (signal.aborted) return false;
  const job = runs.take(reviewer, subscription);
  if (!job) return false;
  const { runId } = job;
  let agent: Agent | undefined;
  let reason = "startup_failed";
  let expired = false;
  let currentTurn: string | false = false;
  let interrupted = "runner_interrupted";
  let deadline = Date.now() + 30000;
  let timeout: ReturnType<typeof setTimeout> | undefined;
  function abort() {
    if (expired) return;
    expired = true;
    // Revoke the MCP grant before cancelling a turn, including on Ctrl+C.
    // If SQLite itself is unavailable, stop the child and let its lease expire.
    try {
      if (interrupted !== "report_grace_elapsed") runs.stop(reviewer, runId);
    } catch {
      interrupted = "storage_unavailable";
    }
    agent?.cancel();
    timeout = setTimeout(() => {
      void agent?.close().catch(() => {});
    }, 2000);
  }
  const pulse = setInterval(() => {
    try {
      if (expired) return;
      if (Date.now() >= deadline) {
        interrupted = "timeout";
        abort();
      } else if (!runs.renew(job)) {
        interrupted = "cancelled";
        abort();
      } else if (runs.reportOverdue(job)) {
        // The receipt already closes the assignment. Cancel only the trailing
        // model turn, leaving the report for its reviewer.
        interrupted = "report_grace_elapsed";
        abort();
      }
    } catch {
      abort();
    }
  }, 500);
  signal.addEventListener("abort", abort, { once: true });
  try {
    runs.prepare(job);
    agent = await create(
      job,
      (kind) => runs.activity(job, kind),
      () => !expired && runs.canSend(job) && currentTurn,
      (turn, charge) => runs.reserve(job, turn, charge),
    );
    if (expired) return true;
    const settings = await agent.start();
    if (expired) return true;
    runs.db.claim(runs.identity(job, true), job.attemptId);
    runs.ready(job, settings.session, settings.model, settings.effort);
    reason = "disconnected";
    while (!expired && agent.alive()) {
      const turn = runs.next(job);
      if (!turn) {
        await delay(150);
        continue;
      }
      deadline = Date.now() + 180000;
      currentTurn = turn.request;
      const result = await agent.prompt(turn.text);
      currentTurn = false;
      if (!runs.end(job, turn.request, result.reason, result.tokens)) {
        reason = result.reason;
        break;
      }
      deadline = Date.now() + 300000;
    }
  } catch {
    // The child and provider may include private context in error messages.
    // Preserve the receipt and only a bounded failure category.
  } finally {
    currentTurn = false;
    clearInterval(pulse);
    signal.removeEventListener("abort", abort);
    clearTimeout(timeout);
    const closed = expired ? interrupted : reason;
    try {
      runs.endDelivery(job, closed);
    } finally {
      await agent?.close();
    }
    runs.close(job, closed);
  }
  return true;
}
