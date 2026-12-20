// 8.2A research fixture only. Never accept user code, host mounts or a live
// Coordinator path. The operator must explicitly choose image preparation.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { z } from "zod";

const digest =
  "sha256:5dda816445facf5f7282dc7689a333278834c74265ba25db2e2eb90509e3a9dd";
const image = `docker.io/library/alpine@${digest}`;
const user = "65534:65534";
const msb = join(homedir(), ".microsandbox/bin/msb");
const [mode, source, ...extra] = process.argv.slice(2);
assert(
  process.platform === "darwin" && process.arch === "arm64",
  "This fixture targets Apple Silicon.",
);
assert(
  !extra.length &&
    ((mode === "--pull" && source === undefined) ||
      (mode === "--cached" &&
        source &&
        /^\/private\/tmp\/c8a\.[a-zA-Z0-9]+\/m$/.test(source) &&
        realpathSync(source) === source)),
  "Use --pull to fetch the pinned image or --cached with a dedicated temporary Alpine cache.",
);
const name = `c8a-${randomUUID().slice(0, 8)}`;
const root = mkdtempSync("/private/tmp/c8a.");
const home = join(root, "m");
const env = {
  HOME: root,
  MSB_HOME: home,
  TMPDIR: join(root, "tmp"),
  PATH: "/usr/bin:/bin:/usr/sbin:/sbin",
  LC_ALL: "C",
};
const file = join(root, "candidate.sh");
const canary = join(root, "host-only");
const marker = randomUUID();
const candidate = `#!/bin/sh
set -eu
result=$((4+6+8))
if [ "$result" = "$1" ]; then
    echo "PASS $result"
else
    echo "FAIL expected $1, got $result"
    exit 17
fi
`;
const inputDigest = createHash("sha256").update(candidate).digest("hex");
function invoke(args, timeout = 10000, maxBuffer = 64 * 1024) {
  return spawnSync(msb, args, {
    cwd: root,
    env,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    timeout,
    maxBuffer,
    killSignal: "SIGKILL",
  });
}
function check(result, expected = 0) {
  if (result.error) throw result.error;
  assert.equal(result.status, expected, result.stderr.slice(0, 400));
  return result.stdout.trim();
}
const cli = (...args) => check(invoke(args));
const json = (...args) => JSON.parse(cli(...args, "--format", "json"));
const guest = (cmd, seconds = 5, stream = false) => [
  "exec",
  ...(stream ? ["--stream"] : []),
  "--user",
  user,
  "--timeout",
  `${seconds}s`,
  name,
  "--",
  "/bin/sh",
  "-ec",
  cmd,
];
const run = (cmd) => cli(...guest(cmd));
const list = () => z.array(z.object({ name: z.string() })).parse(json("list"));
const empty = z.array(z.unknown()).length(0);
const policy = z.object({
  status: z.literal("Running"),
  config: z.object({
    manifest_digest: z.literal(digest),
    pull_policy: z.literal("Never"),
    runtime: z.object({ user: z.literal(user) }),
    image: z.object({
      Oci: z.object({
        reference: z.literal(image),
        upper_size_mib: z.literal(128),
      }),
    }),
    resources: z.object({ cpus: z.literal(1), memory_mib: z.literal(256) }),
    lifecycle: z.object({ max_duration_secs: z.literal(120) }),
    mounts: z.array(
      z.object({ type: z.literal("Tmpfs"), guest: z.literal("/tmp") }),
    ),
    patches: empty,
    env: z.array(z.object({ key: z.literal("PATH") })),
    network: z.object({
      policy: z.object({
        default_egress: z.literal("deny"),
        default_ingress: z.literal("deny"),
        rules: empty,
      }),
      ports: empty,
      secrets: z.object({ secrets: empty }),
      trust_host_cas: z.literal(false),
    }),
  }),
});

