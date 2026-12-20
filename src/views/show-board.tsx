import { useEffect, useEffectEvent, useState } from "react";
import { useDisplayMode, useUser } from "skybridge/web";
import { useCallTool, useToolInfo } from "../helpers.js";
import type { BoardPage as Board, BoardQuery } from "../board-page.js";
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
const sections = {
  tasks: "Tasks",
  people: "People",
  inbox: "Inbox",
  attempts: "Attempts",
  evidence: "Evidence",
  events: "Activity",
  deliveries: "Deliveries",
  workspaces: "Workspaces",
  integrations: "Integrations",
};
const taskFilters = {
  open: "Open",
  ready: "Ready",
  waiting: "Waiting",
  active: "Active",
  inspect: "Inspect",
  review: "Review",
  blocked: "Blocked",
  failed: "Failed",
  closed: "Closed",
  objectives: "Closed objectives",
};
type Section = Board["page"]["section"];
type Filter = Board["page"]["filter"];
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
  const [snapshot, setSnapshot] = useState<Board>();
  const [history, setHistory] = useState<BoardQuery[]>([]);
  const [error, setError] = useState("");
  const board = snapshot ?? output;
  const current: BoardQuery = board
    ? {
        section: board.page.section,
        filter: board.page.filter,
        cursor: board.page.cursor,
        taskId: board.page.taskId,
        limit: board.page.limit,
      }
    : {};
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
  async function reload(query = current, trail = history, messageId?: number) {
    setError("");
    try {
      if (messageId !== undefined) {
        const result = await retry.callToolAsync({ messageId });
        if (result.isError)
          throw Error(
            "Retry was not accepted. Refresh to check the latest state.",
          );
      }
      const result = await refresh.callToolAsync(query);
      if (
        result.isError ||
        !result.structuredContent ||
        !("page" in result.structuredContent)
      )
        throw Error("Could not refresh this board.");
      if (
        result.structuredContent.coordinator.id !== output?.coordinator.id ||
        result.structuredContent.viewer !== output?.viewer
      )
        throw Error(
          "Coordinator changed. Reopen the board in the paired chat.",
        );
      setSnapshot(result.structuredContent);
      setHistory(trail);
    } catch (e) {
      setError(
        e instanceof Error && !(e instanceof TypeError)
          ? e.message
          : "Connection lost. Refresh to reconnect. Showing the last successful read.",
      );
    }
  }
  if (!board)
    return (
      <div className="board" role="status">
        Loading board…
      </div>
    );
  const { counts, page, self: viewer } = board;
  const { section, filter, taskId, nextCursor } = page;
  const tasks = section === "summary" || section === "tasks";
  const navigate = (target: Section, filter: Filter = "all", id?: number) =>
    reload(
      { section: target, filter, taskId: id },
      id ? [...history, current] : [],
    );
  const back = history.at(-1);
  const choices = tasks
    ? taskFilters
    : section === "people"
      ? { inactive: "Inactive", available: "Available" }
      : section === "deliveries"
        ? { exhausted: "My failed deliveries" }
        : {};
  const rows = tasks
    ? board.tasks
    : section === "people"
      ? [...board.workers, ...board.orchestrators]
      : section === "evidence"
        ? board.attempts
        : board[section];
  return (
    <main className="board" data-theme={theme} data-mode={mode}>
      <header>
        <Mark />
        <div className="grow">
          <h2>{viewer.label}</h2>
          <div className="muted">
            {viewer.role === "orchestrator"
              ? "Orchestrator · "
              : counts.orchestrators > 0 &&
                `${counts.orchestrators} orchestrator${counts.orchestrators === 1 ? "" : "s"} · `}
            {counts.workers} worker{counts.workers === 1 ? "" : "s"} ·{" "}
            {counts.inbox} unread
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
      <div className="progress">
        <strong>Tasks</strong>
        <span className="track" aria-hidden="true">
          <i
            data-state="done"
            style={{ width: `${(100 * counts.done) / (counts.tasks || 1)}%` }}
          />
        </span>
        <span>
          {counts.done} of {counts.tasks} done
        </span>
      </div>
      <fieldset
        className="filters"
        aria-label="Outstanding decisions"
        disabled={busy}
      >
        {(!tasks || taskId) && counts.inspect > 0 && (
          <button
            type="button"
            className="attention"
            onClick={() => navigate("tasks", "inspect")}
          >
            Inspect {counts.inspect}
          </button>
        )}
        {(!tasks || taskId) && counts.blocked > 0 && (
          <button
            type="button"
            className="attention"
            onClick={() => navigate("tasks", "blocked")}
          >
            Blocked {counts.blocked}
          </button>
        )}
        {(!tasks || taskId) && counts.review > 0 && (
          <button
            type="button"
            className="attention"
            onClick={() => navigate("tasks", "review")}
          >
            Review {counts.review}
          </button>
        )}
        {counts.exhausted > 0 && (
          <button
            type="button"
            className="attention"
            onClick={() => navigate("deliveries", "exhausted")}
          >
            Failed deliveries {counts.exhausted}
          </button>
        )}
      </fieldset>
      <fieldset
        className="filters tabs"
        aria-label="Board sections"
        disabled={busy}
      >
        {Object.entries(sections).map(([key, label]) => (
          <button
            type="button"
            key={key}
            aria-pressed={section === key || (key === "tasks" && tasks)}
            onClick={() => navigate(key as Section)}
          >
            {label}
            {key === "inbox" && <span>{counts.inbox}</span>}
          </button>
        ))}
      </fieldset>
      {!taskId && Object.keys(choices).length > 0 && (
        <fieldset className="filters" aria-label="Filters" disabled={busy}>
          <button
            type="button"
            aria-pressed={filter === "all"}
            onClick={() => navigate(section)}
          >
            All
          </button>
          {Object.entries(choices).map(([key, label]) => {
            const count = counts[key as keyof typeof counts];
            if (!count && filter !== key) return null;
            return (
              <button
                type="button"
                key={key}
                className={
                  ["inspect", "blocked", "review"].includes(key)
                    ? "attention"
                    : undefined
                }
                aria-pressed={filter === key}
                onClick={() => navigate(section, key as Filter)}
              >
                {label}
                <span>{count}</span>
              </button>
            );
          })}
        </fieldset>
      )}
      {(back || page.cursor || taskId || nextCursor) && (
        <fieldset className="filters pager" aria-label="Pages" disabled={busy}>
          {back ? (
            <button
              type="button"
              onClick={() => reload(back, history.slice(0, -1))}
            >
              {back.section === section && back.taskId === taskId
                ? "Previous"
                : "Back"}
            </button>
          ) : (
            page.cursor && (
              <button
                type="button"
                onClick={() => reload({ ...current, cursor: undefined }, [])}
              >
                First page
              </button>
            )
          )}
          <span className="grow">
            {taskId && `Task #${taskId} · `}
            {section === "prerequisites"
              ? "Prerequisites"
              : `${rows.length} shown`}
          </span>
          {nextCursor && (
            <button
              type="button"
              onClick={() =>
                reload({ ...current, cursor: nextCursor }, [
                  ...history,
                  current,
                ])
              }
            >
              Next →
            </button>
          )}
        </fieldset>
      )}
      {!rows.length && <div className="empty">No matching records.</div>}
      {board.tasks.map((t) => {
        const state = displayState(t);
        const expanded = taskId === t.id;
        const waiting = t.prerequisites.find((p) => p.state !== "done");
        return (
          <article key={t.id} data-state={state}>
            <button
              type="button"
              className="task"
              aria-expanded={expanded}
              disabled={busy}
              onClick={() =>
                expanded
                  ? back
                    ? reload(back, history.slice(0, -1))
                    : navigate("tasks")
                  : navigate("tasks", "all", t.id)
              }
            >
              <span className="dot" />
              <span className="grow">
                {t.objective_id && (
                  <span className="objective-label">
                    Objective #{t.objective_id} · {t.objectiveTitle}
                  </span>
                )}
                <strong>{t.title}</strong>
                <span className="muted byline" title={dateTime(t.updated_at)}>
                  {t.orchestrator ? "Objective " : ""}#{t.id} ·{" "}
                  {t.workerLabel ??
                    (t.orchestrator
                      ? "Orchestrator"
                      : state === "recovery_hold"
                        ? "Coordinator decision"
                        : "Unassigned")}{" "}
                  · {when(t.updated_at)}
                </span>
                {state === "waiting" && waiting && (
                  <span className="waiting-for">
                    Needs #{waiting.id} {waiting.title}
                  </span>
                )}
              </span>
              <span className="status">{states[state]}</span>
            </button>
            {expanded && (
              <section>
                {t.recoverySignal && (
                  <div className="inspection">
                    <strong>Inspection needed</strong>
                    <p>{advice[t.recoverySignal]}</p>
                    <p>
                      Routine recoveries remaining · {t.recoveriesRemaining}
                    </p>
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
                  {t.reviewerLabel}{" "}
                  {t.attempt_id && `· Attempt #${t.attempt_id}`}
                </p>
                {t.effort_min && (
                  <p>
                    Worker effort · {t.effort_min}–{t.effort_max}
                  </p>
                )}
                <h3>Acceptance criteria</h3>
                <p>{t.criteria}</p>
                {(t.worker || t.orchestrator) && (
                  <>
                    <h3>Session</h3>
                    <code>{t.worker ?? t.orchestrator}</code>
                  </>
                )}
                <fieldset
                  className="filters links"
                  aria-label="Task details"
                  disabled={busy}
                >
                  {t.prerequisiteCount > 0 && (
                    <button
                      type="button"
                      onClick={() => navigate("prerequisites", "all", t.id)}
                    >
                      Prerequisites {t.prerequisiteCount}
                    </button>
                  )}
                  {t.attemptCount > 0 && (
                    <>
                      <button
                        type="button"
                        onClick={() => navigate("attempts", "all", t.id)}
                      >
                        Attempts {t.attemptCount}
                      </button>
                      <button
                        type="button"
                        onClick={() => navigate("evidence", "all", t.id)}
                      >
                        Evidence
                      </button>
                      <button
                        type="button"
                        onClick={() => navigate("workspaces", "all", t.id)}
                      >
                        Workspaces
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => navigate("events", "all", t.id)}
                  >
                    Activity
                  </button>
                </fieldset>
              </section>
            )}
          </article>
        );
      })}
      {section === "people" &&
        [...board.workers, ...board.orchestrators]
          .sort((a, b) => b.id.localeCompare(a.id))
          .map((p) => (
            <section key={p.id}>
              <strong>{p.label}</strong> · {p.role}
              {!!p.inactive && " · Inactive"}
              {!!p.available && " · Available"}
              <p className="muted">
                {p.id} · Last seen {dateTime(p.last_seen)}
              </p>
            </section>
          ))}
      {section === "prerequisites" &&
        board.prerequisites.map((p) => (
          <section key={p.id}>
            #{p.id} {p.title} · {states[p.state]}
          </section>
        ))}
      {(section === "attempts" || section === "evidence") &&
        board.attempts.map((a) => (
          <section key={a.id}>
            <strong>
              Attempt #{a.id} · Task #{a.task_id}
            </strong>{" "}
            · {a.outcome ?? "Open"}
            <p className="muted">{a.worker}</p>
            <Reasoning attempt={a} />
            {a.progress && <p>Last update · {a.progress}</p>}
            {a.summary && (
              <p>
                {a.outcome === "abandoned" ? "Inspection" : "Report"} ·{" "}
                {a.summary}
              </p>
            )}
            {a.evidence && (
              <details open={section === "evidence"}>
                <summary>
                  {a.outcome === "abandoned" ? "Partial work" : "Evidence"}
                </summary>
                <p>{a.evidence}</p>
              </details>
            )}
            {a.side_effects && <p>Side effects · {a.side_effects}</p>}
            {a.recovery_message_id && (
              <p>Recovery message #{a.recovery_message_id}</p>
            )}
          </section>
        ))}
      {section === "events" &&
        board.events.map((e) => (
          <div className="entry" key={e.id}>
            <time title={dateTime(e.created_at)}>{when(e.created_at)}</time>
            <span>
              <b>{e.kind.replaceAll("_", " ")}</b>{" "}
              {e.task_id && `· #${e.task_id}`} · {e.detail}
            </span>
          </div>
        ))}
      {section === "deliveries" &&
        board.deliveries.map((d) => (
          <section key={d.message_id}>
            <strong>
              Message #{d.message_id} · {d.kind}
            </strong>{" "}
            · {states[d.state] ?? d.state}
            <p className="muted">
              {d.recipient} · {d.tries} tries
            </p>
            {d.last_error && <p>{d.last_error}</p>}
            {d.state === "needs_attention" && d.recipient === board.viewer && (
              <button
                className="refresh"
                disabled={busy}
                type="button"
                onClick={() => reload(current, history, d.message_id)}
              >
                Retry delivery
              </button>
            )}
          </section>
        ))}
      {section === "inbox" &&
        board.inbox.map((m) => (
          <section key={m.id}>
            <strong>
              #{m.id} · {m.kind} · {m.title}
            </strong>
            <p className="muted">
              {m.sender} · {dateTime(m.created_at)}
            </p>
            <p>{m.body}</p>
            {m.evidence && (
              <details>
                <summary>Evidence</summary>
                <p>{m.evidence}</p>
              </details>
            )}
          </section>
        ))}
      {board.workspaces.map((w) => (
        <section key={w.attempt_id}>
          <strong>
            Attempt #{w.attempt_id} · {w.kind}
          </strong>{" "}
          · {w.retired ? "Retired" : "Active"} ·{" "}
          {w.final ? "Final" : w.digest ? "Checkpoint" : "No submission"}
          <p>{w.paths.join(", ")}</p>
          <p className="muted">Base · {w.base}</p>
          {w.digest && <p className="muted">Digest · {w.digest}</p>}
        </section>
      ))}
      {board.integrations.map((i) => (
        <section key={i.id}>
          <strong>Integration #{i.id}</strong> ·{" "}
          {i.verified ? "Verified" : "Unverified"}
          {i.applied && " · Applied"}
          {i.retired && " · Retired"}
          <p>Attempts · {i.attemptIds.join(", ")}</p>
          {!!i.verified && (
            <p>
              {[i.backend, i.profile, i.result, `${i.durationMs} ms`, i.cleanup]
                .filter(Boolean)
                .join(" · ")}
            </p>
          )}
          <p className="muted">Digest · {i.digest}</p>
        </section>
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
