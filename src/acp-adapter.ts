import type { AcpRuns } from "./acp-runs.js";
import type { Factory } from "./acp-driver.js";
import type { Effort } from "./reasoning.js";

// This is a trusted build-time boundary. MCP inputs may select a registered
// name, never a command, endpoint, credential or module to load.
export type Adapter = {
  id: string;
  label: string;
  provider: string;
  models: readonly string[];
  validate: (model: string, effort?: Effort | null) => void;
  policy:
    | { unit: "requests" }
    | {
        unit: "turns";
        billing: "subscription" | "local";
        serial: boolean;
        controls?: Readonly<Record<string, boolean>>;
        validateGrant: (input: unknown) => unknown;
      };
  instructions: (paths?: string[]) => string;
  probe: () => { state: string; version?: string };
  prepare: (context: {
    runs: AcpRuns;
    reviewer: string;
    environmentKey?: string;
  }) => Promise<{ create: Factory; subscription: boolean }>;
};

export function registry(entries: readonly Adapter[]) {
  const map = new Map<string, Adapter>();
  for (const entry of entries) {
    if (
      !/^[a-z][a-z0-9-]{0,39}$/.test(entry.id) ||
      map.has(entry.id) ||
      !entry.models.length ||
      entry.models.some((m) => !m.trim()) ||
      new Set(entry.models).size !== entry.models.length
    )
      throw Error("Invalid or duplicate ACP adapter.");
    map.set(entry.id, entry);
  }
  return {
    harnesses: [...map.keys()],
    modelChoices: [...new Set(entries.flatMap((a) => a.models))],
    adapter(id: string) {
      const selected = map.get(id);
      if (!selected) throw Error("Unknown ACP harness.");
      return selected;
    },
  };
}

export function workerTools(managed: boolean) {
  return [
    "update_progress",
    "report_blocker",
    "complete_task",
    "fail_task",
    ...(managed ? ["read_file", "submit_changes"] : []),
  ];
}
