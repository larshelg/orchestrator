import type { DatabaseSync } from "node:sqlite";

// This check also runs before a pinned CLI is started. A user_version
// number alone does not identify a Coordinator database.
export function hasBoardSchema(db: DatabaseSync, version: number) {
  if (version < 1) return false;
  const tables = [
    "sessions",
    "tasks",
    "attempts",
    "messages",
    "deliveries",
    "events",
  ];
  if (version >= 14) tables.push("desktop_sends");
  if (version >= 15)
    tables.push(
      "attempt_activity",
      "cloud_routes",
      "operation_sources",
      "verification_heads",
    );
  if (
    version >= 16 &&
    db
      .prepare(
        "SELECT count(*) AS n FROM sqlite_schema WHERE type='trigger' AND name IN ('immutable_research','no_research_workspace','fixed_workspace_attempt')",
      )
      .get()?.n !== 3
  )
    return false;
  const names = tables.map(() => "?").join(",");
  const found = db
    .prepare(
      `SELECT count(*) AS n FROM sqlite_schema WHERE type='table' AND name IN (${names})`,
    )
    .get(...tables);
  if (found?.n !== tables.length) return false;
  return (
    version < 15 ||
    db
      .prepare(
        "SELECT count(*) AS n FROM sqlite_schema WHERE type='trigger' AND name IN ('update_operational_state','initial_task_state','task_state_edge')",
      )
      .get()?.n === 3
  );
}
