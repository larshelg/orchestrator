import { type ReactNode, useEffect, useState } from "react";
import { useDisplayMode, useUser, useViewport } from "skybridge/web";

import { useCallTool, useToolInfo } from "../helpers.js";
import {
  assignmentDetail,
  breakdown,
  createReader,
  matchesPage,
  panels,
  type ReadPage,
  type MissionPage,
  reviewerScope,
  type TaskRow,
} from "../mission-control.js";
import "../mission-control.css";

const glyphs = {
  block:
    "M11 4a1.2 1.2 0 0 1 2 0l9 15a1.2 1.2 0 0 1-1 2H3a1.2 1.2 0 0 1-1-2ZM12 9v5m0 3v.2",
  check: "m5 12 4 4 10-10",
  review: "M5 4h14v16H5zM9 8h6m-6 4h6m-6 4h3",
  active: "M2 12h5l3-8 4 16 3-8h5",
  refresh: "M20 11a8 8 0 1 0-1.8 6M20 4v7h-7",
  eye: "M2 12Q12 -4 22 12Q12 28 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0",
};
function Icon({ name }: { name: keyof typeof glyphs }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24">
      <path d={glyphs[name]} />
    </svg>
  );
}

function Radar() {
  return (
    <div className="logo">
      <svg viewBox="0 0 32 32" aria-hidden="true">
        <circle cx="16" cy="16" r="13" />
        <circle cx="16" cy="16" r="7.7" />
        <path d="M16 16 26 6" />
        <circle cx="16" cy="16" r="2.5" fill="currentColor" />
        <circle cx="6" cy="24" r="2.2" fill="currentColor" stroke="#093e36" />
      </svg>
    </div>
  );
}

function LocalTime({ ms }: { ms: number }) {
  const date = new Date(ms);
  const today = date.toDateString() === new Date().toDateString();
  return (
    <time dateTime={date.toISOString()} title={date.toLocaleString()}>
      {!today && `${date.toLocaleDateString()} `}
      {date.toLocaleTimeString(undefined, {
        hour: "2-digit",
        minute: "2-digit",
      })}
    </time>
  );
}
function quantity(n: number, noun: string) {
  return `${n} ${noun}${n === 1 ? "" : "s"}`;
}

function Progress({ counts: c }: { counts: MissionPage["counts"] }) {
  const states = breakdown(c);
  // Draw individual tasks only while each segment remains legible.
  const segmented = c.tasks <= 24;
  return (
    <section>
      <div className="line">
        <h2>Task progress</h2>
        <span className="pill green">{c.open} open</span>
      </div>
      {c.tasks === 0 ? (
        <p className="notice">No tasks in this review scope yet.</p>
      ) : (
        <>
          <div className="metric">
            <div className="amount">
              {c.done} <span>/ {c.tasks}</span>
            </div>
            <p>tasks completed</p>
          </div>
          <div className="bar" aria-hidden="true">
            {states.flatMap(({ label, count, color }) =>
              Array.from({ length: segmented ? count : 1 }, (_, offset) => (
                <i
                  key={label + offset}
                  style={{
                    backgroundColor: color,
                    flexGrow: segmented ? 1 : count,
                  }}
                />
              )),
            )}
          </div>
          <div className="legend">
            {states.map(({ label, count, color }) => (
              <span key={label}>
                <i className="dot" style={{ color }} />
                {label} <b>{count}</b>
              </span>
            ))}
          </div>
        </>
      )}
    </section>
  );
}

const recovery = {
  recovery_hold: "Recovery hold",
  interrupted: "Interrupted",
  stopped: "Stopped",
  stale: "Stale",
};
function assignee(task: TaskRow) {
  return task.workerLabel || ("worker" in task && task.worker) || "Unassigned";
}

function Decision({ task }: { task: TaskRow }) {
  const review = task.state === "review";
  const reason = task.recoverySignal
    ? recovery[task.recoverySignal]
    : review
      ? "Report ready"
      : task.state === "failed"
        ? "Failure report"
        : "Blocked";
  return (
    <details>
      <summary>
        <span className={review ? "icon purple" : "icon orange"}>
          <Icon name={review ? "review" : "block"} />
        </span>
        <span className="label">
          <b>{task.title}</b>
          <small>
            {reason} · #{task.id} · {assignee(task)}
          </small>
        </span>
      </summary>
      <p>
        {!("attempt_id" in task)
          ? `Reviewer · ${task.reviewerLabel}`
          : task.attentionDetail ||
            (task.recoverySignal === "recovery_hold"
              ? "The Coordinator must reconcile the previous attempt."
              : "No further details reported.")}
      </p>
    </details>
  );
}

