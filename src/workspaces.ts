import { diagnostic } from "./failures.js";
import { realpathSync } from "node:fs";
import {
  runVerification,
  type VerificationRequest,
  type VerificationBinding,
} from "./verification.js";
import { VerificationError, budget } from "./verification-process.js";
import {
  type WorkspaceRequest,
  preflight,
  requireReady,
  conflicts,
} from "./workspace-preflight.js";
import type { Store } from "./store.js";
import {
  type Base,
  type Change,
  type Location,
  baseline,
  validatePaths,
  validatePatch,
  digest,
  provision,
  discardNew,
  collect,
  materialize,
  checkLocation,
  readOwned,
  assertSnapshot,
  verificationExport,
  checkDestination,
  publish,
  retire,
} from "./workspace-files.js";

export type Plan = WorkspaceRequest & {
  attemptId: number;
  restoreFrom?: number;
};
type Context = {
  read_only_research: number;
  owner: string;
  reviewer: string;
  worker: string;
  task_id: number;
  objective_id: number | null;
  orchestrator: string | null;
  state: string;
  attempt_id: number | null;
  outcome: string | null;
};
type Workspace = Base & {
  attempt_id: number;
  kind: Plan["kind"];
  paths: string;
  restored_from: number | null;
  retired: number | null;
  location: string | null;
  identity: string | null;
};
type Submission = { digest: string; patch: string; final: number };
type Candidate = Location & {
  id: number;
  reviewer: string;
  inputs: string;
  digest: string;
  patch: string;
  verification: string | null;
  applied: number | null;
  retired: number | null;
};
export type Resolution = { path: string; content: string | null };
const decode = (data: string): Change[] => JSON.parse(data);
const paths = (ws: Workspace): string[] => JSON.parse(ws.paths);
const ordered = (files: Change[]) =>
  files
    .map(({ path, content }) => ({ path, content }))
    .sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
