import type { BoardPage, BoardQuery } from "./board-page.js";

export type TaskRow = BoardPage["tasks"][number];
type Counts = BoardPage["counts"];

export function breakdown(c: Counts) {
  // ready only covers tasks I review. Derive the full queued total by subtraction.
  return [
    { label: "Done", count: c.done, color: "#1ca880" },
    { label: "Running", count: c.running, color: "#6895ed" },
    { label: "Assigned", count: c.active - c.running, color: "#55b6cc" },
    { label: "Review", count: c.review, color: "#a886e5" },
    { label: "Blocked", count: c.blocked, color: "#eb9b45" },
    {
      label: "Queued",
      count: c.open - c.active - c.review - c.blocked,
      color: "#8392a7",
    },
    { label: "Failed", count: c.failed, color: "#d76365" },
    {
      label: "Cancelled",
      count: c.closed - c.failed - c.done,
      color: "#abb6b2",
    },
  ].filter(({ count }) => count > 0);
}

export function reviewerScope(board: BoardPage) {
  const { self, viewer, coordinator } = board;
  if (
    !viewer ||
    !coordinator?.id ||
    coordinator.role !== "coordinator" ||
    coordinator.owner !== coordinator.id ||
    self?.id !== viewer ||
    self.owner !== coordinator.id ||
    !(
      (self.role === "coordinator" &&
        viewer === coordinator.id &&
        self.supervisor === null) ||
      (self.role === "orchestrator" &&
        viewer !== coordinator.id &&
        self.supervisor === coordinator.id)
    )
  )
    return null;
  return JSON.stringify([coordinator.id, viewer, self.role]);
}

export function matchesPage(board: BoardPage, query: BoardQuery) {
  const { page } = board;
  return (
    Number.isFinite(board.asOf) &&
    Number.isInteger(board.counts?.running) &&
    Number.isInteger(board.counts?.attention) &&
    page?.section === (query.section ?? "summary") &&
    page.filter === (query.filter ?? "all") &&
    page.taskId === query.taskId &&
    page.cursor === query.cursor
  );
}

type FetchPage = (query: BoardQuery) => Promise<BoardPage>;
export type ReadPage = (query: BoardQuery, since: number) => Promise<BoardPage>;

// One reader per mounted dashboard. Check identity even on late responses to
// collapsed details, superseded pages, and earlier refreshes.
export function createReader(
  initial: BoardPage,
  fetchPage: FetchPage,
  invalidate: () => void,
) {
  const scope = reviewerScope(initial);
  let revoked = false;
  let latest = initial.asOf;
  let sequence = 0;
  const read: ReadPage = async (query, since) => {
    if (revoked) throw Error("Reviewer changed");
    const page = await fetchPage(query);
    if (!scope || reviewerScope(page) !== scope) {
      revoked = true;
      invalidate();
    }
    if (
      revoked ||
      !matchesPage(page, query) ||
      page.asOf < Math.max(since, latest)
    )
      throw Error("Invalid board response");
    return page;
  };
  async function refresh() {
    const id = ++sequence;
    const board = await read({}, latest);
    if (id !== sequence || revoked) return;
    latest = board.asOf;
    return board;
  }
  return { read, refresh };
}

export const panels = {
  decisions: { section: "tasks", filter: "attention", limit: 5 },
  assignments: { section: "tasks", filter: "open", limit: 6 },
  reminders: { section: "deliveries", filter: "exhausted", limit: 4 },
  activity: { section: "events", limit: 5 },
} as const satisfies Record<string, BoardQuery>;

export async function assignmentDetail(
  read: ReadPage,
  task: TaskRow,
  since: number,
) {
  if (!task.attempt_id) return task.criteria;
  const page = await read(
    { section: "attempts", taskId: task.id, limit: 1 },
    since,
  );
  const attempt = page.attempts[0];
  if (
    attempt?.id !== task.attempt_id ||
    attempt.task_id !== task.id ||
    attempt.worker !== task.worker
  )
    return "Assignment changed. Refresh for the latest update.";
  return attempt.summary || attempt.progress || "No progress reported yet.";
}
