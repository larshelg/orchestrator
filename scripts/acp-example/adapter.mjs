// Example registration for the isolated compatibility test only.
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { stdioAgent } from "../../dist/acp-stdio.js";
export const example = {
  id: "example",
  label: "Example",
  models: ["fixture-only"],
  provider: "offline",
  policy: {
    unit: "turns",
    billing: "local",
    serial: false,
    validateGrant: (input) => input,
  },
  validate(model, effort) {
    if (model !== "fixture-only" || effort !== "low")
      throw Error("Unsupported fixture profile.");
  },
  instructions: () => "Only use the coordinator MCP server.",
  probe: () => ({ state: "available" }),
  async prepare() {
    return {
      subscription: false,
      create: async (job, activity, canSend) => {
        const cwd = mkdtempSync(join(tmpdir(), "coord-example-"));
        const child = spawn(process.execPath, [EXAMPLE_AGENT], {
          cwd,
          env: {},
        });
        return stdioAgent(
          job,
          activity,
          child,
          cwd,
          () => rmSync(cwd, { recursive: true, force: true }),
          {
            modelKey: "engine",
            effortKey: "intensity",
            canSend: () => !!canSend(),
          },
        );
      },
    };
  },
};