type PageProps = { read: ReadPage; since: number };
function Assignment({ read, since, task }: PageProps & { task: TaskRow }) {
  const [detail, setDetail] = useState("");
  const state = task.state;
  const color =
    task.recoverySignal || state === "blocked"
      ? "orange"
      : state === "review"
        ? "purple"
        : state === "queued"
          ? "neutral"
          : "blue";
  const label = assignee(task);
  const status = state[0].toUpperCase() + state.slice(1);
  return (
    <details
      onToggle={(event) => {
        if (!event.currentTarget.open || detail) return;
        setDetail("Loading progress…");
        void assignmentDetail(read, task, since).then(
          (value) => setDetail(value),
          () => setDetail("Could not load progress. Refresh to try again."),
        );
      }}
    >
      <summary>
        <span aria-hidden="true" className={`avatar ${color}`}>
          {Array.from(label)[0]?.toUpperCase()}
        </span>
        <span className="label">
          <b>{label}</b>
          <small>
            #{task.id} · {task.title}
          </small>
        </span>
        <span className={`pill ${color}`}>
          <i className="dot" />
          {status}
        </span>
      </summary>
      <p role="status">{detail}</p>
      <p>
        Reviewer · {task.reviewerLabel}
        {task.recoverySignal && ` · ${recovery[task.recoverySignal]}`}
        {"objective_id" in task && task.objective_id && (
          <>
            <br />
            Objective #{task.objective_id} · {task.objectiveTitle}
          </>
        )}
      </p>
    </details>
  );
}

const activityLabels = new Map(
  Object.entries({
    completed: "Report submitted",
    failed: "Failure reported",
    blocked: "Blocker reported",
    accept: "Result accepted",
    claimed: "Work started",
    assigned: "Task assigned",
    created: "Task created",
    progress: "Progress update",
    ack: "Message acknowledged",
    requeue: "Task requeued",
    cancelled: "Task cancelled",
    delegated: "Objective delegated",
    retry: "Reminder retried",
    message: "Message sent",
    recovery_hold: "Recovery hold",
  }),
);

function EventDetail({ detail }: { detail: string }) {
  return (
    <details>
      <summary>{detail.slice(0, 120)}…</summary>
      <p>{detail}</p>
    </details>
  );
}

function Activity({ event }: { event: MissionPage["events"][number] }) {
  const kind = event.kind;
  const detail = "detail" in event ? event.detail : "";
  const reference = event.task_id
    ? `#${event.task_id}`
    : "attempt_id" in event && event.attempt_id
      ? `Attempt ${event.attempt_id}`
      : "";
  const warning = [
    "failed",
    "blocked",
    "recovery_hold",
    "stopped",
    "interrupted",
    "escalated",
  ].includes(kind);
  const name = warning
    ? "block"
    : kind === "completed"
      ? "review"
      : kind === "accept"
        ? "check"
        : "active";
  const color = {
    block: "orange",
    review: "purple",
    check: "green",
    active: "blue",
  }[name];
  return (
    <div className="event">
      <span className={`icon ${color}`}>
        <Icon name={name} />
      </span>
      <div className="label">
        <b>{activityLabels.get(kind) ?? kind.replaceAll("_", " ")}</b>
        <small>
          {reference}
          {reference && detail && " · "}
          {detail.length <= 120 && detail}
        </small>
        {detail.length > 120 && <EventDetail detail={detail} />}
      </div>
      <LocalTime ms={event.created_at} />
    </div>
  );
}

type Panel = keyof typeof panels;
function Rows({
  panel,
  read,
  page,
}: {
  panel: Panel;
  read: ReadPage;
  page: MissionPage;
}) {
  switch (panel) {
    case "activity":
      return page.events.length ? (
        <div className="timeline">
          {page.events.map((event) => (
            <Activity key={event.id} event={event} />
          ))}
        </div>
      ) : (
        <p className="notice">No recent activity.</p>
      );
    case "assignments":
      return page.tasks.map((task) => (
        <Assignment key={task.id} task={task} read={read} since={page.asOf} />
      ));
    case "decisions":
      return page.tasks.map((task) => <Decision key={task.id} task={task} />);
    case "reminders":
      if ("observer" in page) return null;
      return page.deliveries.map((d) => (
        <details key={d.message_id}>
          <summary>
            <span className="icon orange">
              <Icon name="block" />
            </span>
            <span className="label">
              <b>Reminder exhausted</b>
              <small>
                {d.kind} · Message #{d.message_id}
                {d.attempt_id && ` · Attempt ${d.attempt_id}`}
              </small>
            </span>
          </summary>
          <p>
            {d.tries} attempts · {d.last_error || "No error details available."}
          </p>
        </details>
      ));
  }
}