function local(ws: Workspace): Location {
  if (!ws.location || !ws.identity)
    throw Error("Cloud sandboxes have no local path.");
  return { location: ws.location, identity: ws.identity };
}
function scope(ws: Workspace) {
  return {
    kind: ws.kind,
    base: ws.base,
    tree: ws.tree,
    paths: paths(ws),
    restoredFrom: ws.restored_from,
  };
}
function receipt(sub: Submission) {
  return {
    digest: sub.digest,
    final: Boolean(sub.final),
    files: decode(sub.patch).map(({ path, content }) => ({
      path,
      sha256: content === null ? null : digest(content),
    })),
  };
}
export class Workspaces {
  constructor(
    readonly db: Store,
    readonly root = process.env.COORDINATOR_WORKSPACE_ROOT,
  ) {}
  private context(id: number) {
    const ctx = this.db.one<Context>(
      `SELECT t.owner,t.reviewer,t.objective_id,t.orchestrator,t.attempt_id,t.state,a.worker,a.task_id,a.outcome,a.read_only_research
 FROM attempts a JOIN tasks t ON a.task_id=t.id WHERE a.id=?`,
      id,
    );
    if (!ctx || ctx.orchestrator) throw Error("Expected a Worker attempt.");
    return ctx;
  }
  private workspace(id: number) {
    const w = this.db.one<Workspace>(
      "SELECT * FROM workspaces WHERE attempt_id=?",
      id,
    );
    if (!w) throw Error("No managed workspace.");
    return w;
  }
  private trust(b: Base) {
    if (!this.root || realpathSync(this.root) !== b.root)
      throw Error("Workspace source root mismatch.");
  }
  private latest(id: number) {
    return this.db.one<Submission>(
      "SELECT * FROM submissions WHERE attempt_id=? ORDER BY final DESC,rowid DESC LIMIT 1",
      id,
    );
  }
  claim(id: number, remote: boolean) {
    if (!this.db.one("SELECT 1 FROM workspaces WHERE attempt_id=?", id))
      return {};
    const w = this.workspace(id);
    if (remote !== (w.kind === "cloud_sandbox"))
      throw Error("Wrong workspace transport.");
    return {
      workspace: { ...scope(w), ...(remote ? {} : { directory: w.location }) },
    };
  }
  inspect(actor: string, id: number, includeContents = false) {
    const c = this.context(id);
    if (actor !== c.owner && actor !== c.reviewer)
      throw Error("Reviewer access required.");
    const w = this.workspace(id),
      s = this.latest(id);
    return {
      attemptId: id,
      ...scope(w),
      directory: w.location,
      retired: w.retired !== null,
      submission: s ? receipt(s) : null,
      ...(includeContents && s ? { changes: decode(s.patch) } : {}),
    };
  }
  preflight(actor: string, plan: WorkspaceRequest) {
    const { report } = preflight(this.db, actor, this.root, plan);
    return report.ready
      ? report
      : { ...report, failure: diagnostic("UNSUPPORTED_REPOSITORY") };
  }
  // Provision privately outside the board lock. Publish the assignment and
  // workspace together, rechecking competing reservations under that lock.
  allocate<T extends { attemptId: number }>(
    actor: string,
    plan: WorkspaceRequest,
    assign: () => T,
  ) {
    const b = requireReady(preflight(this.db, actor, this.root, plan));
    const where = plan.kind === "cloud_sandbox" ? null : provision(b);
    try {
      return this.db.transaction(() => {
        const assigned = assign();
        this.attach(
          actor,
          { ...plan, attemptId: assigned.attemptId },
          b,
          where,
        );
        return {
          ...assigned,
          workspace: this.inspect(actor, assigned.attemptId),
        };
      });
    } catch (error) {
      if (where) discardNew(b, where.location);
      throw error;
    }
  }
  private attach(
    actor: string,
    plan: Plan,
    b: Base,
    where: Location | null,
    seed?: Submission,
  ) {
    const { attemptId: id, kind, restoreFrom } = plan;
    const c = this.context(id);
    if (
      c.reviewer !== actor ||
      c.state !== "assigned" ||
      c.attempt_id !== id ||
      c.outcome !== null
    )
      throw Error("Expected current assigned reviewer.");
    if (conflicts(this.db, actor, b, plan, id).size)
      throw Error("Ownership changed. Repeat workspace preflight.");
    this.db.run(
      "INSERT INTO workspaces(attempt_id,kind,root,base,tree,manifest,paths,location,identity,restored_from) VALUES(?,?,?,?,?,?,?,?,?,?)",
      id,
      kind,
      b.root,
      b.base,
      b.tree,
      b.manifest ?? null,
      JSON.stringify([...plan.paths].sort()),
      where?.location ?? null,
      where?.identity ?? null,
      restoreFrom ?? null,
    );
    if (seed)
      this.db.run(
        "INSERT INTO submissions VALUES(?,?,?,?,?)",
        id,
        seed.digest,
        seed.patch,
        0,
        this.db.now(),
      );
    this.db.event(c.owner, c.task_id, id, "workspace", `${kind} ${b.base}`);
  }
  prepare(actor: string, plan: Plan) {
    const { attemptId: id, kind, restoreFrom } = plan;
    validatePaths(plan.paths);
    const owned = [...plan.paths].sort();
    const check = () => {
      const c = this.context(id);
      if (c.read_only_research)
        throw Error("No workspace for read-only research.");
      if (
        c.reviewer !== actor ||
        c.attempt_id !== id ||
        c.state !== "assigned" ||
        c.outcome !== null
      )
        throw Error("Only assigned reviewer before claim.");
      return c;
    };
    const c = check();
    if (this.db.one("SELECT 1 FROM workspaces WHERE attempt_id=?", id)) {
      const w = this.workspace(id);
      this.trust(w);
      if (
        w.kind !== kind ||
        w.paths !== JSON.stringify(owned) ||
        w.restored_from !== (restoreFrom ?? null) ||
        (plan.base && w.base !== plan.base)
      )
        throw Error("Conflicting workspace plan.");
      return this.inspect(actor, id);
    }
    if (this.db.cloudAttempt(id))
      throw Error("Prepare the workspace before granting cloud access.");
    const acp = this.db.one<{ plan: string | null }>(
      "SELECT plan FROM acp_runs WHERE attempt=?",
      id,
    );
    if (acp && (!acp.plan || plan.sharedPaths?.length))
      throw Error("Workspace outside ACP launch scope.");
    const b = requireReady(preflight(this.db, actor, this.root, plan, id));
    let seed: Submission | undefined;
    if (restoreFrom !== undefined) {
      const old = this.context(restoreFrom),
        w = this.workspace(restoreFrom);
      seed = this.latest(restoreFrom);
      if (
        !seed ||
        old.task_id !== c.task_id ||
        old.outcome !== "abandoned" ||
        old.reviewer !== actor ||
        w.root !== b.root ||
        w.base !== b.base ||
        w.paths !== JSON.stringify(owned) ||
        kind === "cloud_sandbox"
      )
        throw Error("Invalid checkpoint for replacement.");
    }
    const where = kind === "cloud_sandbox" ? null : provision(b);
    try {
      if (seed && where) {
        materialize(where.location, decode(seed.patch));
        assertSnapshot(b, where, decode(seed.patch));
      }
      this.db.transaction(() => {
        check();
        if (this.db.cloudAttempt(id))
          throw Error("Cloud access changed during preparation.");
        this.attach(actor, plan, b, where, seed);
      });
    } catch (error) {
      if (where) discardNew(b, where.location);
      throw error;
    }
    return this.inspect(actor, id);
  }
  capture(actor: string, id: number, final: boolean) {
    const w = this.workspace(id),
      c = this.context(id);
    if (
      (actor !== c.worker && actor !== c.reviewer) ||
      c.attempt_id !== id ||
      w.retired !== null
    )
      throw Error("Attempt outside scope.");
    this.trust(w);
    const files = collect(w, local(w), paths(w));
    return this.db.transaction(() => this.seal(actor, id, files, final));
  }
  // OpenCode never receives a filesystem command, directory or caller-selected
  // attempt. Its private MCP connection supplies the live lease check.
  private acpWorkspace(identity: (id: number) => string, id: number) {
    const worker = identity(id);
    const c = this.context(id),
      w = this.workspace(id);
    if (
      !this.db.isLocalWorker(worker) ||
      worker !== c.worker ||
      c.attempt_id !== id ||
      c.outcome ||
      !["running", "blocked"].includes(c.state) ||
      w.kind !== "local_worktree" ||
      w.retired !== null
    )
      throw Error("Inactive ACP workspace.");
    return { worker, w };
  }
  readAcp(identity: (id: number) => string, id: number, path: string) {
    const { w } = this.acpWorkspace(identity, id);
    const dir = checkLocation(w, local(w));
    const content = readOwned(dir, path, paths(w));
    this.acpWorkspace(identity, id);
    return { path, content };
  }
  submitAcp(
    identity: (id: number) => string,
    id: number,
    files: Change[],
    report?: { summary: string; evidence: string },
  ) {
    const { w, worker } = this.acpWorkspace(identity, id);
    const owned = paths(w);
    validatePatch(files, owned);
    const where = local(w);
    const commit = () => {
      const submission = this.seal(worker, id, files, true);
      if (!report) return submission;
      const receipt = this.db.finishInTransaction(
        identity,
        id,
        "completed",
        report.summary,
        report.evidence,
      );
      return { ...submission, ...receipt };
    };
    const prev = this.latest(id);
    if (prev?.final) {
      assertSnapshot(w, where, ordered(files));
      return this.db.transaction(() => {
        this.acpWorkspace(identity, id);
        return commit();
      });
    }
    // Validate the full checkout before taking a write lock. Recheck each
    // destination and the grant under the lock. Undo writes if sealing fails.
    assertSnapshot(w, where, []);
    for (const f of files) {
      if (readOwned(where.location, f.path, owned) === f.content)
        throw Error("Empty change.");
    }
    const before = checkDestination({ ...w, root: where.location }, files);
    let undo: (() => void) | undefined;
    try {
      return this.db.transaction(() => {
        this.acpWorkspace(identity, id);
        if (this.latest(id)?.final) throw Error("Submission already sealed.");
        undo = publish(where.location, files, before);
        for (const f of files)
          if (readOwned(where.location, f.path, owned) !== f.content)
            throw Error("Workspace write mismatch.");
        this.acpWorkspace(identity, id);
        return commit();
      });
    } catch (error) {
      undo?.();
      throw error;
    }
  }
  upload(
    identity: (id: number) => string,
    id: number,
    base: string,
    tree: string,
    files: Change[],
    final: boolean,
  ) {
    return this.db.transaction(() => {
      const actor = identity(id),
        w = this.workspace(id);
      if (
        w.kind !== "cloud_sandbox" ||
        w.base !== base ||
        w.tree !== tree ||
        this.context(id).worker !== actor
      )
        throw Error("Wrong cloud base or identity.");
      return this.seal(actor, id, files, final);
    });
  }
  private seal(actor: string, id: number, files: Change[], final: boolean) {
    const c = this.context(id),
      w = this.workspace(id);
    if (
      (actor !== c.worker && actor !== c.reviewer) ||
      c.attempt_id !== id ||
      c.outcome !== null ||
      !["running", "blocked"].includes(c.state) ||
      w.retired !== null
    )
      throw Error("Expected current running attempt.");
    validatePatch(files, paths(w));
    const patch = JSON.stringify(ordered(files)),
      hash = digest(patch);
    const prev = this.latest(id);
    if (prev?.digest === hash && prev.final === Number(final))
      return receipt(prev);
    if (prev?.final) throw Error("Submission already sealed.");
    this.db.run(
      "INSERT OR REPLACE INTO submissions VALUES(?,?,?,?,?)",
      id,
      hash,
      patch,
      Number(final),
      this.db.now(),
    );
    this.db.event(
      c.owner,
      c.task_id,
      id,
      final ? "submitted" : "checkpoint",
      hash,
    );
    return receipt({ patch, digest: hash, final: Number(final) });
  }
  private inputs(actor: string, ids: number[], accepted = false) {
    if (!ids.length || ids.length > 64 || new Set(ids).size !== ids.length)
      throw Error("Expected distinct attempts.");
    const first = this.context(ids[0]),
      base = this.workspace(ids[0]);
    this.trust(base);
    if (accepted && first.objective_id !== null) {
      const objective = this.db.one<{ state: string }>(
        "SELECT state FROM tasks WHERE id=?",
        first.objective_id,
      );
      if (
        !objective ||
        !["review", "done"].includes(objective.state) ||
        JSON.stringify(this.managedChildren(first.objective_id)) !==
          JSON.stringify(ids)
      )
        throw Error(
          "Apply the full submitted objective, not an intermediate candidate.",
        );
    }
    const variants = new Map<string, Change[]>();
    for (const id of ids) {
      const c = this.context(id),
        w = this.workspace(id),
        s = this.latest(id);
      if (
        actor !== c.reviewer ||
        first.objective_id !== c.objective_id ||
        c.attempt_id !== id ||
        c.outcome !== "completed" ||
        !(c.state === "done" || (!accepted && c.state === "review")) ||
        !s?.final ||
        w.root !== base.root ||
        w.base !== base.base ||
        w.tree !== base.tree ||
        digest(s.patch) !== s.digest
      )
        throw Error(
          "Require current successful attempts in one review scope and base.",
        );
      for (const change of decode(s.patch)) {
        const options = variants.get(change.path) ?? [];
        if (!options.some((o) => o.content === change.content))
          options.push(change);
        variants.set(change.path, options);
      }
    }
    return { base, variants, owner: first.owner };
  }
  managedChildren(objectiveId: number) {
    return this.db
      .all<{ id: number }>(
        `SELECT w.attempt_id AS id FROM workspaces w
      JOIN tasks t ON t.attempt_id=w.attempt_id
      WHERE t.objective_id=? AND t.state='done' ORDER BY w.attempt_id`,
        objectiveId,
      )
      .map((row) => row.id);
  }
  integrate(
    actor: string,
    attemptIds: number[],
    resolutions: Resolution[] = [],
    combineTests = false,
  ) {
    const ids = [...attemptIds].sort((a, b) => a - b);
    const { base, variants, owner } = this.inputs(actor, ids);
    const conflicts = [...variants]
      .filter(([, v]) => v.length > 1)
      .map(([p]) => p);
    if (combineTests) {
      if (resolutions.length || !conflicts.length)
        throw Error("Choose one resolution method.");
      const existing = baseline(base);
      resolutions = conflicts.map((path) => {
        const bodies = variants.get(path) ?? [];
        const imports = bodies[0]?.content?.match(
          /^(?:import [^\n]+;\n)+\n(?=test\()/,
        )?.[0];
        if (
          existing.has(path) ||
          !imports ||
          !path.endsWith(".test.mjs") ||
          bodies.some((f) => !f.content?.startsWith(`${imports}test(`))
        )
          throw Error("Incompatible test files. Supply reviewed resolutions.");
        return {
          path,
          content:
            imports +
            bodies.map((f) => f.content?.slice(imports.length)).join("\n"),
        };
      });
    }
    if (conflicts.length && !resolutions.length) return { conflicts };
    if (
      resolutions.length !== conflicts.length ||
      !conflicts.every((p) => resolutions.some((r) => r.path === p))
    )
      throw Error("Resolve exactly the conflicting paths.");
    const files = ordered(
      [...variants].map(
        ([p, v]) => resolutions.find((r) => r.path === p) ?? v[0],
      ),
    );
    validatePatch(files, [...variants.keys()]);
    const patch = JSON.stringify(files),
      hash = digest(patch),
      inputs = JSON.stringify(ids);
    const prior = this.db.one<Candidate>(
      "SELECT * FROM integrations WHERE reviewer=? AND inputs=? AND digest=? AND (retired IS NULL OR applied IS NOT NULL)",
      actor,
      inputs,
      hash,
    );
    if (prior) return this.describe(actor, prior.id);
    const where = provision(base);
    let id: number;
    try {
      materialize(where.location, files);
      assertSnapshot(base, where, files);
      id = this.db.transaction(() => {
        this.inputs(actor, ids);
        const result = this.db.run(
          "INSERT INTO integrations(reviewer,inputs,digest,patch,location,identity) VALUES(?,?,?,?,?,?)",
          actor,
          inputs,
          hash,
          patch,
          where.location,
          where.identity,
        );
        this.db.event(
          owner,
          null,
          null,
          "integrated",
          `${inputs} ${hash} resolved ${JSON.stringify(conflicts)}`,
        );
        return Number(result.lastInsertRowid);
      });
    } catch (error) {
      discardNew(base, where.location);
      throw error;
    }
    return this.describe(actor, id);
  }
  private candidate(actor: string, id: number) {
    const item = this.db.one<Candidate>(
      "SELECT * FROM integrations WHERE id=?",
      id,
    );
    if (!item) throw Error("Integration missing.");
    const ids: number[] = JSON.parse(item.inputs);
    const c = this.context(ids[0]);
    if (actor !== item.reviewer && actor !== c.owner)
      throw Error("Integration outside scope.");
    if (digest(item.patch) !== item.digest)
      throw Error("Integration digest mismatch.");
    return { item, ids, base: this.workspace(ids[0]), owner: c.owner };
  }
  describe(actor: string, id: number) {
    const { item, ids } = this.candidate(actor, id);
    return {
      integrationId: id,
      attemptIds: ids,
      directory: item.location,
      digest: item.digest,
      verification: this.verified(id) ? item.verification : null,
      applied: item.applied !== null,
      retired: item.retired !== null,
    };
  }
  private binding(item: Candidate): VerificationBinding {
    const ids: number[] = JSON.parse(item.inputs);
    const { base, tree } = this.workspace(ids[0]);
    return {
      integrationId: item.id,
      base,
      tree,
      candidate: item.digest,
      inputs: ids.map((attemptId) => {
        const sub = this.latest(attemptId);
        if (!sub?.final || digest(sub.patch) !== sub.digest)
          throw Error("Submission changed.");
        return { attemptId, digest: sub.digest };
      }),
    };
  }
  private latestRun(id: number) {
    return this.db.one<{ id: number }>(
      "SELECT run AS id FROM verification_heads WHERE candidate=?",
      String(id),
    )?.id;
  }
  // Match the exact receipt issued by this board. Legacy free-form evidence
  // cannot authorize a new application, and an earlier pass cannot be replayed.
  verified(id: number) {
    const item = this.db.one<Candidate>(
      "SELECT * FROM integrations WHERE id=?",
      id,
    );
    if (!item?.verification || digest(item.patch) !== item.digest) return false;
    const run = this.latestRun(id);
    if (!run) return false;
    try {
      const source = this.receiptKey(run, item, item.verification);
      return Boolean(
        this.db.one(
          "SELECT 1 FROM operation_sources WHERE kind='verified' AND source=?",
          source,
        ),
      );
    } catch {
      return false;
    }
  }
  private receiptKey(run: number, item: Candidate, evidence: string) {
    return (
      "verification:" +
      digest(JSON.stringify([run, item.reviewer, this.binding(item), evidence]))
    );
  }
  async verify(actor: string, id: number, request: VerificationRequest) {
    const { item, owner, run } = this.db.transaction(() => {
      const { item, owner } = this.candidate(actor, id);
      if (item.retired !== null || item.applied !== null)
        throw Error("Integration closed.");
      this.db.run("UPDATE integrations SET verification=NULL WHERE id=?", id);
      this.db.event(owner, null, null, "verification_started", String(id));
      const run = this.latestRun(id);
      if (!run) throw Error("Verification start was not recorded.");
      return { item, owner, run };
    });
    const started = performance.now();
    try {
      const time = budget(request.signal, request.timeoutMs);
      time.check();
      const ids: number[] = JSON.parse(item.inputs);
      const { base } = this.inputs(item.reviewer, ids);
      const initial = this.binding(item);
      const patch = decode(item.patch);
      assertSnapshot(base, item, patch);
      const evidence = await runVerification(
        item.location,
        request,
        time,
        () => {
          const snapshot = verificationExport(item.location);
          assertSnapshot(base, item, patch, snapshot.tree);
          return snapshot.data;
        },
      );
      assertSnapshot(base, item, patch);
      this.db.transaction(() => {
        const current = this.candidate(actor, id).item;
        if (
          this.latestRun(id) !== run ||
          current.reviewer !== item.reviewer ||
          current.location !== item.location ||
          current.identity !== item.identity ||
          JSON.stringify(this.binding(current)) !== JSON.stringify(initial)
        )
          throw Error("Verification superseded or inputs changed.");
        this.inputs(item.reviewer, ids);
        time.check();
        const receipt = JSON.stringify({
          version: 1,
          run,
          ...initial,
          ...evidence,
          durationMs: time.elapsed(),
        });
        if (
          !this.db.run(
            "UPDATE integrations SET verification=? WHERE id=? AND retired IS NULL AND applied IS NULL AND verification IS NULL",
            receipt,
            id,
          ).changes
        )
          throw Error("Integration closed.");
        this.db.event(
          owner,
          null,
          null,
          "verified",
          `${id} ${item.digest}`,
          this.receiptKey(run, current, receipt),
        );
        time.check();
      });
    } catch (error) {
      const reason =
        error instanceof VerificationError ? error.reason : "snapshot";
      this.db.event(
        owner,
        null,
        null,
        "verification_failed",
        JSON.stringify({
          integrationId: id,
          run,
          result: reason,
          durationMs: Math.ceil(performance.now() - started),
        }),
      );
      if (error instanceof VerificationError) throw error;
      throw new Error(
        "Verification failed: snapshot, inputs or integration changed.",
      );
    }
    return this.describe(actor, id);
  }
  apply(actor: string, id: number, hash: string) {
    const { item, ids, base, owner } = this.candidate(actor, id);
    if (actor !== owner || item.digest !== hash)
      throw Error("Only the owner can apply the reviewed digest.");
    if (item.applied !== null) return this.describe(actor, id);
    if (item.retired !== null || !this.verified(id))
      throw Error("Verified integration required.");
    this.inputs(item.reviewer, ids, true);
    const patch = decode(item.patch);
    assertSnapshot(base, item, patch);
    const before = checkDestination(base, patch);
    let undo: (() => void) | undefined;
    try {
      this.db.transaction(() => {
        this.inputs(item.reviewer, ids, true);
        if (!this.verified(id)) throw Error("Verified integration required.");
        if (
          !this.db.run(
            "UPDATE integrations SET applied=? WHERE id=? AND verification=? AND applied IS NULL AND retired IS NULL",
            this.db.now(),
            id,
            item.verification,
          ).changes
        )
          throw Error("Integration no longer applicable.");
        undo = publish(base.root, patch, before);
        this.db.event(owner, null, null, "applied", `${id} ${hash}`);
      });
    } catch (error) {
      undo?.();
      throw error;
    }
    return this.describe(actor, id);
  }
  cleanup(
    actor: string,
    target: { attemptId?: number; integrationId?: number },
    stopped: boolean,
  ) {
    if (!stopped || Boolean(target.attemptId) === Boolean(target.integrationId))
      throw Error("Choose one stopped workspace.");
    if (target.integrationId) {
      const id = target.integrationId,
        { item, base } = this.candidate(actor, id);
      this.trust(base);
      if (item.retired === null) {
        retire(base, item, decode(item.patch));
        this.db.run(
          "UPDATE integrations SET retired=? WHERE id=?",
          this.db.now(),
          id,
        );
      }
      return this.describe(actor, id);
    }
    const id = target.attemptId as number;
    const c = this.context(id),
      w = this.workspace(id);
    if (actor !== c.reviewer || !c.outcome)
      throw Error("Reviewer must confirm a closed attempt.");
    if (
      this.db.one(
        "SELECT 1 FROM acp_runs WHERE attempt=? AND expires>?",
        id,
        this.db.now(),
      )
    )
      throw Error("Wait for the local Worker to exit before cleanup.");
    this.trust(w);
    if (w.retired === null) {
      const s = this.latest(id);
      if (w.location) retire(w, local(w), s ? decode(s.patch) : []);
      this.db.run(
        "UPDATE workspaces SET retired=? WHERE attempt_id=?",
        this.db.now(),
        id,
      );
    }
    return this.inspect(actor, id);
  }
}
