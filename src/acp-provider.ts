import { OperatorError } from "./failures.js";
import { randomUUID } from "node:crypto";
import { realpathSync } from "node:fs";
import { isAbsolute } from "node:path";
import { z } from "zod";
import type { RunScope } from "./acp-runs.js";
import { efforts, type Effort } from "./reasoning.js";
import type { Store } from "./store.js";
import { validatePaths } from "./workspace-files.js";

export const models = [
  "minimax/MiniMax-M3",
  "minimax/MiniMax-M3.1-Flash",
] as const;

export function requireProfile(model: string, effort?: Effort | null) {
  if (
    !models.some((m) => m === model) ||
    (effort &&
      !(model === models[0]
        ? effort === "none"
        : ["low", "medium", "high", "xhigh", "max"].includes(effort)))
  )
    throw Error("Unsupported MiniMax model or reasoning level.");
}

const positive = z.int().positive();
const policy = z.strictObject({
  provider: z.literal("minimax"),
  subscription: z
    .strictObject({ automaticCredits: z.literal("verified-off") })
    .optional(),
  model: z.enum(models),
  efforts: z.array(z.enum(efforts)).nonempty(),
  taskIds: z.array(positive).nonempty().max(256),
  data: z.union([
    z.literal("text"),
    z.strictObject({
      base: z.string().regex(/^[a-f0-9]{40}$/),
      paths: z.array(z.string()),
    }),
  ]),
  followUps: z.boolean(),
  expiresAt: positive,
  requests: positive,
  inputBytes: positive,
  outputTokens: positive,
});
type Policy = z.infer<typeof policy> & { root?: string };
type Balance = {
  id: string;
  policy: string;
  revoked: number | null;
  requests: number;
  inputBytes: number;
  outputTokens: number;
  unconfirmed: number;
};

export type Charge = {
  subscription?: boolean;
  effort: string;
  inputBytes: number;
  outputTokens: number;
};

// Operator grants are scoped to the board connection and runner queue.
// All mutations and dispatch checks run inside the caller's write transaction.
export class Approvals {
  constructor(
    private db: Store,
    private scope?: RunScope,
    private harness = "opencode",
  ) {}

  get(actor: string, id?: string | null) {
    if (id === null) return null;
    const row = this.db.one<Balance>(
      `SELECT * FROM acp_balances WHERE harness=? AND reviewer=? AND project IS ? AND build IS ?
       AND ${id === undefined ? "revoked IS NULL" : "id=?"}`,
      this.harness,
      actor,
      this.scope?.project ?? null,
      this.scope?.build ?? null,
      ...(id === undefined ? [] : [id]),
    );
    if (!row) return null;
    const rules: Policy = JSON.parse(row.policy);
    const { requests, inputBytes, outputTokens, unconfirmed } = row;
    const state =
      row.revoked !== null
        ? "revoked"
        : rules.expiresAt <= this.db.now()
          ? "expired"
          : requests <= 0
            ? "requests_exhausted"
            : inputBytes <= 0
              ? "input_bytes_exhausted"
              : outputTokens <= 0
                ? "output_tokens_exhausted"
                : "active";
    return {
      id: row.id,
      state,
      rules,
      remaining: { requests, inputBytes, outputTokens },
      unconfirmed,
    };
  }

  create(actor: string, input: unknown) {
    const parsed = policy.safeParse(input);
    if (!parsed.success)
      throw Error(
        "Invalid MiniMax approval. Check scope, expiry and positive limits.",
      );
    const rules: Policy = parsed.data;
    if (this.get(actor))
      throw Error("Revoke the current approval before issuing a new one.");
    if (rules.expiresAt <= this.db.now())
      throw Error("Provider approval expired.");
    for (const level of rules.efforts) requireProfile(rules.model, level);
    for (const task of rules.taskIds)
      if (
        !this.db.one(
          "SELECT 1 FROM tasks WHERE reviewer=? AND id=?",
          actor,
          task,
        )
      )
        throw Error("Approve only existing tasks assigned to this reviewer.");
    if (rules.data !== "text") {
      validatePaths(rules.data.paths);
      const root = this.db.workspaces.root;
      if (!root || !isAbsolute(root))
        throw Error("Approval requires the configured workspace root.");
      rules.root = realpathSync(root);
    }
    const id = randomUUID();
    this.db.run(
      "INSERT INTO acp_approvals(id,harness,reviewer,project,build,policy,created) VALUES(?,?,?,?,?,?,?)",
      id,
      this.harness,
      actor,
      this.scope?.project ?? null,
      this.scope?.build ?? null,
      JSON.stringify(rules),
      this.db.now(),
    );
    return this.get(actor, id);
  }

  denial(
    r: {
      reviewer: string;
      approval: string | null;
      observed_model: string | null;
      model: string;
      observed_effort: Effort | null;
      task_id: number;
      plan: string | null;
      id: string;
    },
    turn: string,
    charge: Charge,
  ) {
    const grant = this.get(r.reviewer, r.approval);
    let reason: string | undefined;
    if (grant?.state !== "active") reason = grant?.state ?? "missing";
    else if (!!grant.rules.subscription !== !!charge.subscription)
      reason = "credential_mismatch";
    else if (
      r.observed_model !== r.model ||
      charge.effort !== r.observed_effort ||
      outsideScope(
        grant.rules,
        r.task_id,
        r.model,
        r.observed_effort,
        r.plan,
      ) ||
      (turn !== r.id && !grant.rules.followUps)
    )
      reason = "outside_approval";
    else if (charge.inputBytes > grant.remaining.inputBytes)
      reason = "input_bytes_insufficient";
    else if (charge.outputTokens > grant.remaining.outputTokens)
      reason = "output_tokens_insufficient";
    return reason;
  }

  authorize(
    actor: string,
    task: number,
    model: string,
    effort: Effort | null | undefined,
    plan: string | null,
  ) {
    const grant = this.get(actor);
    if (grant?.state !== "active")
      throw new OperatorError(
        "PERMISSION_REQUIRED",
        `MiniMax approval ${grant?.state ?? "missing"}.`,
      );
    const { rules } = grant;
    const level = effort ?? (model === models[0] ? "none" : null);
    const problem = outsideScope(rules, task, model, level, plan);
    if (problem) throw Error(problem);
    return grant.id;
  }
}

// Recheck the effective settings and data grant at the transport boundary.
export function outsideScope(
  rules: Policy,
  task: number,
  model: string,
  level: Effort | null,
  plan: string | null,
) {
  if (
    !rules.taskIds.includes(task) ||
    model !== rules.model ||
    !level ||
    !rules.efforts.includes(level)
  )
    return "Task, model or effort outside MiniMax approval. Specify an approved effort.";
  if (plan) {
    const {
      root,
      base,
      paths,
    }: { root: string; base: string; paths: string[] } = JSON.parse(plan);
    const allowed = rules.data;
    if (
      allowed === "text" ||
      root !== rules.root ||
      base !== allowed.base ||
      paths.some((path) => !allowed.paths.includes(path))
    )
      return "Workspace outside MiniMax approval.";
  }
}