// Each panel owns its cursor trail. Discard every trail and open disclosure
// together on a fresh summary so rows cannot carry over between snapshots.
function Pages({
  panel,
  read,
  since,
  total,
}: PageProps & { panel: Panel; total?: number }) {
  const [trail, setTrail] = useState<string[]>([]);
  const [page, setPage] = useState<MissionPage>();
  const [error, setError] = useState(false);
  const cursor = trail.at(-1);
  const query = panels[panel];
  useEffect(() => {
    let active = true;
    setPage(undefined);
    setError(false);
    void read({ ...query, cursor }, since).then(
      (result) => {
        if (!active) return;
        const counts = result.counts;
        const count =
          panel === "decisions"
            ? counts.attention
            : panel === "assignments"
              ? counts.open
              : panel === "reminders" && "exhausted" in counts
                ? counts.exhausted
                : undefined;
        if (count !== total) setError(true);
        else setPage(result);
      },
      () => {
        if (active) setError(true);
      },
    );
    return () => {
      active = false;
    };
  }, [read, query, cursor, since, panel, total]);
  const visible = page?.page.cursor === cursor ? page : undefined;
  const next = visible?.page.nextCursor;
  return (
    <div>
      {error ? (
        <p role="alert" className="notice">
          Could not load current {panel}. Refresh to try again.
        </p>
      ) : visible ? (
        <Rows panel={panel} read={read} page={visible} />
      ) : (
        <p className="notice" role="status">
          Loading {panel}…
        </p>
      )}
      {(next || cursor) && (
        <div className="pager">
          <button
            type="button"
            disabled={!cursor}
            aria-label={`Previous ${panel}`}
            onClick={() => setTrail(trail.slice(0, -1))}
          >
            Previous
          </button>
          <small role="status">
            Page {trail.length + 1}
            {next ? " · More" : ""}
          </small>
          <button
            type="button"
            disabled={!next}
            aria-label={`Next ${panel}`}
            onClick={() => next && setTrail([...trail, next])}
          >
            Next
          </button>
        </div>
      )}
    </div>
  );
}

function Panels({ board, read }: { board: MissionPage; read: ReadPage }) {
  const { counts: c, asOf: since } = board;
  return (
    <>
      <section className="attention">
        <div className="line">
          <h2>
            {"observer" in board
              ? "Needs review or help"
              : "Needs your attention"}
          </h2>
          <span className="pill">{quantity(c.attention, "task")}</span>
        </div>
        {c.attention > 0 ? (
          <Pages
            panel="decisions"
            read={read}
            since={since}
            total={c.attention}
          />
        ) : (
          <p className="notice">No tasks need attention.</p>
        )}
        {"exhausted" in c && c.exhausted > 0 && (
          <>
            <h3>{quantity(c.exhausted, "exhausted reminder")}</h3>
            <Pages
              panel="reminders"
              read={read}
              since={since}
              total={c.exhausted}
            />
          </>
        )}
      </section>
      <section className="team">
        <div className="line">
          <h2>Team assignments</h2>
          <small>{c.open} open</small>
        </div>
        {c.open > 0 ? (
          <Pages panel="assignments" read={read} since={since} total={c.open} />
        ) : (
          <p className="notice">No open assignments.</p>
        )}
      </section>
      <section>
        <div className="line">
          <h2>Recent activity</h2>
          <small>Local time</small>
        </div>
        <Pages panel="activity" read={read} since={since} />
      </section>
    </>
  );
}

function Message({ children }: { children: ReactNode }) {
  return (
    <div className="wrap" role="status">
      {children}
    </div>
  );
}

