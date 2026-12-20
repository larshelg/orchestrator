import { lstatSync, readdirSync, realpathSync, readFileSync } from "node:fs";
import { join, isAbsolute } from "node:path";
import { isUtf8 } from "node:buffer";
import type { Store } from "./store.js";
import {
  type Base,
  source,
  generated,
  privateName,
  gitBytes,
  validatePaths,
  aliases,
  limits,
} from "./workspace-files.js";

export type WorkspaceRequest = {
  kind: "local_worktree" | "isolated_directory" | "cloud_sandbox";
  paths: string[];
  base?: string;
  sharedPaths?: string[];
};

const remedies = {
  root: "Configure an absolute, accessible workspace root on the local server.",
  git: "Use a Git repository root with a committed SHA-1 HEAD for local or cloud worktrees. For a plain folder use isolated_directory.",
  plain:
    "Use local_worktree for a Git checkout or supply a separate reviewed non-Git export.",
  source:
    "Check source permissions and Git metadata. Retry with a smaller reviewed snapshot if the index exceeds 16 MiB.",
  private:
    "Exclude private files and templates from a separately reviewed source export. Keep credentials out of the export.",
  mode: "Use regular files only. Exclude links, submodules, special files and nested repositories from the approved source.",
  generated: "Exclude tracked generated outputs from the approved base.",
  alias:
    "Use one exact spelling for each file and directory. Resolve case or file/directory collisions first.",
  unsafe:
    "Use literal relative file paths up to 400 characters without traversal, aliases, private or generated names.",
  count:
    "Specify 1 to 64 distinct, non-overlapping files. Split larger assignments.",
  bytes:
    "Select a smaller UTF-8 file. Full serialized changes must fit 256 KiB, including paths and JSON escaping.",
  binary:
    "Choose a UTF-8 text file without NUL bytes. Keep binary edits outside this assignment.",
  stale:
    "Requested base mismatch. Review the current base and obtain a fresh assignment approval.",
  overlap:
    "Choose disjoint files or wait for the active assignment. Only deliberate same-reviewer exact overlaps may use sharedPaths.",
  sharing:
    "List only owned files in sharedPaths. ACP reservations cannot be shared.",
};
type Problem = { code: keyof typeof remedies; path?: string; remedy: string };
type Report = {
  ready: boolean;
  kind: WorkspaceRequest["kind"];
  limits: typeof limits;
  issues: Problem[];
  issueCount: number;
  base?: string;
  tree?: string;
};
type Reservation = {
  reviewer: string;
  paths: string;
  base: string;
  acp: number;
};

export function conflicts(
  db: Store,
  actor: string,
  b: Base,
  request: WorkspaceRequest,
  exclude?: number,
) {
  // Include queued ACP work, which has a reservation but no checkout yet.
  const active = db.all<Reservation>(
    `
 SELECT t.reviewer,w.paths,w.base,r.id IS NOT NULL AS acp
 FROM workspaces w JOIN attempts a ON a.id=w.attempt_id JOIN tasks t ON t.id=a.task_id
 LEFT JOIN acp_runs r ON r.attempt=a.id
 WHERE w.root=? AND w.retired IS NULL AND a.ended_at IS NULL AND a.id<>?
 UNION ALL
 SELECT r.reviewer,json_extract(r.plan,'$.paths'),json_extract(r.plan,'$.base'),1
 FROM acp_runs r JOIN attempts a ON a.id=r.attempt
 WHERE json_extract(r.plan,'$.root')=? AND a.ended_at IS NULL AND a.id<>?
 AND NOT EXISTS(SELECT 1 FROM workspaces WHERE attempt_id=a.id)`,
    b.root,
    exclude ?? 0,
    b.root,
    exclude ?? 0,
  );
  const result = new Set<string>();
  for (const row of active) {
    const paths: string[] = JSON.parse(row.paths);
    for (const path of request.paths)
      for (const other of paths) {
        if (!aliases(path, other)) continue;
        if (
          path === other &&
          !row.acp &&
          row.reviewer === actor &&
          row.base === b.base &&
          request.sharedPaths?.includes(path)
        )
          continue;
        result.add(path);
      }
  }
  return result;
}