let started = false;
let deadlineStart;
try {
  mkdirSync(env.TMPDIR);
  assert.equal(cli("--version"), "msb 0.5.10");
  if (mode === "--pull") check(invoke(["pull", image], 90000));
  else {
    // Copy only the fixture's prepared cache and metadata. Leave its control
    // sockets, guest state and installation behind.
    for (const dir of ["cache", "db"])
      cpSync(join(source, dir), join(home, dir), { recursive: true });
  }
  assert.deepEqual(list(), []);
  z.object({
    os: z.literal("linux"),
    architecture: z.literal("arm64"),
    digest: z.literal(digest),
  }).parse(json("image", "inspect", image));
  writeFileSync(file, candidate, { mode: 0o644 });
  writeFileSync(canary, marker, { mode: 0o600 });
  console.log(`Starting ${name} in temporary MSB_HOME=${home}`);
  started = true;
  check(
    invoke(
      [
        "create",
        "--name",
        name,
        "--pull",
        "never",
        "--no-net",
        "--cpus",
        "1",
        "--memory",
        "256M",
        "--user",
        user,
        "--max-duration",
        "120s",
        "--oci-upper-size",
        "128M",
        image,
      ],
      30000,
    ),
  );
  policy.parse(json("inspect", name));
  console.log(
    "Pinned Alpine guest, deny network in both directions, no host mounts or secrets.",
  );
  assert.equal(
    run("id -u; id -g; grep -c '^processor' /proc/cpuinfo"),
    "65534\n65534\n1",
  );
  const memory = Number(run("awk '/^MemTotal:/ {print $2}' /proc/meminfo"));
  assert(memory > 0 && memory <= 256 * 1024);
  z.object({ memory_limit_bytes: z.literal(256 * 1024 * 1024) }).parse(
    json("metrics", name),
  );
  console.log("Non-root, 1 CPU, guest KiB", memory);
  // /tmp is a fresh tmpfs. Preboot files there would be hidden.
  cli("copy", "--quiet", file, `${name}:/tmp/candidate.sh`);
  const verifyBytes = () =>
    assert.equal(
      run("sha256sum /tmp/candidate.sh"),
      `${inputDigest}  /tmp/candidate.sh`,
    );
  verifyBytes();
  assert.equal(
    run(`test ! -e ${canary}
 test ! -e /tmp/host-only
 test ! -w /tmp/candidate.sh
 test -z "$COORDINATOR_DB$CODEX_THREAD_ID$COORDINATOR_WORKSPACE_ROOT"
 echo absent`),
    "absent",
  );
  // Exercise both name resolution and direct TCP, without transmitting project data.
  assert.equal(
    run(`command -v wget >/dev/null
 command -v nc >/dev/null
 if wget -T 2 -q -O /dev/null http://example.com/; then exit 41; fi
 if nc -w 2 1.1.1.1 443 </dev/null; then exit 42; fi
 echo blocked`),
    "blocked",
  );
  console.log("Host canary absent. Public URL and direct TCP did not connect.");
  assert.equal(run("sh /tmp/candidate.sh 18"), "PASS 18");
  assert.equal(
    check(invoke(guest("sh /tmp/candidate.sh 19")), 17),
    "FAIL expected 19, got 18",
  );
  console.log("Expected exits 0 and 17. Input SHA-256", inputDigest);
  const excess = invoke(guest("head -c 32768 /dev/zero", 5, true), 8000, 4096);
  assert.equal(excess.error?.code, "ENOBUFS");
  verifyBytes();
  assert.equal(readFileSync(canary, "utf8"), marker);
  assert.equal(readFileSync(file, "utf8"), candidate);
  console.log("Rejected output above 4096 bytes. Input unchanged.");
  // msb 0.5.10 exec --timeout alone let a child finish after its parent
  // timed out. Bound the host client and discard the entire guest on exit.
  const timeout = guest(
    "echo started; (sleep 5; echo child) & wait; echo parent",
    10,
    true,
  );
  deadlineStart = performance.now();
  const late = invoke(timeout, 1000);
  assert.equal(late.error?.code, "ETIMEDOUT");
  assert.equal(late.stdout.trim(), "started");
  console.log(
    "Host deadline after ms",
    Math.round(performance.now() - deadlineStart),
  );
} finally {
  if (started) {
    if (deadlineStart !== undefined || list().some((row) => row.name === name))
      cli("remove", "--force", name);
    assert.deepEqual(list(), []);
    assert(!existsSync(join(home, "sandboxes", name)));
  }
  rmSync(root, { recursive: true, force: true });
  assert(!existsSync(root));
  console.log("Removed trial home", root);
}
const elapsed = Math.round(performance.now() - deadlineStart);
assert(elapsed >= 900 && elapsed < 3000, `Teardown took ${elapsed}ms`);
console.log("Host deadline including VM teardown ms", elapsed);