function Dashboard({ initial }: { initial: MissionPage }) {
  const [mode, setMode] = useDisplayMode();
  const { callToolAsync } = useCallTool("get_board");
  const { callToolAsync: observe } = useCallTool("show_mission_control");
  const [invalid, setInvalid] = useState(false);
  const [reader] = useState(() =>
    createReader(
      initial,
      async (query) => {
        const result =
          "observer" in initial
            ? await observe({ page: query })
            : await callToolAsync(query);
        if (
          result.isError ||
          !result.structuredContent ||
          !("page" in result.structuredContent)
        ) {
          setInvalid(true);
          throw Error("Board unavailable");
        }
        return result.structuredContent;
      },
      () => setInvalid(true),
    ),
  );
  const [snapshot, setSnapshot] = useState({ board: initial, revision: 0 });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [fallback, setFallback] = useState(false);
  const { board, revision } = snapshot;
  const { counts: c, coordinator } = board;
  const full = mode === "fullscreen" || fallback;
  async function expand() {
    try {
      if ((await setMode("fullscreen")).mode === "fullscreen") return;
    } catch {
      // Keep the read-only lists accessible in hosts without fullscreen.
    }
    setFallback(true);
  }
  async function refresh() {
    setBusy(true);
    setError("");
    try {
      const next = await reader.refresh();
      if (next) setSnapshot({ board: next, revision: revision + 1 });
    } catch {
      setError("Could not refresh. Showing the last successful snapshot.");
    } finally {
      setBusy(false);
    }
  }

  if (invalid)
    return (
      <Message>
        Mission Control access unavailable. Check your access and reopen the
        view.
      </Message>
    );

  return (
    <main className="wrap">
      <header>
        <div className="brand">
          <Radar />
          <div>
            <h1>Mission Control</h1>
            <div className="meta">
              <span title={coordinator.id}>
                Board{" "}
                {coordinator.id.length > 12
                  ? `…${coordinator.id.slice(-8)}`
                  : coordinator.id}
              </span>
              <span className="sep">/</span>
              <span>
                {"observer" in board
                  ? "Director · Observer"
                  : board.self.role === "coordinator"
                    ? "Coordinator"
                    : "Orchestrator"}
              </span>
            </div>
          </div>
        </div>
        <div className="actions">
          <small className="stamp">
            Updated <LocalTime ms={board.asOf} />
          </small>
          <button
            type="button"
            aria-label="Refresh"
            title="Refresh"
            disabled={busy}
            onClick={() => void refresh()}
          >
            <Icon name="refresh" />
            <span>Refresh</span>
          </button>
          {!full && (
            <button type="button" onClick={() => void expand()}>
              Expand
            </button>
          )}
        </div>
      </header>
      {error && (
        <p className="notice" role="alert">
          {error}
        </p>
      )}
      <div className="grid">
        <Progress counts={c} />
        {full ? (
          <Panels key={revision} board={board} read={reader.read} />
        ) : (
          <section>
            <h2>
              {"observer" in board
                ? "Needs review or help"
                : "Needs your attention"}
            </h2>
            <p className="notice">
              {quantity(c.attention, "task")}
              {"exhausted" in c &&
                ` · ${quantity(c.exhausted, "exhausted reminder")}`}
            </p>
          </section>
        )}
      </div>
      <footer>
        <span className="hint">
          <Icon name="eye" />
          {"observer" in board
            ? "Read-only · Private reports stay with reviewers"
            : "Read-only · Make decisions in the reviewer chat"}
        </span>
        <span role="status">
          {busy ? (
            "Refreshing…"
          ) : (
            <>
              Updated <LocalTime ms={board.asOf} />
            </>
          )}
        </span>
        <span className="scope">
          Board {coordinator.id} ·{" "}
          {"observer" in board
            ? "Observing all teams"
            : `Reviewing as ${board.self.label} · ${board.self.role === "coordinator" ? "Entire board" : "Your objective and team"}`}
        </span>
      </footer>
    </main>
  );
}

export default function ShowMissionControl() {
  const { output, isPending } = useToolInfo<"show_mission_control">();
  const { theme } = useUser();
  const [mode] = useDisplayMode();
  const insets = useViewport().safeArea?.insets;
  const scope = isPending ? undefined : output ? reviewerScope(output) : null;
  // Keep the original reviewer pinned through pending host updates.
  const [pinned, setPinned] = useState(scope);
  useEffect(() => {
    if (scope && pinned === undefined) setPinned(scope);
    else if (!isPending && scope !== pinned && pinned !== null) setPinned(null);
  }, [scope, pinned, isPending]);
  return (
    <div
      className="mission"
      data-mode={mode}
      data-theme={theme}
      style={
        mode === "fullscreen" && insets
          ? {
              paddingTop: insets.top,
              paddingBottom: insets.bottom,
              paddingLeft: insets.left,
              paddingRight: insets.right,
            }
          : undefined
      }
    >
      {isPending ? (
        <Message>Loading Mission Control…</Message>
      ) : output &&
        scope &&
        (pinned === undefined || scope === pinned) &&
        matchesPage(output, {}) ? (
        <Dashboard initial={output} />
      ) : (
        <Message>
          Mission Control requires a current reviewer or observer snapshot.
        </Message>
      )}
    </div>
  );
}