function inspect(
  root: string,
  plain: boolean,
  owned: string[],
  issue: (code: Problem["code"], path?: string) => void,
) {
  const entries = new Map<string, { path: string; directory: boolean }>();
  function record(path: string, directory: boolean) {
    const key = path.normalize("NFC").toLowerCase();
    const prior = entries.get(key);
    if (prior && (prior.path !== path || prior.directory !== directory)) {
      issue("alias", path);
      return;
    }
    entries.set(key, { path, directory });
  }
  function file(path: string, size: number, read: () => Buffer) {
    record(path, false);
    if (!owned.includes(path)) return;
    if (size > limits.patchBytes) {
      issue("bytes", path);
      return;
    }
    const bytes = read();
    if (bytes.includes(0) || !isUtf8(bytes)) issue("binary", path);
    else if (
      Buffer.byteLength(JSON.stringify([{ path, content: bytes.toString() }])) >
      limits.patchBytes
    )
      issue("bytes", path);
  }
  function walk(prefix: string) {
    for (const name of readdirSync(join(root, prefix))) {
      if (!prefix && generated.has(name)) continue;
      const path = prefix ? `${prefix}/${name}` : name;
      if (privateName(name)) {
        issue("private", path);
        continue;
      }
      const full = join(root, path);
      const stat = lstatSync(full);
      if (stat.isDirectory()) {
        record(path, true);
        walk(path);
      } else if (!stat.isFile() || stat.nlink !== 1) issue("mode", path);
      else file(path, stat.size, () => readFileSync(full));
    }
  }
  let base: Base | undefined;
  if (plain) walk("");
  else {
    base = source(root, false);
    const rows = gitBytes(root, "ls-tree", "-rlz", base.tree);
    if (!isUtf8(rows)) throw Error("Invalid Git paths");
    for (const row of rows.toString().split("\0")) {
      if (!row) continue;
      const match = /^(\d+) (\w+) ([0-9a-f]+) +([0-9]+|-)\t(.+)$/s.exec(row);
      if (!match) throw Error("Invalid tree entry");
      const [, mode, type, hash, size, path] = match;
      const parts = path.split("/");
      if (parts.some(privateName)) {
        issue("private", path);
        continue;
      }
      if (generated.has(parts[0])) {
        issue("generated", path);
        continue;
      }
      if (type !== "blob" || !["100644", "100755"].includes(mode)) {
        issue("mode", path);
        continue;
      }
      for (let i = 1; i < parts.length; i++)
        record(parts.slice(0, i).join("/"), true);
      file(path, Number(size), () => gitBytes(root, "cat-file", "blob", hash));
    }
  }
  for (const path of owned) {
    const parts = path.split("/");
    for (let i = 1; i <= parts.length; i++)
      record(parts.slice(0, i).join("/"), i !== parts.length);
  }
  return base;
}

export function preflight(
  db: Store,
  actor: string,
  root: string | undefined,
  request: WorkspaceRequest,
  exclude?: number,
) {
  db.reviewer(actor);
  const { kind, paths, sharedPaths = [] } = request;
  const report: Report = {
    kind,
    ready: false,
    limits,
    issues: [],
    issueCount: 0,
  };
  function issue(code: Problem["code"], path?: string) {
    report.issueCount++;
    if (report.issues.length < 12)
      report.issues.push({
        code,
        path: path?.replace(/\p{Cc}/gu, "?").slice(0, 400),
        remedy: remedies[code],
      });
  }
  let base: Base | undefined;
  try {
    validatePaths(paths);
  } catch {
    if (
      !paths.length ||
      paths.length > limits.paths ||
      new Set(paths).size !== paths.length
    )
      issue("count");
    else if (paths.some((path) => path.split("/").some(privateName)))
      issue("private");
    else issue("unsafe");
    return { report };
  }
  if (
    sharedPaths.length > paths.length ||
    sharedPaths.some((p) => !paths.includes(p))
  )
    issue("sharing");
  if (!root || !isAbsolute(root)) {
    issue("root");
    return { report };
  }
  try {
    root = realpathSync(root);
    const plain = kind === "isolated_directory";
    const repo = Boolean(
      lstatSync(join(root, ".git"), { throwIfNoEntry: false }),
    );
    if (repo === plain) {
      issue(plain ? "plain" : "git");
      return { report };
    }
    base = inspect(root, plain, paths, issue);
    if (plain && !report.issueCount) base = source(root, true);
  } catch {
    issue("source");
  }
  if (base) {
    report.base = base.base;
    report.tree = base.tree;
    if (request.base !== undefined && request.base !== base.base)
      issue("stale");
    for (const path of conflicts(db, actor, base, request, exclude))
      issue("overlap", path);
  }
  report.ready = Boolean(base) && !report.issueCount;
  return { report, base };
}

export function requireReady({ report, base }: ReturnType<typeof preflight>) {
  if (!report.ready || !base) {
    const bad = report.issues[0];
    throw Error(
      `Workspace preflight failed (${bad.code})${bad.path ? ` ${bad.path}` : ""}. ${bad.remedy}`,
    );
  }
  return base;
}
