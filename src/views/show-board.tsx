import { useEffect, useEffectEvent, useState } from "react";
import { useDisplayMode, useUser } from "skybridge/web";
import { useCallTool, useToolInfo } from "../helpers.js";
import type { Board } from "../store.js";
import type { runtimeInfo } from "../runtime.js";
import "../board.css";

const states: Record<string, string> = {
  queued: "Queued",
  ready: "Ready",
  waiting: "Waiting",
  stale: "Stale",
  stopped: "Stopped",
  interrupted: "Interrupted",
  recovery_hold: "On hold",
  abandoned: "Abandoned",
  assigned: "Assigned",
  running: "Running",
  review: "In review",
  done: "Done",
  blocked: "Blocked",
  failed: "Failed",
  cancelled: "Cancelled",
  pending: "Reminder pending",
  leased: "Sending reminder",
  awaiting_ack: "Awaiting receipt",
  acknowledged: "Acknowledged",
  needs_attention: "Delivery failed",
};
const filters: Record<string, string[]> = {
  All: [],
  Ready: ["ready"],
  Waiting: ["waiting"],
  Inspect: ["stale", "stopped", "interrupted", "recovery_hold"],
  Active: ["assigned", "running"],
  Review: ["review"],
  Blocked: ["blocked"],
  Failed: ["failed"],
  Closed: ["done", "cancelled"],
};
type BoardTask = Board["tasks"][number];
function Reasoning({ attempt: a }: { attempt: Board["attempts"][number] }) {
  if (!a.requested_effort && !a.observed_model && !a.next_effort) return null;
  return (
    <p>
      Reasoning ·{" "}
      {a.requested_effort ? `requested ${a.requested_effort}` : "default"}
      {a.observed_effort ? ` · observed ${a.observed_effort}` : " · unverified"}
      {a.observed_model && ` (${a.observed_model})`}
      {a.observed_effort &&
        a.requested_effort &&
        a.observed_effort !== a.requested_effort && (
          <strong> · mismatch</strong>
        )}
      {a.next_effort && ` · retry at ${a.next_effort}`}
    </p>
  );
}
function displayState(task: BoardTask) {
  if (task.recoverySignal) return task.recoverySignal;
  if (task.state !== "queued" || task.ready === undefined) return task.state;
  return task.ready ? "ready" : "waiting";
}
const advice = {
  stale:
    "No update for 15 minutes. Check the worker thread and any partial output before deciding whether it stopped.",
  stopped:
    "The turn ended without a report. Check the worker thread and output before reassigning.",
  interrupted:
    "The turn was interrupted. Check for saved work and external effects before reassigning.",
  recovery_hold:
    "The Coordinator must reconcile the previous attempt before approving a retry or cancelling the task.",
};
const when = (ms: number) =>
  new Date(ms).toLocaleTimeString(undefined, {
    hour: "2-digit",
    minute: "2-digit",
  });
const dateTime = (ms: number) => new Date(ms).toLocaleString();
function Mark() {
  return (
    <svg
      viewBox="0 0 32 32"
      width="30"
      height="30"
      fill="none"
      aria-hidden="true"
    >
      <rect width="32" height="32" rx="9" fill="var(--ink)" />
      <path
        d="M9 9h14M9 16h9M9 23h5"
        stroke="var(--page)"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      <circle cx="23" cy="22" r="4" fill="var(--accent)" />
    </svg>
  );
}

