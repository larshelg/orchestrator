import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  chmodSync,
  copyFileSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, isAbsolute, join, relative } from "node:path";

export type Base = {
  root: string;
  base: string;
  tree: string;
  manifest?: string | null;
};
export type Location = { location: string; identity: string };
export type Change = { path: string; content: string | null };
export const digest = (s: string) =>
  createHash("sha256").update(s).digest("hex");
export const generated = new Set([
  "node_modules",
  "dist",
  ".pnpm-store",
  ".skybridge",
  ".vercel",
  "tsconfig.tsbuildinfo",
]);
export const privateName = (name: string) =>
  /^\.(git|codex|coordinator|ssh|aws|npmrc|env(?:\..*)?)$/i.test(name);
export const gitBytes = (dir: string, ...args: string[]) =>
  execFileSync(
    "git",
    [
      "--literal-pathspecs",
      "-C",
      dir,
      "-c",
      "core.hooksPath=/dev/null",
      ...args,
    ],
    {
      maxBuffer: 16 * 1024 * 1024,
      stdio: ["ignore", "pipe", "pipe"],
    },
  );

export const git = (dir: string, ...args: string[]) =>
  gitBytes(dir, ...args).toString("utf8");

export const limits = { paths: 64, pathChars: 400, patchBytes: 256 * 1024 };
export function aliases(a: string, b: string) {
  const left = a.split("/"),
    right = b.split("/");
  for (let i = 0; i < Math.min(left.length, right.length); i++) {
    if (left[i].toLowerCase() !== right[i].toLowerCase()) return false;
    if (left[i] !== right[i]) return true;
  }
  return true;
}
export function validatePaths(paths: string[]) {
  if (
    !paths.length ||
    paths.length > limits.paths ||
    new Set(paths.map((p) => p.toLowerCase())).size !== paths.length
  )
    throw Error(
      "Expected 1 to 64 distinct owned files. Split larger assignments.",
    );
  for (const p of paths) {
    if (
      p.length > limits.pathChars ||
      p
        .split("/")
        .some(
          (n) =>
            !/^[-a-zA-Z0-9_.@ [\]]+$/.test(n) ||
            n.trim() !== n ||
            Buffer.byteLength(n) > 255 ||
            n.endsWith(".") ||
            privateName(n) ||
            generated.has(n.toLowerCase()),
        ) ||
      paths.some((other) => other !== p && aliases(other, p))
    )
      throw Error(
        "Unsafe or overlapping workspace path. Use exact, distinct relative file names with consistent case.",
      );
  }
}
export function validatePatch(files: Change[], paths: string[]) {
  if (
    files.some((f) =>
      Object.keys(f).some(
        (key) => !["path", "content", "sha256"].includes(key),
      ),
    )
  )
    throw Error(
      "Unsupported patch metadata. Use full text or null on owned paths, without rename or mode fields.",
    );
  validatePaths(files.map((f) => f.path));
  if (Buffer.byteLength(JSON.stringify(files)) > limits.patchBytes)
    throw Error(
      "Patch exceeds 256 KiB. Split the change into smaller reviewed submissions.",
    );
  for (const { path, content } of files) {
    if (!paths.includes(path))
      throw Error(`Change outside owned paths: ${path}`);
    if (
      content !== null &&
      (content.includes("\0") || Buffer.from(content).toString() !== content)
    )
      throw Error("Expected UTF-8 text.");
  }
}
type ExportFile = [string, number, string];
function scan(dir: string, copy?: string, pack?: ExportFile[]) {
  const files = new Map<string, string>();
  let size = 0;
  function walk(prefix: string) {
    for (const name of readdirSync(join(dir, prefix)).sort()) {
      if (!prefix && (generated.has(name) || name === ".git")) continue;
      const p = prefix ? `${prefix}/${name}` : name;
      if (privateName(name))
        throw Error(`Private or nested repository path in snapshot: ${p}`);
      const file = join(dir, p),
        s = lstatSync(file);
      if (s.isDirectory()) {
        walk(p);
        continue;
      }
      if (!s.isFile()) throw Error(`Unsupported link or special file: ${p}`);
      size += s.size;
      if (
        pack &&
        (pack.length >= 4096 || size > 16 * 1024 * 1024 || s.nlink !== 1)
      )
        throw Error("Unsupported verification export.");
      const bytes = readFileSync(file);
      if (pack)
        pack.push([
          p,
          s.mode & 0o111 ? 0o755 : 0o644,
          bytes.toString("base64"),
        ]);
      const hash = createHash("sha1")
        .update(`blob ${bytes.length}\0`)
        .update(bytes)
        .digest("hex");
      files.set(p, `${s.mode & 0o111 ? "100755" : "100644"} ${hash}`);
      if (copy) {
        mkdirSync(dirname(join(copy, p)), { recursive: true });
        copyFileSync(file, join(copy, p));
      }
    }
  }
  walk("");
  return files;
}
const snapshotHash = (files: Map<string, string>) =>
  digest(JSON.stringify([...files]));
