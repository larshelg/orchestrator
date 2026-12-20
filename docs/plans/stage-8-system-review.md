---
id: "8"
title: System review and real-project delivery
status: in_progress
owner: director
depends_on: []
current_phase: "8.3"
---

# Stage 8 · System review and real-project delivery

## Objective and scope

Can a user give Coordinator one real objective in another repository and receive a change they can independently verify, without carrying messages between chats?

Start from the [installed 6H release](../reports/stage-6h-acp-adapters.md#project-upgrade-and-recovery). Use local Codex, a temporary board and an isolated copy of a separately approved project. Preserve the [review hierarchy](../architectur.md#who-makes-each-decision), explicit limits on chat creation and messaging, and the owner's final say over application. Keep new harnesses, live migrations, rollout, publishing and Stages 6F and 7 outside this proposal.

**Authorized scope.** The user approved the hybrid trust model, the 8.1 development pilot and the 8.2A Microsandbox rehearsal with official Alpine in a temporary cache. The user then approved the 8.2A.1 SDK and offline Node.js rehearsal in a temporary environment. The user authorized implementation and disposable verification of 8.2B. Later work, activation and untrusted execution remain proposed.

## Acceptance criteria

1. A real change outside Coordinator meets predeclared project checks and a user-visible acceptance test. An independent reviewer can reproduce the result from the recorded base and reviewed changes. The original checkout stays untouched.
2. After agreed setup, the user and Director relay zero assignment IDs, pairing codes, status updates or results. Count consent, setup, approvals and interventions separately. Report the actual isolation level of each participant.
3. An invalid, interrupted or stale verification cannot enable application. Ordinary board reads stay within a measured budget, and reviewers can find every pending decision and its evidence.
4. Reconnect, replay, recovery and migration tests preserve ownership, receipts and access decisions. A fresh checkout can run the supported automated checks and follow the quick start.

## Findings and proposed design

The supplied review describes 139 tests against an existing build. The [6H record](../reports/stage-6h-acp-adapters.md) includes several builds. The current baseline is below. Treat the reported self-review as a serious trust-model finding. This review did not attempt impersonation or inspect a live board.

| Report finding | What the current system establishes | Implementation |
| --- | --- | --- |
| 1 · Local Worker authority | [Desktop identity](../../src/server.ts) accepts a host-provided thread identity. [Registration and claims](../../src/store.ts) support a known identity without a pairing code and return the reviewer's ID. The [trusted local model](../../README.md) assumes shared OS access. A UUID routes work. It cannot establish independence from another process with the same authority. | 8.1 tests a dedicated connection. 8.5 covers Desktop integration. |
| 2 · Manual coordination and limited field evidence | [Stage 6](../reports/stage-6.md#live-desktop-replay) automated reminders and return delivery. The Director relayed assignments. Pairing is conditional. [5D](../reports/stage-5d.md#results) demonstrated real collaboration on controlled tasks. No full external-project delivery was established in the reviewed reports. | 8.4 measures the gap. 8.5 removes relays. 8.8 repeats the trial. |
| 3 · Board growth | [Board reads](../../src/store.ts) return histories within reviewer scope. [Fullscreen refresh](../../src/views/show-board.tsx) polls when visible and idle every 30 seconds. UI traffic and model tool results have different costs. Workers can be reused. Delegated objectives require fresh Orchestrators. | 8.6 budgets the entire response. 8.7 protects state. |
| 4 · Repository compatibility | [Snapshot scanning and owned paths](../../src/workspace-files.ts) enforce different rules. The 64-path and 256 KiB patch limits are real. [Integration](../../src/workspaces.ts) accepts explicit reviewed resolutions alongside a narrow add/add test helper. | 8.3 separates read eligibility from edit authorization. |
| 5 · Verification | The original [CLI](../../src/cli.ts) inherited most environment variables and had no deadline. Success recorded the command, arguments and exit code. [Workspaces](../../src/workspaces.ts) already clear old verification, check snapshots before and after, and bind application to a digest. | [8.2B](#bounded-runner-results) retains these checks and strengthens execution and evidence. |
| 6 · Tool exposure | The [35-tool project catalog](../../scripts/tools.json) includes the greeting and reviewer actions. Discovery differs from permission. [Stdio tests](../../test/stdio.test.mjs) already reject a Worker board read. [Cloud](../../src/cloud-tools.ts) and [ACP](../../src/acp-worker.ts) use scoped interfaces. | 8.5 separates discovery and enforcement. |

### Trust decision and project selection

**[Approved trust model](../../SPEC.md#stage-81--trust-and-acceptance).** For the initial local pilot, use trusted participants and trusted source code. Label a same-account review as a workflow decision. Require a human to independently verify the final change before accepting it for real use. If hostile or untrusted Workers are in scope, make isolation a prerequisite. Run the reviewer and its store outside the Worker's accessible environment, provide only attempt-scoped operations and keep the destination outside Worker reach. A different process, hidden tool or additional pairing prompt alone cannot establish this. Apply [least privilege and per-request authorization](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html). Revisit [pairing and reminder destinations](../findings.md#accessing-an-existing-board-from-another-chat) on reconnect.

**Which project proves this useful?** Choose a maintained repository with a real outstanding issue, a reproducible check and a behavior the owner can observe. Prefer a small fix and regression test with disjoint ownership. Establish a failing baseline and approve the data boundary before starting chats. A synthetic fallback can exercise mechanics but cannot satisfy the external-project criterion.

## Decision history

| Date | Decision or proposal | Reason and effect | Source |
| --- | --- | --- | --- |
| 2026-12-20 | Research the current system as Stage 8 | Turn the supplied review into testable changes. | User |
| 2026-12-20 | Prioritize trust, verification and a field trial before broad refactoring | Identify the first real blocker and avoid expanding provider scope. Keep Stage 7 independent. | Director proposal |
| 2026-12-20 | Keep Trusted mode, pilot Restricted connections and reserve Isolated for demonstrated containment. Split 8.1 into A–F. | Replaces the open trust question. Preserve direct Director development and current installation. The wider CI baseline remains proposed. | User approved the trust proposal |
| 2026-12-20 | Evaluate Microsandbox first for the verifier in 8.2. | Separate guest containment from MCP permissions. No runtime selection or installation yet. | User suggestion, Director recommendation |
| 2026-12-20 | Run 8.2A with official Alpine in a temporary cache and offline guests. | Limit the experiment to synthetic verification. Leave the existing Vercel Eve image and project installation alone. | User |
| 2026-12-20 | Require a host deadline and disposal of the entire guest. | A guest timeout still allowed a child to finish. A successful rehearsal does not enable Isolated mode. | [8.2A evidence](#microsandbox-rehearsal) |
| 2026-12-20 | Insert 8.2A.1 before 8.2B. | Check native SDK compatibility and offline Node.js verification before selecting the runner backend. Preserve the CLI rehearsal as the comparison. | User approved adding the phase |
| 2026-12-20 | Recommend the pinned 0.8.7 SDK, native runtime and independent CLI cleanup for the 8.2B prototype. | The installed 0.5.10 failed the SDK compatibility check. Validate elapsed time again before accepting a result. | [8.2A.1 evidence](#offline-nodejs-rehearsal) |
| 2026-12-20 | Implement 8.2B with trusted local profiles and explicit offline guest selection. | Exercise real CLI and SQLite behavior on disposable data. Simulate failure paths, then repeat verification and interruption with the matched pair. Never use the live board or change the installed release. | User approved 8.2B |

## Development checklist

### 8.1 · Hybrid trust pilot

- [x] **8.1A · Trust specification.** Document roles, control, execution and verification boundaries, operating modes and acceptance records in the [specification](../../SPEC.md#stage-81--trust-and-acceptance), [architecture](../architectur.md#trust-boundaries), [quick start](../../README.md) and reviewer skills. [Evidence](#restricted-pilot-results)
- [x] **8.1B · Worker catalog.** Provide a dedicated connection with five text operations or seven with an assigned worktree. Exercise each operation. Reject reviewer tools directly. [Evidence](#restricted-pilot-results)
- [x] **8.1C · Attempt authorization.** Bind the connection to one assignment, enforce expiry and revocation and invalidate previous connections. Deny unavailable protection before assigning. [Evidence](#restricted-pilot-results)
- [x] **8.1D · Control service prototype.** Retain SQLite in a trusted parent and connect a separate simulated Worker through private pipes. Keep reviewer operations and the database out of the Worker protocol. [Evidence](#restricted-pilot-results)
- [x] **8.1E · Evaluate isolation options.** Compare local process limits, local VMs and cloud execution. Define the proof required to enable Isolated mode. [Evaluation](#microsandbox-evaluation)
- [x] **8.1F · Trust regressions.** Test simultaneous grants, rejected scope, failure, correction, acceptance, duplicate decisions, supersession, reconnect, cancellation and unchanged protected state. [Evidence](#restricted-pilot-results)

### Proposed engineering baseline

- [ ] Add a clean-checkout CI job using the pinned package manager, frozen dependencies and `pnpm check`. Separate platform-specific checks and live trials. Show a failing regression blocks the job and no real credentials are needed.

### 8.2 · Make verification bounded and reproducible

- [x] **8.2A · Microsandbox rehearsal.** Check the pinned guest policy, synthetic host canary, blocked network probes, input integrity, expected pass and failure, output limits, host deadline and cleanup. [Evidence and limits](#microsandbox-rehearsal)

#### 8.2A.1 · Native TypeScript SDK and Node.js environment rehearsal

**Rehearsal complete.** [Results, limits and backend recommendation](#offline-nodejs-rehearsal). Can a TypeScript controller on this Mac use the Microsandbox SDK to verify a real Node.js project twice, offline, in fresh Linux guests? Use the [8.2A CLI replay](../../scripts/microsandbox-replay.mjs) as the control. Keep the SDK in a temporary host project and the toolchain and dependencies for verification inside the guest. Leave the Coordinator manifest, lockfile, installed runtime, regular Microsandbox home, live board and production verifier untouched.

- [x] **Identify the runtime.** Pin the SDK and its Apple Silicon native package. Compare the installed `msb 0.5.10` and matching firmware with the SDK-bundled pair in separate temporary homes. Record actual binary and firmware paths, versions or digests and host Node version. Require a successful create, inspect, execute and remove cycle for each combination claimed compatible. Report mismatches and silent fallback as failures for that combination.
- [x] **Prepare an offline environment.** Select an approved official Node.js 24 Linux ARM64 image by digest and pin pnpm to the [project version](../../package.json). In a separate preparation step, populate a guest-compatible store from the reviewed lockfile. Key the reusable inputs by image, architecture, tool versions and lockfile digest. Retain no credentials or writable project state.
- [x] **Verify real TypeScript.** Use a reviewed, sanitized export at a fixed revision. Prefer Coordinator's portable checks and record any platform-specific exclusions before launch. In a fresh non-root guest, confirm Node and pnpm versions, run `pnpm install --offline --frozen-lockfile`, then type-check, build and run the selected tests. Compare with a known-good baseline. Introduce one deliberate type or test failure and check that it cannot earn a successful receipt. A missing cached package must fail without network fallback.
- [x] **Measure reuse.** Record preparation, boot, install, checks, teardown and total time separately for a cold run and two fresh runs using the prepared inputs. Match candidate and lockfile digests and outcomes. Write a sentinel in one guest and confirm it is absent in the next. Reuse only immutable inputs. Never reuse a previous guest's writable layer.
- [x] **Repeat containment and cleanup checks.** Inspect the effective policy before copying data. Require no host mounts, secrets or published ports, explicit ingress and egress denial, a hidden host canary and bounded CPU, RAM, output and time. Repeat the [child timeout case](../findings.md#microsandbox-timeouts) and cancel an in-flight SDK call. Enforce the deadline from outside the SDK process. Verify guest removal and cleanup after success, failure, cancellation and timeout. Withhold success if cleanup is uncertain.
- [x] **Choose a backend for 8.2B.** Record a comparison of SDK and CLI results with the exact supported versions, timing evidence, interventions and remaining gaps. Recommend the SDK only for a verified combination that preserves all controls. If compatibility or cleanup fails, retain the CLI as a candidate and document the blocker. Never run the candidate directly on the host as a fallback.

**Evidence before execution.** The [Microsandbox TypeScript SDK guide](https://github.com/superradcompany/microsandbox/blob/main/sdk/node-ts/README.md) documents platform packages and runtime selection. A complete runtime under `MSB_HOME` can take precedence over bundled binaries. The [pnpm fetch](https://pnpm.io/cli/fetch) and [install](https://pnpm.io/cli/install) references describe lockfile preparation and offline installation. Worker isolation and production activation remain separate decisions.

#### 8.2B · Bounded verification runner

[Results and limits](#bounded-runner-results)

- [x] Use the 8.2A.1 backend decision to extract execution from [the CLI](../../src/cli.ts). Pass only approved environment values, a temporary home and explicit tool paths. Use approved commands, bounded output and a deadline with process-tree cleanup. Require a fresh VM per isolated check, host-enforced teardown on every exit and confirmed cleanup before success. Reject expired results even if a timer fired late. Bound the supervisor and reconcile leftover VMs after restart. Refuse an unavailable isolation policy without a host fallback. Keep untrusted execution disabled until the complete boundary is verified.
- [x] Bind the receipt to base, inputs, candidate digest, approved command profile, tool versions, duration, result and sanitized evidence. Exclude secrets and raw sensitive arguments. Preserve the existing snapshot and ownership checks.
- [x] Test a synthetic secret canary, a hanging child, nonzero exit, cancellation, modified candidate and stale inputs. Every failure leaves application disabled. Repeat a successful check independently. [Node's subprocess documentation](https://nodejs.org/api/child_process.html#synchronous-process-creation) explains why synchronous timeout alone is insufficient.

### 8.3 · Preflight ordinary repositories

- [ ] Report incompatible entries, ownership conflicts and size limits before allocating a Worker. Give a specific safe remedy. Test both Git and plain directories.
- [ ] Support literal brackets, scoped package names and spaces from assignment through collection, verification, application to a copy and cleanup. Preserve traversal, case collision, overlapping paths, symlink and private-file checks.
- [ ] Test an explicitly reviewed template policy or sanitized source export. Never assume a tracked template or `.npmrc` is safe. Keep unsupported entries out of Worker access. Require explicit conflict resolution outside the narrow `combineTests` case.
- [ ] Keep existing size limits and reject unsupported modes and rename semantics clearly. Record any real need to expand them before adding more patch formats.

### 8.4 · Measure the first external objective

- [ ] With separate authorization, use a disposable copy at a fixed revision, a fresh board, a Coordinator and two local Workers. Add an Orchestrator only if the objective needs one. Record pre-existing failures, expected behavior and acceptance checks first.
- [ ] Trace assignment, workspace preparation, delivery, receipt, review, verification and application to the copy. Count human and Director relays, setup steps, approval requests, retries, elapsed time and first intervention. Exclude identifiers, credentials and private prompts from the report.
- [ ] Record the first blocked step even if the trial fails. Turn it into a reproducible test and revisit the sequence before building more automation. A supervised baseline can inform design even when it fails final acceptance.

### 8.5 · Remove manual relays and narrow the tool catalog

- [ ] Reuse the existing assignment, [reminder](../../src/dispatcher.ts) and inbox paths. Deliver an authorized assignment only after workspace preparation. Reconcile uncertain delivery before retrying. Test loss of a response, duplicate reminders, an unavailable chat and a real blocker. Leave consent and reviewer decisions explicit.
- [ ] Prototype role-specific discovery on fresh and reconnected Desktop sessions. Check host caching and pre-registration behavior. If a shared catalog persists, test a dedicated Worker connection. Keep role checks at each action and preserve existing scoped ACP and cloud contracts.
- [ ] Move the greeting to a fixture. Update server registration, allowlists, view bundling, installation checks, skills and tests together. Verify the Worker catalog excludes reviewer actions and a direct unauthorized request still fails.

### 8.6 · Bound board reads and test the panel

- [ ] Query a reviewer-scoped summary directly. Page tasks, people, attempts, evidence, deliveries and events using stable cursors. Show counts, outstanding decisions and explicit continuation. Keep full history available on demand. Update both board tools, reviewer skills and CLI consumers with a compatibility test.
- [ ] Proposed budget: at most 32 KiB of serialized structured content for the default summary with 200 and 1,000 completed tasks plus fixed active work. Test large active queues, long evidence, concurrent updates and a quiet stalled attempt behind unrelated activity. No hidden urgent work, cross-reviewer data or unnecessary full-history reads.
- [ ] Add read-only archive filters for closed objectives and inactive sessions. Preserve history, role bindings and pending messages. Test refresh, pagination, filters, reconnect, workspace status, integration evidence and authorized inbox detail in the rendered board. Viewing leaves acknowledgments unchanged.

### 8.7 · Separate operational state and make upgrades explicit

- [ ] Map dependencies on events before any retention work. [Cloud grants](../../src/cloud-grants.ts) use approval and revocation generations. [The store](../../src/store.ts) uses events for attempt routing, recovery activity and hook deduplication. Derive current state independently of the displayed page. Keep historical events intact.
- [ ] Add a non-migrating status check and an explicit upgrade path with backup, version checks and rehearsal. Reuse the [rollback findings](../findings.md#what-survives-rollback). Test interruption, incompatible pins, state backfill, revocation, deduplication, recovery counts and unchanged reviewer visibility.
- [ ] Introduce typed states and extract board queries and transition rules in small changes. Retain SQLite constraints as independent enforcement. Test application and database behavior against the same allowed and rejected transitions. Type-check shared test fixtures incrementally.

### 8.8 · Make the workflow repeatable

- [ ] Give common failures stable, sanitized error codes and next actions. Distinguish a stale build, missing runner, permission decision, unsupported repository and timeout. Keep externally visible errors narrow. Test a missing executable and unsupported version without silently changing providers.
- [ ] Shorten the README to setup and one verified workflow. Link pilot runbooks and organize the specification by behavior. Define product, board owner and chat once. Preserve existing links. Use a single version source and map builds to revisions, schema and checks. Report obsolete installations without deleting pinned or recovery builds.
- [ ] Repeat 8.4 from a clean copy with the same acceptance criteria. Compare the two intervention logs. Require zero manual relays, one independently accepted result, reproducible checks and no residual processes or changes to the source. Record any remaining setup and deployment limits.

## Evidence

### 20 December 2026 · Review baseline

At `caa9ecc`, Node 26.7.0 and pnpm 11.25.0, `pnpm check` rebuilt `357ee01efbb1` and passed 144 of 144 tests. There are [store tests](../../test/store.test.mjs), [transport tests](../../test/stdio.test.mjs) and [reviewer isolation tests](../../test/reviewer-isolation.test.mjs). The gap is automated rendered-panel behavior. No tracked CI workflow was found.

**Board experiment.** Two in-memory stores, UUID participants, fixed clock, short identical task text, one claim, one completed report and one acceptance per task. Measured UTF-8 JSON bytes of the owner snapshot with runtime metadata, divided by 1,024. The last column removes events from the serialized response only.

| Completed tasks | Reuse one Worker | Fresh Worker each time | Fresh Workers, events omitted |
| ---: | ---: | ---: | ---: |
| 10 | 18.0 KiB | 20.2 KiB | 12.2 KiB |
| 50 | 87.5 KiB | 99.2 KiB | 58.9 KiB |
| 200 | 349.9 KiB | 397.5 KiB | 234.9 KiB |

The growth trend reproduced. The report's 507 KiB is workload-specific. These measurements exclude MCP framing, UI rendering and model token accounting. Worker reuse and a recent-event limit alone leave substantial growth.

**Workspace experiment.** Six temporary Git repositories each tracked one empty file. `src/control.ts` passed provisioning and ownership. `.env.example` and `.npmrc` failed both. `app/[id]/page.tsx`, `packages/@scope/x.ts` and `my file.ts` provisioned but failed ownership validation. No real private configuration was used.

**Maintenance triage.** The store has 1,426 lines and string task states. The [runtime](../../src/runtime.ts) and [package](../../package.json) both specify 1.4.0. The reviewed checkout had 34 commits, no local tags, 10 installed releases using 74 MiB, a 67,676-byte README and approximately 692 KB of tracked Markdown including historical reports and skills. These counts vary with checkout and measurement scope. Preserve intentional [OpenCode](../../src/opencode.ts) and [Antigravity](../../src/antigravity.ts) compatibility checks while improving diagnostics. Defer a wholesale rewrite, arbitrary harness configuration, repository rename, architecture filename change and destructive cleanup. None is needed to prove delivery.

### Restricted pilot results

**20 December 2026.** Development build `f606540d3c52`, schema 13, on the uncommitted Stage 8 proposal based on `caa9ecc`. [Five new tests](../../test/restricted-worker.test.mjs) and the full `pnpm check` passed, 149 of 149. Biome warned about an unrelated dangling symlink under the local pnpm store. The [controller](../../src/restricted-worker.ts) shares [report and file operations](../../src/worker-tools.ts) with ACP. The HTTP preview still matched all 35 shared tools and reported a development build. No view or installed catalog changed.

**Scope checks.** The reviewer created a fresh Worker per attempt. A controller-only capability was checked on each operation. Discovery exposed claim, progress, blocker, completion and failure. An eligible worktree added read and submit. Wrong reviewer, unavailable protection, cross-attempt input, stale connection, expiry, revocation, supersession, cancellation and unowned files were rejected. Two concurrent assignments retained separate permissions regardless of effort. A retry produced a single accepted decision. An accepted patch left the source unchanged.

**Process check.** A second Node process received a private stdio transport with an empty inherited environment. The main and temporary SQLite databases were memory-only. A synthetic file read was denied under Node permissions. The process claimed and reported, could not call review, and the task remained in review until the controller accepted. This is a simulated review, with no human acceptance or production claim. The test initially expected a normal error result for an unregistered tool and exactly one database. The SDK returned a protocol error and SQLite also opened a temporary database. The corrected assertions check the specific denial and every database path.

**Regression check.** The initial sandbox prevented loopback startup. With loopback available, the scripted [reconnect](../../scripts/acp-replay.mjs) and [worktree](../../scripts/acp-worktrees.mjs) replays passed with real OpenCode processes. One harness exceeded report grace. Verified both receipts and patches, applied neither to the source and retired the fixtures. See [report and shutdown](../findings.md#worker-completion-and-harness-shutdown). No provider requests, real Desktop chats or live board were used. The preview was stopped. The project pin stayed at `357ee01efbb1`.

### Microsandbox evaluation

**20 December 2026 · proposed for 8.2.** The local [Microsandbox 0.5.10 CLI](https://github.com/superradcompany/microsandbox/releases/tag/v0.5.10) on Apple Silicon macOS 26.6.2 advertises network denial, no-pull mode, guest user selection, resource limits, command timeouts and file copy. Only CLI help and cache metadata were inspected. No image was pulled, no guest started and no dependency added.

| Candidate | What it offers | Limit or next check |
| --- | --- | --- |
| Local worktree and [Node permissions](https://nodejs.org/api/permissions.html) | Cheap, repeatable Restricted tests. | Node explicitly assumes trusted code. Same-account execution cannot establish hostile-code containment. |
| [Microsandbox](https://docs.microsandbox.dev/security/overview) | Separate Linux kernel on this Mac. The host controls volumes, credentials and network policy. | Current documentation allows public egress by default. Verify the installed version with explicit denial. Linux cannot validate native macOS behavior. |
| Direct [Apple Virtualization](https://developer.apple.com/documentation/virtualization) | Control over guest devices and sharing. | Requires maintaining guest startup, images, command transport and teardown. Consider if the simpler runtime cannot enforce the required controls. |
| [Cloud Worker](../reports/stage-6e-cloud-workers.md#installed-release-and-cloud-check) | Remote execution and scoped MCP delivery were tested on synthetic data. | Requires separate account and data approval. It does not isolate a later local verification command. |

**First experiment.** Use a separately approved image pinned by digest. Copy a synthetic candidate into a fresh non-root verification guest. Disable network explicitly, mount no host directories, expose no board, credentials or control sockets, and impose CPU, memory, output and wall-time limits. Run a passing test, a failing test, a synthetic access canary and a timeout. Check cleanup and fail closed if the guest or policy cannot be confirmed. Match the exported input digest to the candidate. Keep evidence and the final decision on the host.

**Second experiment.** If verification passes, try a different guest for the Worker with a bounded, private MCP stream. Verify framing, grant rotation, disconnect and teardown against the exact installed runtime. Keep model credentials outside the guest. Never reuse the Worker's writable layer or grant for verification. A guest process exit alone cannot prove that the approved check ran.

### Microsandbox rehearsal

**20 December 2026 · 8.2A passed for synthetic verification.** Ran the [replay](../../scripts/microsandbox-replay.mjs) on macOS 26.6.2, Apple Silicon, Node 26.7.0 and Microsandbox 0.5.10. The operator approved official Alpine. Resolved `docker.io/library/alpine:3.23` to the Linux ARM64 manifest `sha256:5dda816445facf5f7282dc7689a333278834c74265ba25db2e2eb90509e3a9dd` in a private temporary cache. All guests booted with that digest and `--pull never`. The guest reported Alpine 3.23.8 and Linux 6.12.68. The workspace sandbox blocked the initial VM start and socket access. Host virtualization access let the same test proceed.

| Check | Observed result |
| --- | --- |
| Execution policy | Inspected the running guest before copying the candidate. UID and GID 65534, one vCPU, 256 MiB memory limit confirmed by metrics, 128 MiB writable overlay configured and a 120-second VM lifetime ceiling. No host mounts, published ports or injected secrets. |
| Access canaries | The private host marker was absent and the guest received no Coordinator DB, workspace root or thread ID. Both network directions had default deny with zero allow rules. The example.com request failed name resolution and a direct TCP connection did not succeed. An interface still existed under `--no-net`. These checks cover the tested paths only. |
| Candidate integrity | A preboot copy under `/tmp` was hidden by the guest tmpfs. Copying the single synthetic file after boot worked. Host and guest SHA-256 matched before and after verification at `cdf5799736dd4d2d2647c75dabe43a8fb650f7430c516c1140868689af76ae36`. The guest user could not write the file. |
| Outcomes | The synthetic sum check returned 0 for 18 and 17 for an intentionally wrong expectation of 19. The host rejected 32 KiB of streamed output under a 4 KiB buffer limit. |
| Deadline | A one-second guest timeout returned after 3,017 ms in one probe. Buffered stdout was missing. A separate diagnostic with independent file markers confirmed that a child finished after the parent was stopped. |
| Corrected deadline | In the final two fresh guests the host observed the start marker, timed out the client at 1,004 ms both times, forcibly removed the guest and checked cleanup. Total elapsed time from starting the timeout case through teardown was 1,091 and 1,101 ms. These timings exclude VM startup. |
| Cleanup | The temporary inventories and sandbox directories were empty and no matching VM process remained. Removing a VM left socket files inside its runtime home. Discarded the whole private home, including those files and the image cache. |

**Replay.** On a compatible Mac with the repository dependencies and matching CLI, `node scripts/microsandbox-replay.mjs --pull` downloads the pinned manifest into a new temporary home and runs the fixture. This trial used the CLI to prepare the digest once, then the script's `--cached` path with copies of that fixture cache. The one-command download path was not separately repeated. The script accepts no project or candidate input. It runs outside `pnpm check`, which also passed all 149 tests on build `f606540d3c52` with the existing pnpm store symlink warning.

**Decision.** Carry Microsandbox forward as the candidate for 8.2B. Keep the [host deadline and disposal rule](../findings.md#microsandbox-timeouts) even when the guest reports a timeout. No Worker harness, production receipt, real repository, dependency installation in the guest, controller crash recovery or hostile-code containment was tested. No live board, provider or release change.

### Offline Node.js rehearsal

**20 December 2026 · 8.2A.1 passed for portable verification.** Use the matched SDK and runtime as the first backend for the 8.2B prototype on this Mac. Run the SDK in a child process. Keep a separate supervisor with access to the matching CLI for forced removal if the controller dies. The [0.5.10 CLI control](#microsandbox-rehearsal) remains a synthetic comparison. Its Alpine workload and timings do not measure Node.js performance. No system upgrade is required for this approach.

#### Runtime selection

Host macOS 26.6.2 on Apple Silicon with Node 26.7.0. Installed `microsandbox@0.8.7` and `@superradcompany/microsandbox-darwin-arm64@0.8.7` in a disposable project with npm lifecycle scripts disabled. The TypeScript controller passed a standalone type-check. Used separate private `MSB_HOME` directories, a clean environment and explicit `MSB_PATH` and `MSB_LIBKRUNFW_PATH`. Paths below are relative to each base, in order `bin/msb` and `lib/libkrunfw.5.dylib`.

| Base | Binary and firmware SHA-256 | Result with SDK 0.8.7 |
| --- | --- | --- |
| Installed `~/.microsandbox` | `abecc173b4f02c1ebf1c1599000d642bc6e51d638dbf06d9e279018445fe3407` and `95b5130d3cb1ddced9b18940b2221e054120242719841b8f38b02449018a1201` | 0.5.10 rejected before boot. The SDK reported that the selected runtime did not advertise protected sandbox state. No fallback. |
| Temporary `node_modules/@superradcompany/microsandbox-darwin-arm64` | `5f2392c9ff838fb6df111d9c178592b5362c57eb29401ebdb0f04c6d58fed1ac` and `ffce321daf9a1d17c4d6fe6d54104ccce45815630ae6daa81e281050d8055da7` | 0.8.7 created, inspected, executed and removed guests. Process inspection and open files confirmed both paths. The initial workspace-restricted boot left a stopped registration. Removed it before testing with host virtualization access. |

#### Inputs and repeat procedure

1. Prepare the official [Node image](https://hub.docker.com/_/node) from `24-bookworm-slim` once. The Linux ARM64 manifest was `docker.io/library/node@sha256:d7c0d0e26a08caae4633b9be54935402065f0fa12746fbeabc4ce59a2e19c365`. Use that digest with pull policy `never`. The guest reported Linux 6.12.118, aarch64 and Node 24.24.0.
2. Export only the following files from `caa9eccc09482724df8be4a0d1d075d431d81ccc`. The portable selection excluded the UI, Skybridge, Git worktree operations, Desktop, providers and macOS-specific integration. The same 31 tests passed against the trusted Mac build before guest execution. This covers a subset of Coordinator. Full-project and native dependency compatibility remain open.

   - `src/{store,database,reasoning,workspaces,workspace-files,dispatcher}.ts`
   - `test/{store,reasoning,review-replay,attempt-history,reviewer-isolation,assignment-race,worker-ownership,pairing,dependencies,cancellation,dependency-cancel,blocker-replay,recovery}.test.mjs`
3. Use a private ESM fixture with strict NodeNext, ES2023, Node types, `skipLibCheck`, `src` to `dist`. Slice the pinned lockfile to TypeScript 6.0.3, @types/node 24.19.5 and undici-types 7.24.6, preserving integrity and dependency entries. Prepare with pnpm 11.25.0 and `pnpm fetch --ignore-scripts --store-dir ../store`. Package the pnpm distribution, store v11 files and index, and only the three registry metadata files under the guest's `~/.cache/pnpm/v11/metadata`. Exclude project symlinks, cached policy decisions and host configuration. Omitting registry metadata caused `ERR_PNPM_NO_OFFLINE_META`. Keeping the metadata allowed the policy check to run offline.
4. Use regular files and directories in GNU tar archives with normalized owners and timestamps. An earlier macOS archive carried extended attributes and extraction hit the output cap. Make host inputs read-only. Check the effective VM policy before copying, verify both archives in the guest, then unpack fresh private copies as UID 1000. Run `pnpm install --offline --frozen-lockfile --ignore-scripts --package-import-method=copy --store-dir ../store`, `tsc --noEmit`, `tsc` and `node --test test/*.test.mjs` via the pinned distribution and fixture scripts. Verify source, test, manifest, configuration, lockfile and archive hashes again after success. Check the host archives independently after teardown.

The file checksum manifest SHA-256 was `c6905d93ad5f36b2ab1ffa066e6348de6a086a068ec94592835e64d5fb216ecb`. The fixture lockfile was `c780fea7d9bb851a26e2bb4ccc5d6f64ef697cf83879bce1681b905e0af65c03`. The reuse key was `6af067f769c3e07f562842c00d884f00dbc9f4149f588b54af3a6ed339ecf1f4`, SHA-256 over the image reference, `linux-arm64`, Node and pnpm versions, lockfile digest and input archive digest joined by newlines. All three matched across runs. A guest-local sentinel was absent at each start.

#### Measurements and negative cases

Times in milliseconds. Preparation includes fetching the three packages into an empty store and packing both archives. It excludes the initial SDK, pnpm and image downloads. Total includes preparation, policy probes, input checks, process startup, VM removal and independent cleanup checks. Every row used a new VM and passed 31 of 31 tests.

| Run | Prepare | Boot | Copy and unpack¹ | Install | Type-check | Build | Tests | Destroy and confirm | Total |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Cold store | 3810 | 336 | 866 | 586 | 1281 | 1291 | 1340 | 218 | 10146 |
| Reuse 1 | 0 | 318 | 871 | 552 | 1257 | 1310 | 1330 | 233 | 6272 |
| Reuse 2 | 0 | 342 | 896 | 556 | 1281 | 1290 | 1418 | 230 | 6403 |

¹ Includes archive verification and checking the pnpm version. Reuse applies only to the prepared bytes.

- **Policy.** Confirmed UID and GID 1000, two vCPUs, 1024 MiB RAM, 4096 MiB managed disk, 90-second lifetime, no configured host mounts, secrets or ports, and image-only environment values. Network disabled, both directions default deny, zero rules. Only `dummy0` and loopback appeared. TCP to a documentation address returned `ENETUNREACH` and DNS returned `EAI_AGAIN`. The host canary and tested host environment keys were absent.
- **Rejection.** A guest-only type mismatch produced TS2322 and exit 2. An empty store with metadata intact produced `ERR_PNPM_NO_OFFLINE_TARBALL` and exit 1. Neither case proceeded to a successful build or receipt. No candidate ran on the host as a fallback.
- **Output and cancellation.** The controller limited normal check output to 32 KiB per command. A 32 KiB SDK event exceeded the separate 4 KiB test budget. Rejected it before accumulation and killed the command. Explicit cancellation after a start marker also returned code -1. The cap bounds retained output. SDK event allocation needs its own resource limit.
- **Time.** During one attempted overflow case boot took 69,772 ms despite a 45-second host timer. Cause unknown. The controller was killed and the VM forcibly removed. The waiting supervisor itself required manual termination after cleanup. Added an elapsed-time check before accepting results. A fourth successful run took 6,324 ms. Simulated arrivals at 45 and 70 seconds were rejected. A host timer cannot guarantee punctual cleanup if the host stops scheduling it.
- **Recovery.** Two subsequent interruption sequences passed. With a sleeping child active, the supervisor killed the SDK process at 1,002 and 1,001 ms after readiness. The matching CLI removed the guest. Cleanup finished by 1,139 and 1,144 ms respectively from readiness. Checked inventories, guest directories, agent sockets and VM processes. Both temporary inventories were empty. Discarded the private homes, caches and one-off controller.

**Limits for 8.2B.** Refuse a mismatched runtime and late or uncertain results. Bound the supervisor itself and reconcile leftovers on restart. Test host suspension, supervisor loss, cleanup failure and receipt binding before enabling untrusted code. Keep the real board, credentials and decision on the host. A reviewer can verify a patch from a trusted host Worker this way. Commands run by OpenCode or Antigravity on the Mac retain their host access. Neither harness ran in this rehearsal.

### Bounded runner results

**20 December 2026 · 8.2B complete in development.** Build `5a99fb8c784e`, schema 13. The [CLI](../../src/cli.ts) delegates execution to the [runner](../../src/verification.ts). See the [architecture](../architectur.md#bounded-integration-verification) for the decision boundary and [operator guide](../../README.md#bounded-verification) for commands and setup.

| Check | Evidence |
| --- | --- |
| Host execution | [Automated cases](../../test/verification.test.mjs) exercised the CLI bundle, Node and pnpm profiles, a secret canary, suppressed stdout and stderr, rejected raw arguments, nonzero exit, output overflow, cancellation and timeout. Checked that a hanging child PID was gone and the source stayed unchanged. A separate test stalled a disposable supervisor's event loop and confirmed termination by its independent watchdog with a shortened limit. |
| Evidence and authority | A retry clears the pass first. An older run finishing after a failed retry could not restore it. Forged, replayed or free-form legacy evidence failed. Tested changed submission bytes during execution and after success, changed candidate files, missing VM support, reviewer scope, full-objective submission, owner-only application and rollback. [Workspace tests](../../test/workspaces.test.mjs) also exercise Git worktrees and mixed local and cloud submissions. |
| Real VM replay | [Disposable replay](../../scripts/verification-replay.mjs) used the matched 0.8.7 pair and pinned Node 24 image from 8.2A.1. Separate runs through `dist/cli.js` and the release bundle `dist/cli.mjs` took 1,144 and 948 ms. Both observed Linux, no host marker or inherited canary, correct candidate bytes and no sentinel from an earlier guest. These timings cover the dependency-free fixture. |
| Negative paths | Real VMs rejected a failing test, excessive stderr and modified files. A 3.5-second host deadline and cancellation at 3 seconds each interrupted a hanging check. The journal was cleared after cleanup. An invalid journal blocked a new check and remained untouched. Every negative case left application disabled. |
| Restart | Killed the disposable CLI supervisor after its guest started. The board had no pass. A new bundled CLI reconciled the journal, retired the previous transfer and guest, passed a fresh check and allowed application of the reviewed value 42 to the fixture only. |
| Regression | `pnpm check` passed 160 tests including lint, formatting, type-check and build. Biome still warned about the pre-existing dangling project symlink inside the ignored pnpm store. The [mixed-team replay](../../scripts/acp-mixed.mjs) verified both scripted attempts and retired four workspaces. The [local gateway replay](../../scripts/cloud-installed.mjs) verified a temporary installation, 35 Desktop tools, seven Worker tools and a combined result of 42. |

**Interventions.** pnpm 11.25.0 created a lockfile in a dependency-free project. Snapshot validation rejected the run. The profile now disables automatic dependency installation and requests offline operation. Restricted execution blocked registry, VM and local socket access. Repeated the affected steps with host permissions. OpenCode startup failure exposed a false pass in the old replay. The corrected script failed under the same restriction and completed the full sequence with local socket access. All provider responses were scripted. No Desktop or cloud chats, model credentials, live migration, installed runtime changes or release activation.

**Limits.** VM verification is opt-in on Apple Silicon for trusted, dependency-free Node tests. The [offline pnpm experiment](#offline-nodejs-rehearsal) remains a separate fixture. The production-facing CLI profile for `pnpm check` is host-only. Host process groups cover ordinary descendants. A malicious process escaping that group, indirect file access, host suspension and hostile guest behavior are outside this evidence. A stalled host can delay cleanup. A later VM invocation reconciles recorded leftovers. Shared-account review still requires independent human verification.

## Outcome and lessons

The 8.1 pilot demonstrates Restricted MCP operations on disposable data. The 8.2 runner verifies trusted candidates with a bounded host check or a fresh offline VM for the supported profile. Production remains Trusted. Shared-account acceptance still needs independent verification. Next proposed work is 8.3 repository preflight. Worker isolation and the external project trial remain open.