export default function ShowBoard() {
  const { output } = useToolInfo<"show_board">();
  const { theme } = useUser();
  const [mode, setMode] = useDisplayMode();
  const refresh = useCallTool("get_board");
  const retry = useCallTool("retry_delivery");
  const [snapshot, setSnapshot] = useState<
    Board & { runtime?: ReturnType<typeof runtimeInfo> }
  >();
  const [filter, setFilter] = useState("All");
  const [open, setOpen] = useState<number>();
  const [error, setError] = useState("");
  const board = snapshot ?? output;
  const busy = refresh.isPending || retry.isPending;
  const poll = useEffectEvent(() => {
    if (document.visibilityState === "visible" && !busy) void reload();
  });
  const live = mode === "fullscreen" && !!board;
  useEffect(() => {
    if (!live) return;
    const timer = window.setInterval(() => poll(), 30_000);
    return () => window.clearInterval(timer);
  }, [live]);

  async function expand() {
    try {
      if ((await setMode("fullscreen")).mode === "fullscreen") return;
    } catch {
      // Some hosts only support inline views.
    }
    setError("This host could not expand the board.");
  }
  async function reload(messageId?: number) {
    setError("");
    try {
      if (messageId !== undefined) {
        const result = await retry.callToolAsync({ messageId });
        if (result.isError)
          throw Error(
            "Retry was not accepted. Refresh to check the latest state.",
          );
      }
      const result = await refresh.callToolAsync({});
      if (result.isError || !result.structuredContent)
        throw Error("Could not refresh this board.");
      if (
        result.structuredContent.coordinator.id !== output?.coordinator.id ||
        result.structuredContent.viewer !== output?.viewer
      )
        throw Error(
          "Coordinator changed. Reopen the board in the paired chat.",
        );
      setSnapshot(result.structuredContent);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not reach Coordinator.");
    }
  }
  if (!board)
    return (
      <div className="board" role="status">
        Loading board…
      </div>
    );
  const supervisors = [board.coordinator, ...board.orchestrators];
  const viewer = supervisors.find((s) => s.id === board.viewer);
  if (!viewer)
    return (
      <div className="board" role="alert">
        Reopen the board in the paired chat.
      </div>
    );
  const people = [...supervisors, ...board.workers];
  const matches = (t: BoardTask, name = filter) =>
    name === "All" || filters[name].includes(displayState(t));
  // Retain the objective as context when a filter matches only a child.
  const groups = board.tasks
    .filter((t) => t.objective_id === null)
    .map((root) => {
      const children = root.orchestrator
        ? board.tasks.filter((t) => t.objective_id === root.id && matches(t))
        : [];
      return { root, children };
    })
    .filter((g) => matches(g.root) || g.children.length);
  const failures = board.deliveries.filter(
    (d) => d.state === "needs_attention" && d.recipient === board.viewer,
  );
  const done = board.tasks.filter((t) => t.state === "done").length;
  const pending = board.deliveries.filter(
    (d) => d.state !== "acknowledged" && d.recipient === board.viewer,
  ).length;
  return (
    <main className="board" data-theme={theme} data-mode={mode}>
      <header>
        <Mark />
        <div className="grow">
          <h2>{viewer.label}</h2>
          <div className="muted">
            {viewer.role === "orchestrator"
              ? "Orchestrator · "
              : board.orchestrators.length > 0 &&
                `${board.orchestrators.length} orchestrator${board.orchestrators.length === 1 ? "" : "s"} · `}
            {board.workers.length} worker{board.workers.length === 1 ? "" : "s"}{" "}
            · {pending} unread
          </div>
        </div>
        {mode === "inline" && (
          <button
            type="button"
            className="refresh"
            onClick={expand}
            aria-label="Expand board"
            title="Expand board"
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 20 20"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.7"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M12 3h5v5M17 3l-6 6M8 17H3v-5m0 5 6-6" />
            </svg>
            <span>Expand</span>
          </button>
        )}
        <button
          type="button"
          className="refresh"
          aria-label="Refresh board"
          aria-busy={busy}
          disabled={busy}
          onClick={() => reload()}
        >
          <svg
            width="16"
            height="16"
            viewBox="0 0 20 20"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M16.6 7a7 7 0 1 0 .1 6M17 3v4.5h-4.5" />
          </svg>
          <span>{busy ? "Updating" : "Refresh"}</span>
        </button>
      </header>
      {error && (
        <div className="notice" role="alert">
          {error}
        </div>
      )}
      {board.runtime?.reloadRequired && (
        <div className="notice" role="status">
          New build detected. Reconnect Coordinator to load it.
        </div>
      )}
      {failures.map((d) => (
        <div className="notice" key={d.message_id}>
          <div className="grow">
            Reminder #{d.message_id} needs attention<div>{d.last_error}</div>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={() => reload(d.message_id)}
          >
            Retry
          </button>
        </div>
      ))}
      <div className="progress">
        <strong>Tasks</strong>
        <span className="track" aria-hidden="true">
          {board.tasks.map((t) => (
            <i key={t.id} data-state={displayState(t)} />
          ))}
        </span>
        <span>
          {done} of {board.tasks.length} done
        </span>
      </div>
      <fieldset className="filters" aria-label="Filter tasks">
        {Object.keys(filters).map((name) => {
          const n = board.tasks.filter((t) => matches(t, name)).length;
          return (
            (name === "All" || n > 0 || filter === name) && (
              <button
                type="button"
                key={name}
                aria-pressed={name === filter}
                onClick={() => {
                  setFilter(name);
                  setOpen(undefined);
                }}
              >
                {name} <span>{n}</span>
              </button>
            )
          );
        })}
      </fieldset>
      {!groups.length && (
        <div className="empty">
          {board.tasks.length
            ? "No matching tasks."
            : "No tasks yet. Ask the coordinator to create a task."}
        </div>
      )}
      {groups.map(({ root, children }) => (
        <div
          key={root.id}
          className={root.orchestrator ? "objective" : undefined}
        >
          {[root, ...children].map((t) => {
            const state = displayState(t);
            const prerequisites = t.prerequisites ?? [];
            const waiting = prerequisites.filter((p) => p.state !== "done");
            const attempt = board.attempts.find((a) => a.id === t.attempt_id);
            const previous = board.attempts.filter(
              (a) => a.task_id === t.id && a.id !== t.attempt_id,
            );
            const worker = people.find(
              (w) => w.id === (t.orchestrator ?? attempt?.worker),
            );
            const reviewer = supervisors.find((s) => s.id === t.reviewer);
            const expanded = open === t.id;
            const detail = attempt?.summary ?? attempt?.progress;
            const deliveries = board.deliveries.filter(
              (d) => attempt && d.attempt_id === attempt.id,
            );
            return (
              <article
                key={t.id}
                data-state={state}
                className={t.objective_id ? "child" : undefined}
              >
                <button
                  type="button"
                  className="task"
                  aria-expanded={expanded}
                  onClick={() => setOpen(expanded ? undefined : t.id)}
                >
                  <span className="dot" />
                  <span className="grow">
                    {t.orchestrator && (
                      <span className="objective-label">
                        Objective #{t.id} · {worker?.label}
                      </span>
                    )}
                    <strong>{t.title}</strong>
                    <span
                      className="muted byline"
                      title={dateTime(t.updated_at)}
                    >
                      {t.orchestrator
                        ? "Orchestrator"
                        : `#${t.id} · ${worker?.label ?? (state === "recovery_hold" ? "Coordinator decision" : "Unassigned")}`}{" "}
                      · {when(t.updated_at)}
                      {t.recoverySignal &&
                        state !== "recovery_hold" &&
                        ` · ${states[t.state]}`}
                      {previous.length > 0 &&
                        ` · ${previous.length} earlier attempt${previous.length === 1 ? "" : "s"}`}
                    </span>
                    {state === "waiting" && waiting.length > 0 && (
                      <span className="waiting-for">
                        Needs #{waiting[0].id} {waiting[0].title} ·{" "}
                        {states[waiting[0].state]}
                        {waiting.length > 1 && ` + ${waiting.length - 1} more`}
                      </span>
                    )}
                  </span>
                  <span className="status">{states[state]}</span>
                  <svg
                    width="14"
                    height="14"
                    viewBox="0 0 16 16"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    aria-hidden="true"
                  >
                    <path d="m4 6 4 4 4-4" />
                  </svg>
                </button>
                {expanded && (
                  <section>
                    {t.recoverySignal && (
                      <div className="inspection">
                        <strong>
                          {state === "recovery_hold"
                            ? "Recovery on hold"
                            : "Inspection needed"}
                        </strong>
                        <p>{advice[t.recoverySignal]}</p>
                        {state !== "recovery_hold" && (
                          <p>
                            Routine recoveries remaining ·{" "}
                            {t.recoveriesRemaining}
                          </p>
                        )}
                      </div>
                    )}
                    {t.scope && (
                      <>
                        <h3>Scope</h3>
                        <p>{t.scope}</p>
                      </>
                    )}
                    <h3>Reviewer</h3>
                    <p>
                      {reviewer?.label} {attempt && `· Attempt #${attempt.id}`}
                    </p>
                    {t.effort_min && (
                      <p>
                        Worker effort · {t.effort_min}–{t.effort_max}
                      </p>
                    )}
                    {attempt && <Reasoning attempt={attempt} />}
                    <h3>Acceptance criteria</h3>
                    <p>{t.criteria}</p>
                    {prerequisites.length > 0 && (
                      <>
                        <h3>
                          Prerequisites ·{" "}
                          {prerequisites.length - waiting.length} of{" "}
                          {prerequisites.length} accepted
                        </h3>
                        <ul className="prerequisites">
                          {prerequisites.map((p) => (
                            <li key={p.id} data-state={p.state}>
                              <span className="grow">
                                #{p.id} {p.title}
                              </span>
                              <span className="status">{states[p.state]}</span>
                            </li>
                          ))}
                        </ul>
                      </>
                    )}
                    {detail && (
                      <>
                        <h3>
                          {attempt?.summary
                            ? "Report"
                            : t.state === "blocked"
                              ? "Blocker"
                              : "Progress"}
                        </h3>
                        <p>{detail}</p>
                      </>
                    )}
                    {attempt?.evidence && (
                      <>
                        <h3>Evidence</h3>
                        <p>{attempt.evidence}</p>
                      </>
                    )}
                    {worker && (
                      <>
                        <h3>
                          {t.orchestrator ? "Orchestrator" : "Worker"} session
                        </h3>
                        <code>{worker.id}</code>
                      </>
                    )}
                    {deliveries.map((delivery) => (
                      <p className="delivery" key={delivery.message_id}>
                        Message #{delivery.message_id} · {delivery.kind} ·{" "}
                        {states[delivery.state]}
                      </p>
                    ))}
                    {previous.length > 0 && (
                      <>
                        <h3>Earlier attempts</h3>
                        {previous.map((a) => {
                          const who = people.find((w) => w.id === a.worker);
                          const decision = board.deliveries.find(
                            (d) => d.message_id === a.recovery_message_id,
                          );
                          return (
                            <div key={a.id} className="prior-attempt">
                              <strong>
                                #{a.id} · {who?.label ?? a.worker} ·{" "}
                                {states[a.outcome ?? ""] ?? a.outcome}
                              </strong>
                              <Reasoning attempt={a} />
                              {a.progress && <p>Last update · {a.progress}</p>}
                              {a.summary && (
                                <p>
                                  {a.outcome === "abandoned"
                                    ? "Inspection"
                                    : "Report"}{" "}
                                  · {a.summary}
                                </p>
                              )}
                              {a.evidence && (
                                <p>
                                  {a.outcome === "abandoned"
                                    ? "Partial work"
                                    : "Evidence"}{" "}
                                  · {a.evidence}
                                </p>
                              )}
                              {a.side_effects && (
                                <p>Side effects · {a.side_effects}</p>
                              )}
                              {decision && (
                                <p>
                                  Recovery #{decision.message_id} ·{" "}
                                  {states[decision.state]}
                                </p>
                              )}
                            </div>
                          );
                        })}
                      </>
                    )}
                    <h3>Activity</h3>
                    {board.events
                      .filter((e) => e.task_id === t.id)
                      .map((e) => (
                        <div className="entry" key={e.id}>
                          <time title={dateTime(e.created_at)}>
                            {when(e.created_at)}
                          </time>
                          <span>
                            <b>{e.kind.replaceAll("_", " ")}</b> · {e.detail}
                          </span>
                        </div>
                      ))}
                  </section>
                )}
              </article>
            );
          })}
        </div>
      ))}
      <footer>
        <span title={board.runtime?.loadedBuild ?? ""}>
          Coordinator {board.runtime?.version}
        </span>
        <span aria-live="polite" title={dateTime(board.asOf)}>
          Updated {when(board.asOf)}
        </span>
      </footer>
    </main>
  );
}