export function verificationExport(dir: string) {
  const files: ExportFile[] = [];
  const tree = snapshotHash(scan(dir, undefined, files));
  return { tree, data: JSON.stringify(files) };
}
export function source(root: string | undefined, plain: boolean): Base {
  if (!root || !isAbsolute(root))
    throw Error(
      "Set an absolute COORDINATOR_WORKSPACE_ROOT on the local server.",
    );
  root = realpathSync(root);
  if (plain) {
    if (lstatSync(join(root, ".git"), { throwIfNoEntry: false }))
      throw Error("Use a Git worktree for a repository.");
    const files = scan(root);
    const base = snapshotHash(files);
    return { root, base, tree: base, manifest: JSON.stringify([...files]) };
  }
  if (realpathSync(git(root, "rev-parse", "--show-toplevel").trim()) !== root)
    throw Error("Expected repository root.");
  const [base, tree] = git(root, "rev-parse", "HEAD", "HEAD^{tree}")
    .trim()
    .split("\n");
  if (!/^[a-f0-9]{40}$/.test(base))
    throw Error("Expected Git SHA-1 repository.");
  return { root, base, tree };
}
export function baseline(b: Base) {
  if (b.base === b.tree) {
    const files = new Map<string, string>(JSON.parse(b.manifest ?? "[]"));
    if (snapshotHash(files) !== b.base) throw Error("Source snapshot changed.");
    return files;
  }
  const files = new Map<string, string>();
  for (const row of git(b.root, "ls-tree", "-rz", b.tree)
    .split("\0")
    .filter(Boolean)) {
    const match = /^(100644|100755) blob ([0-9a-f]{40})\t(.+)$/s.exec(row);
    if (!match) throw Error("Unsupported Git entry.");
    files.set(match[3], `${match[1]} ${match[2]}`);
  }
  return files;
}
function identity(dir: string) {
  const s = lstatSync(dir);
  if (!s.isDirectory() || realpathSync(dir) !== dir)
    throw Error("Workspace directory replaced.");
  return `${s.dev}:${s.ino}`;
}
export function checkLocation(b: Base, where: Location) {
  const dir = where.location;
  if (identity(dir) !== where.identity)
    throw Error("Workspace directory replaced.");
  if (
    b.base === b.tree &&
    lstatSync(join(dir, ".git"), { throwIfNoEntry: false })
  )
    throw Error("Unexpected Git metadata in directory copy.");
  if (b.base !== b.tree) {
    if (
      git(dir, "rev-parse", "HEAD").trim() !== b.base ||
      realpathSync(git(dir, "rev-parse", "--show-toplevel").trim()) !== dir ||
      git(dir, "diff", "--cached", "--name-only").trim() ||
      git(dir, "branch", "--show-current").trim()
    )
      throw Error(
        "Expected detached, unstaged checkout at recorded base. Staged edits and renames are unsupported.",
      );
  }
  return dir;
}
export function provision(b: Base) {
  const dir = mkdtempSync(join(realpathSync(tmpdir()), "coordinator-ws-"));
  try {
    if (b.base === b.tree) {
      if (!relative(b.root, dir).startsWith(".."))
        throw Error("Workspace cannot be inside source.");
      if (snapshotHash(scan(b.root, dir)) !== b.base)
        throw Error("Source snapshot changed.");
    } else git(b.root, "worktree", "add", "--detach", dir, b.base);
    const where = { location: dir, identity: identity(dir) };
    if (collect(b, where, []).length)
      throw Error("Unexpected changes in checkout.");
    return where;
  } catch (error) {
    discardNew(b, dir);
    throw error;
  }
}
// Only used before a freshly created checkout has been handed to a caller.
export function discardNew(b: Base, dir: string) {
  if (
    b.base !== b.tree &&
    lstatSync(join(dir, ".git"), { throwIfNoEntry: false })
  )
    git(b.root, "worktree", "remove", "--force", dir);
  else rmSync(dir, { recursive: true, force: true });
}
function safeFile(dir: string, path: string) {
  let file = dir;
  for (const name of path.split("/")) {
    file = join(file, name);
    const info = lstatSync(file, { throwIfNoEntry: false });
    if (
      info &&
      (info.isSymbolicLink() ||
        (file === join(dir, path)
          ? !info.isFile() || info.nlink !== 1
          : !info.isDirectory()))
    )
      throw Error(`Unsafe file or parent: ${path}`);
  }
  return file;
}
function read(dir: string, path: string) {
  const file = safeFile(dir, path);
  if (!lstatSync(file, { throwIfNoEntry: false })) return null;
  const bytes = readFileSync(file);
  if (!bytes.equals(Buffer.from(bytes.toString())) || bytes.includes(0))
    throw Error("Expected UTF-8 text.");
  return bytes.toString();
}
// An ACP path is always relative to the recorded worktree. Require exact
// spelling even on case-insensitive volumes, including parent directories.
export function readOwned(dir: string, path: string, owned: string[]) {
  validatePaths([path]);
  if (!owned.includes(path)) throw Error("Outside assigned files.");
  safeFile(dir, path);
  let parent = dir;
  for (const part of path.split("/")) {
    const next = join(parent, part);
    const info = lstatSync(next, { throwIfNoEntry: false });
    if (!info) return null;
    if (!readdirSync(parent).includes(part))
      throw Error("Workspace path alias.");
    if (info.isFile() && info.size > limits.patchBytes)
      throw Error("File too large.");
    parent = next;
  }
  return read(dir, path);
}
export function collect(
  b: Base,
  where: Location,
  paths: string[],
  expectedTree?: string,
) {
  const dir = checkLocation(b, where),
    before = baseline(b),
    after = scan(dir);
  if (expectedTree && snapshotHash(after) !== expectedTree)
    throw Error("Verification export changed.");
  const patch: Change[] = [];
  for (const path of [...new Set([...before.keys(), ...after.keys()])].sort()) {
    const a = before.get(path),
      z = after.get(path);
    if (a === z) continue;
    if (!paths.includes(path))
      throw Error(`Change outside owned paths: ${path}`);
    if (z && z.slice(0, 6) !== (a?.slice(0, 6) ?? "100644"))
      throw Error(
        "Mode change not supported. Preserve existing executable bits and add regular non-executable files.",
      );
    patch.push({ path, content: read(dir, path) });
  }
  if (patch.length) validatePatch(patch, paths);
  return patch;
}
function put(dir: string, change: Change, exclusive = false) {
  const file = safeFile(dir, change.path);
  if (change.content === null) rmSync(file);
  else {
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, change.content, { flag: exclusive ? "wx" : "w" });
  }
}
export function materialize(dir: string, patch: Change[]) {
  for (const change of patch) put(dir, change);
}
export function assertSnapshot(
  b: Base,
  where: Location,
  patch: Change[],
  expectedTree?: string,
) {
  const actual = collect(
    b,
    where,
    patch.map((f) => f.path),
    expectedTree,
  );
  if (JSON.stringify(actual) !== JSON.stringify(patch))
    throw Error("Workspace changed since collection.");
}
export function checkDestination(b: Base, patch: Change[]) {
  const same = source(b.root, b.base === b.tree);
  if (same.base !== b.base || same.tree !== b.tree)
    throw Error("Destination moved.");
  if (
    b.base !== b.tree &&
    git(
      b.root,
      "diff",
      "--cached",
      "--name-only",
      "--",
      ...patch.map((f) => f.path),
    ).trim()
  )
    throw Error("Staged destination change.");
  const files = baseline(b);
  return patch.map(({ path }) => {
    const original = files.get(path);
    const content = read(b.root, path);
    const file = join(b.root, path);
    if (original) {
      const expected =
        b.base === b.tree ? content : git(b.root, "show", `${b.base}:${path}`);
      if (
        content === null ||
        content !== expected ||
        Boolean(lstatSync(file).mode & 0o111) !== original.startsWith("100755")
      )
        throw Error(`Destination changed: ${path}`);
    } else if (content !== null) throw Error(`Destination exists: ${path}`);
    return {
      path,
      content,
      mode: content === null ? null : lstatSync(file).mode,
    };
  });
}
export function publish(
  dir: string,
  patch: Change[],
  before: ReturnType<typeof checkDestination>,
) {
  let written = 0;
  function rollback() {
    while (written > 0) {
      const old = before[--written];
      put(dir, old);
      if (old.mode !== null) chmodSync(join(dir, old.path), old.mode);
    }
  }
  try {
    for (const [index, file] of patch.entries()) {
      if (read(dir, file.path) !== before[index].content)
        throw Error("Destination changed during apply.");
      put(dir, file, before[index].content === null);
      written++;
    }
    return rollback;
  } catch (error) {
    rollback();
    throw error;
  }
}
export function retire(b: Base, where: Location, patch: Change[]) {
  assertSnapshot(b, where, patch);
  if (b.base === b.tree) rmSync(where.location, { recursive: true });
  else {
    // Only undo the exact bytes already stored in SQLite. Let Git refuse a
    // dirty or locked checkout instead of forcing removal.
    const original = baseline(b);
    for (const { path, content } of patch) {
      if (read(where.location, path) !== content)
        throw Error("Workspace changed before cleanup.");
      if (original.has(path))
        git(where.location, "restore", "--worktree", "--", path);
      else rmSync(safeFile(where.location, path));
    }
    git(b.root, "worktree", "remove", where.location);
  }
}
