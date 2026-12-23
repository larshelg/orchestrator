import { createHash } from "node:crypto";
import { homedir } from "node:os";
import { join } from "node:path";

// Resolve the same file for CLI preflight and the running MCP server.
// Existing checkout keys include the trailing directory separator.
export function boardPathFor(root: string) {
  const key = createHash("sha256").update(root).digest("hex").slice(0, 16);
  return (
    process.env.COORDINATOR_DB ??
    join(homedir(), ".local", "share", "coordinator", key, "board.sqlite")
  );
}
