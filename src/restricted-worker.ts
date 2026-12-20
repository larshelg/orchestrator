import { version as productVersion } from "./runtime.js";
import { randomUUID } from "node:crypto";
import { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import type { Effort } from "./reasoning.js";
import { Store } from "./store.js";
import { registerWorkerTools } from "./worker-tools.js";

type Transport = Parameters<McpServer["connect"]>[0];
type Requirement = "trusted" | "restricted" | "isolated";
type Assignment = {
  taskId: number;
  reviewer: string;
  worker: string;
  grant?: symbol;
};
const maxLifetime = 15 * 60_000;

// Only the trusted controller constructs this board. No inherited board,
// workspace, provider settings, shared listener or Worker-supplied identity.
export class RestrictedBoard extends Store {
  readonly #workers = new Set<string>();
  readonly #assignments = new Map<number, Assignment>();

  constructor(root = "", now = Date.now) {
    super(":memory:", now, root);
  }

  // Use the same protections as a local ACP identity, including the ban on
  // ordinary pairing, Desktop calls, cloud grants and automatic reassignment.
  override isLocalWorker(id: string) {
    return this.#workers.has(id) || super.isLocalWorker(id);
  }

  assignRestricted(
    reviewer: string,
    taskId: number,
    options: {
      required: Requirement;
      label: string;
      effort?: Effort;
    },
  ) {
    if (options.required !== "restricted" && options.required !== "trusted")
      throw Error("Requested protection unavailable. No assignment created.");
    const worker = randomUUID();
    const attemptId = this.transaction(() => {
      const { attemptId } = this.assignInTransaction(
        reviewer,
        taskId,
        worker,
        options.label,
        options.effort,
      );
      this.run("UPDATE sessions SET pairing_hash=NULL WHERE id=?", worker);
      const owner = this.reviewer(reviewer).owner;
      this.event(
        owner,
        taskId,
        attemptId,
        "worker_restricted",
        "Restricted MCP, shared OS account",
      );
      return attemptId;
    });
    this.#workers.add(worker);
    this.#assignments.set(attemptId, { taskId, reviewer, worker });
    return { attemptId, mode: "restricted" as const };
  }

  // A grant is an unexported, connection-local capability. Rotation is a
  // controller operation. There is no bearer string in model inputs or logs.
  async connectWorker(
    reviewer: string,
    id: number,
    transport: Transport,
    lifetimeMs = maxLifetime,
  ) {
    const job = this.#assignments.get(id);
    if (
      !job ||
      job.reviewer !== reviewer ||
      !Number.isSafeInteger(lifetimeMs) ||
      lifetimeMs <= 0 ||
      lifetimeMs > maxLifetime
    )
      throw Error("Invalid reviewer, assignment or grant lifetime.");
    const grant = Symbol();
    const expires = this.now() + lifetimeMs;
    const current = () => {
      const row = this.one<{
        state: string;
        kind: string | null;
        retired: number | null;
      }>(
        `SELECT t.state,w.kind,w.retired FROM tasks t
         JOIN attempts a ON a.id=t.attempt_id AND a.task_id=t.id
         JOIN sessions s ON s.id=a.worker AND s.owner=t.owner AND s.supervisor=t.reviewer
         LEFT JOIN workspaces w ON w.attempt_id=a.id
         WHERE a.id=? AND t.id=? AND t.reviewer=? AND a.worker=?
         AND s.role='worker' AND t.orchestrator IS NULL AND a.ended_at IS NULL
         AND t.state IN ('assigned','running','blocked')`,
        id,
        job.taskId,
        reviewer,
        job.worker,
      );
      if (
        !row ||
        row.retired !== null ||
        (row.kind !== null && row.kind !== "local_worktree")
      )
        throw Error("Inactive or incompatible assignment.");
      return row;
    };
    const kind = current().kind;
    const revoke = () => {
      if (job.grant === grant) delete job.grant;
    };
    const identity = (attempt: number) => {
      if (this.now() >= expires) revoke();
      if (attempt !== id || job.grant !== grant || current().kind !== kind)
        throw Error("Inactive grant.");
      return job.worker;
    };
    const server = new McpServer({
      name: "coordinator-restricted",
      version: productVersion,
    });
    const reply = registerWorkerTools(server, this, id, identity);
    server.registerTool(
      "claim_task",
      {
        description:
          "Claim your assigned task or read it again after a reconnect.",
        inputSchema: { attemptId: z.literal(id).optional() },
      },
      async () =>
        reply(() => {
          identity(id);
          if (current().state === "assigned") this.claim(identity, id);
          // Never forward the full Desktop claim (reviewer and checkout location).
          const task = this.one<{
            title: string;
            criteria: string;
            scope: string | null;
            effort: Effort | null;
          }>(
            "SELECT t.title,t.criteria,t.scope,a.requested_effort AS effort FROM tasks t JOIN attempts a ON t.attempt_id=a.id WHERE a.id=?",
            id,
          );
          const workspace = this.workspaces.claim(id, false).workspace;
          return {
            ...task,
            attemptId: id,
            mode: "restricted",
            paths: workspace?.paths,
          };
        }),
    );
    job.grant = grant;
    server.server.onclose = revoke;
    try {
      await server.connect(transport);
    } catch (error) {
      revoke();
      throw error;
    }
    return {
      expires,
      revoke,
      close: async () => {
        revoke();
        await server.close();
      },
    };
  }
}
