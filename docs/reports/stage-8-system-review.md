---
id: "8"
title: System review and real-project delivery
status: completed
owner: director
depends_on: []
current_phase: null
---

# Stage 8 · System review and real-project delivery

## Objective and scope

Can a user give Coordinator one real objective in another repository and receive a change they can independently verify, without carrying messages between chats?

Start from the [installed 6H release](../reports/stage-6h-acp-adapters.md#project-upgrade-and-recovery). Use local Codex, a temporary board and an isolated copy of a separately approved project. Preserve the [review hierarchy](../architectur.md#who-makes-each-decision), explicit limits on chat creation and messaging, and the owner's final say over application. Keep new harnesses, live migrations, rollout, publishing and Stages 6F and 7 outside this proposal.

**Authorized scope.** The user approved the hybrid trust model, the 8.1 development pilot and the 8.2A Microsandbox rehearsal with official Alpine in a temporary cache. The user then approved the 8.2A.1 SDK and offline Node.js rehearsal in a temporary environment. The user authorized implementation and disposable verification through 8.3 and approved the 8.4 baseline on a disposable copy of `ms` 2.1.3 with three local Desktop chats and follow-ups. The user authorized 8.5 including one temporary local three-chat trial, assignments, a blocker reply, reviewer reminders and follow-ups. The user approved 8.6 and 8.7 development and verification on disposable data. The user approved 8.8 and a fresh three-chat repeat on another disposable copy, with assignments and reviewer reminders through a temporary dispatcher. Activation and untrusted execution remain outside scope.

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
| 2026-12-20 | Implement 8.3 with a read-only reviewer preflight and allocation checks. | Exercise Git and directory copies, literal paths, privacy, limits, competing plans and cleanup on disposable fixtures. Keep production and external projects untouched. | User approved 8.3 |
| 2026-12-20 | Begin the 8.4 supervised baseline on development build `a5e3cdef88b0`. | Measure delivery with the existing product. Obtain separate project and Desktop permissions before running the trial. Keep automation changes for 8.5. | User requested 8.4 |
| 2026-12-20 | Use the cached `ms` 2.1.3 distribution for week input aliases with three local Desktop chats and follow-ups. | One Coordinator, separate implementation and test Workers, fresh board and disposable Git copy. Application to the copy only. | User approved project, checks and chats |
| 2026-12-20 | Implement 8.5 on disposable boards, including a temporary foreground dispatcher and three local chats. | Exercise a real blocker with synthetic data. Separate assignment sends from reminder retries. Keep the installed release and board untouched. | User approved 8.5 and its trial |
| 2026-12-20 | Implement 8.6 with direct scoped reads and an explicit legacy snapshot. | Measure the 32 KiB budget, protect inbox detail and exercise the rendered panel without live data. Keep retention and operational migrations for 8.7. | User requested 8.6 |
| 2026-12-20 | Implement 8.7 with schema 15 and an explicit operator upgrade. | Preserve events. Keep current decisions independent of history pages, exercise backup, interruption and rollback on disposable boards and leave the project pin unchanged. | User requested 8.7 |
| 2026-12-20 | Repeat the approved external objective after improving operator diagnostics and documentation. | Preserve the 8.4 acceptance criteria and count all relays. Apply to the disposable copy only. | User requested 8.8 and approved the three-chat repeat |

## Development checklist

### 8.1 · Hybrid trust pilot

- [x] **8.1A · Trust specification.** Document roles, control, execution and verification boundaries, operating modes and acceptance records in the [specification](../../SPEC.md#stage-81--trust-and-acceptance), [architecture](../architectur.md#trust-boundaries), [quick start](../../README.md) and reviewer skills. [Evidence](#restricted-pilot-results)
- [x] **8.1B · Worker catalog.** Provide a dedicated connection with five text operations or seven with an assigned worktree. Exercise each operation. Reject reviewer tools directly. [Evidence](#restricted-pilot-results)
- [x] **8.1C · Attempt authorization.** Bind the connection to one assignment, enforce expiry and revocation and invalidate previous connections. Deny unavailable protection before assigning. [Evidence](#restricted-pilot-results)
- [x] **8.1D · Control service prototype.** Retain SQLite in a trusted parent and connect a separate simulated Worker through private pipes. Keep reviewer operations and the database out of the Worker protocol. [Evidence](#restricted-pilot-results)
- [x] **8.1E · Evaluate isolation options.** Compare local process limits, local VMs and cloud execution. Define the proof required to enable Isolated mode. [Evaluation](#microsandbox-evaluation)
- [x] **8.1F · Trust regressions.** Test simultaneous grants, rejected scope, failure, correction, acceptance, duplicate decisions, supersession, reconnect, cancellation and unchanged protected state. [Evidence](#restricted-pilot-results)

### Proposed engineering baseline

**Deferred outside the approved pilot.** Add a clean-checkout CI job using the pinned package manager, frozen dependencies and `pnpm check`. Separate platform-specific checks and live trials. Show a failing regression blocks the job and no real credentials are needed.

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

- [x] Report incompatible entries, ownership conflicts and size limits before allocating a Worker. Give a specific safe remedy. Test both Git and plain directories.
- [x] Support literal brackets, scoped package names and spaces from assignment through collection, verification, application to a copy and cleanup. Preserve traversal, case collision, overlapping paths, symlink and private-file checks.
- [x] Test an explicitly reviewed template policy or sanitized source export. Never assume a tracked template or `.npmrc` is safe. Keep unsupported entries out of Worker access. Require explicit conflict resolution outside the narrow `combineTests` case.
- [x] Keep existing size limits and reject unsupported modes and rename semantics clearly. Record any real need to expand them before adding more patch formats.

### 8.4 · Measure the first external objective

- [x] With separate authorization, use a disposable copy at a fixed revision, a fresh board, a Coordinator and two local Workers. Add an Orchestrator only if the objective needs one. Record pre-existing failures, expected behavior and acceptance checks first.
- [x] Trace assignment, workspace preparation, delivery, receipt, review, verification and application to the copy. Count human and Director relays, setup steps, approval requests, retries, elapsed time and first intervention. Exclude identifiers, credentials and private prompts from the report.
- [x] Record the first blocked step even if the trial fails. Turn it into a reproducible test and revisit the sequence before building more automation. A supervised baseline can inform design even when it fails final acceptance.

### 8.5 · Remove manual relays and narrow the tool catalog

- [x] Reuse the existing assignment, [reminder](../../src/dispatcher.ts) and inbox paths. Deliver an authorized assignment only after workspace preparation. Reconcile uncertain delivery before retrying. Test loss of a response, duplicate reminders, an unavailable chat and a real blocker. Leave consent and reviewer decisions explicit.
- [x] Prototype role-specific discovery on fresh and reconnected Desktop sessions. Check host caching and pre-registration behavior. If a shared catalog persists, test a dedicated Worker connection. Keep role checks at each action and preserve existing scoped ACP and cloud contracts.
- [x] Move the greeting to a fixture. Update server registration, allowlists, view bundling, installation checks, skills and tests together. Verify the Worker catalog excludes reviewer actions and a direct unauthorized request still fails.

### 8.6 · Bound board reads and test the panel

- [x] Query a reviewer-scoped summary directly. Page tasks, people, attempts, evidence, deliveries and events using stable cursors. Show counts, outstanding decisions and explicit continuation. Keep full history available on demand. Update both board tools, reviewer skills and CLI consumers with a compatibility test.
- [x] Keep the response within 32 KiB of serialized structured content for the default summary with 200 and 1,000 completed tasks plus fixed active work. Test large active queues, long evidence, concurrent updates and a quiet stalled attempt behind unrelated activity. No hidden urgent work, cross-reviewer data or unnecessary full-history reads.
- [x] Add read-only archive filters for closed objectives and inactive sessions. Preserve history, role bindings and pending messages. Test refresh, pagination, filters, reconnect, workspace status, integration evidence and authorized inbox detail in the rendered board. Viewing leaves acknowledgments unchanged.

### 8.7 · Separate operational state and make upgrades explicit

- [x] Map dependencies on events before any retention work. [Cloud grants](../../src/cloud-grants.ts) use approval and revocation generations. [The store](../../src/store.ts) uses events for attempt routing, recovery activity and hook deduplication. Derive current state independently of the displayed page. Keep historical events intact.
- [x] Add a non-migrating status check and an explicit upgrade path with backup, version checks and rehearsal. Reuse the [rollback findings](../findings.md#what-survives-rollback). Test interruption, incompatible pins, state backfill, revocation, deduplication, recovery counts and unchanged reviewer visibility.
- [x] Introduce typed states and extract board queries and transition rules in small changes. Retain SQLite constraints as independent enforcement. Test application and database behavior against the same allowed and rejected transitions. Type-check shared test fixtures incrementally.

### 8.8 · Make the workflow repeatable

- [x] Give common failures stable, sanitized error codes and next actions. Distinguish a stale build, missing runner, permission decision, unsupported repository and timeout. Keep externally visible errors narrow. Test a missing executable and unsupported version without silently changing providers.
- [x] Shorten the README to setup and one verified workflow. Link pilot runbooks and organize the specification by behavior. Define product, board owner and chat once. Preserve existing links. Use a single version source and map builds to revisions, schema and checks. Report obsolete installations without deleting pinned or recovery builds.
- [x] Repeat 8.4 from a clean copy with the same acceptance criteria. Compare the two intervention logs. Require zero manual relays, one independently accepted result, reproducible checks and no residual processes or changes to the source. Record any remaining setup and deployment limits.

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

### Repository preflight results

**20 December 2026 · 8.3 complete in development.** Build `a5e3cdef88b0`, schema 13. The [reviewer procedure](../../README.md#repository-preflight) uses [preflight](../../src/workspace-preflight.ts) before allocating a Worker. A preview reserves nothing. A managed Codex assignment rechecks the source and publishes the workspace and attempt together. ACP reserves its planned files before provisioning. The [architecture](../architectur.md#repository-preflight) describes the scope.

| Check | Observed result |
| --- | --- |
| [Source and ownership](../../test/preflight.test.mjs) | Git and plain-directory fixtures rejected unsafe paths, aliases, private templates, nested `.npmrc`, links, binary targets, stale bases and size violations. A separate export of reviewed files with placeholder settings passed. No automatic template exception. A competing allocation or failed transaction left no second assignment or checkout. [Queued ACP reservations](../../test/acp.test.mjs) also blocked overlap. The committed Coordinator tree at `2291d94` passed a read-only preview for two files. |
| Literal selection | Assignment through capture, verification, application to disposable sources and cleanup passed with scoped names, spaces and brackets. Preserved unrelated staged edits. A [failing neighbor](../findings.md#literal-paths-in-git-and-node) exposed pattern matching in the Node test runner. Git now uses literal pathspecs and Node receives escaped brackets. The host ran Node 26.7.0. |
| [Patch and conflict boundaries](../../test/workspaces.test.mjs) | Explicit sharing allowed two independent submissions of one file. Ordinary conflicts required reviewed resolutions. The new-test helper rejected incompatible content. Mode and rename metadata remain unsupported. No evidence justified expanding 64 paths, 400 characters per path or 256 KiB per serialized patch. Preview checks existing files individually. Final combined size depends on submitted bytes. |
| MCP and regression | `pnpm check` passed 171 tests. Biome reported the existing dangling symlink in the ignored pnpm store. Desktop stdio denied Worker preflight and rechecked source drift before enrollment. The local HTTP preview advertised a read-only tool and gave a remedy for an unset root. The [scripted gateway](../../scripts/cloud-installed.mjs) confirmed 36 Desktop tools, seven Worker tools, revocation and a verified sum of 42 on a temporary installation. |
| Replays | [Concurrent OpenCode](../../scripts/acp-worktrees.mjs) returned two verified patches and retired both worktrees. One harness required shutdown after report grace. The [mixed replay](../../scripts/acp-mixed.mjs) passed requeue, verification and retirement. [Offline Node 24 guests](../../scripts/verification-replay.mjs) selected the intended test twice in 1,313 and 993 ms. Failure, excess output, mutation, timeout, cancellation, uncertain cleanup and lost supervisor checks passed. Only fresh evidence permitted application. |

**Limits and interventions.** Local preview, VM and socket rehearsals used host permissions and disposable data. Provider and tunnel responses were scripted. No live board, Desktop chats, hosted Workers, external project, production activation or schema changes. Preflight checks supported names and file types. Reviewers still need to inspect the selected source for secrets and authorize execution. The previous installed build lacks the preview and atomic assignment.

### External objective baseline

**Scope before launch.** Use the four published package files from `vercel/ms` 2.1.3 at synthetic Git tree `62ca6f16a59edd918b154f3c83fea23b4640bc86`. Node 26.7.0 syntax passed. Node discovered zero tests. The distribution omits the upstream Mocha suite. All 126 proposed aliases returned undefined. The 42 compatibility checks passed against the unchanged package.

**Acceptance before launch.** Parse `wk` and `wks` like `w`, including case, spaces, negative and fractional inputs. Expect `2 wks` to yield 1,209,600,000 ms and one week to still format as `7d` or `7 days`. Worker tests must expose the gap on the base and pass on integration. Independently compare seven numeric inputs × three spacings × six spellings, plus 42 checks of existing units, malformed strings, short and long formatting and invalid arguments. Allow changes only to `index.js` and `weeks.test.cjs`. Recheck original hashes and reproduce from a clean copy.

**Measurement protocol.** Establish a fixed source, record known failures and define an independent acceptance check before starting the team. Count each initial chat and board setup separately from delivery. After setup, count every human or Director message needed to deliver work, answer a question or resume review. Distinguish messages containing assignment details from generic wake-ups. Measure time from the first chat launch through application and through retirement. Check the board receipts, copy and original independently of chat summaries. Keep private identifiers and prompts out of the record.

**20 December 2026 · 8.4 complete as a supervised baseline.** The change passed. The zero-relay target remains open. The three real local Codex Desktop chats used Trusted mode on one Mac account, build `a5e3cdef88b0` and schema 13. Each used the [candidate stdio client](../../scripts/call.mjs) through one temporary wrapper that selected the same fresh SQLite board and disposable Git root. The Coordinator owned two direct tasks. No Orchestrator, cloud, production release change, provider extensions, VM or new reminder service. Worktrees separated edits. The host retained access to local files.

| Time from first chat launch | Observed step |
| --- | --- |
| 0–23 s | Two Workers waited without registering. The Coordinator received one objective, both Worker identities, the proposed split and scope. |
| 56–61 s | The Coordinator created two tasks after preflight. Both assignments and workspaces appeared at the approved base. Neither assignment generated a Worker prompt. |
| 63–87 s | First intervention. The Coordinator lacked direct chat permission. The Director verified ownership and sent each Worker its attempt number and reviewer. Each claimed the expected worktree. |
| 103–130 s | Both Workers sealed their own files and submitted completion evidence. The test Worker correctly reported six expected failures on the original parser. Two reports awaited review. |
| 139–163 s | The Director prompted the idle Coordinator once and confirmed stopped writers. The Coordinator inspected both submissions, reproduced the negative control and built one candidate. Host verification ran `node --test weeks.test.cjs` in 255 ms with exit 0 and confirmed cleanup. The receipt matched both sealed inputs. |
| 172–184 s | The Coordinator accepted both reports and applied the reviewed digest at 178 s. Both worktrees and the integration directory were retired by 184 s. Both receipts were acknowledged. The reviewer returned at 189 s. |

**Interventions.** One approval request covered two decisions, project and chat scope. Five setup actions grouped by purpose were the source snapshot, baseline checks, shared client and board setup, two waiting Workers launched as one setup step, and Coordinator launch. Three initial chat turns followed by three Director messages. Two messages relayed assignments and one resumed review with stop confirmation. Zero user relays, pairing codes relayed, result summaries relayed, retries of assigned work, corrections or extra permissions during the run. The work split and standby chats were supplied during setup. This measures supervised execution. Automatic team selection and unattended completion remain untested.

**Independent verification.** The Director reproduced six alias failures and ten passing compatibility tests on the original package. All 16 passed on the applied copy and on a second clean copy after applying the exported diff. Both passed the separate 126 alias and 42 compatibility checks. `2 wks` returned `1209600000`. Only the two approved paths changed. The original four hashes matched, database integrity and foreign keys passed, and all three retired directories were absent. The exported patch SHA-256 is `9c9672c2adddcac3844cd456b036e570358671effbe73eedc75210f9d92d64c6`. The separate replay bundle includes original checksums, patch, instructions, license and an independent check. Corrected a relative path in that check after packaging, then extracted and ran the instructions from scratch. This small published distribution exercises a real dependency. It provides no evidence about a full upstream checkout or its missing Mocha suite. Independent human review remains required before real use.

**First blocker and next experiment.** The [assignment delivery test](../../test/preflight.test.mjs) reproduces the gap with a fake reminder sender. A prepared assignment remains unclaimed after a reviewer dispatch. After explicit delivery, claim and report, the same dispatcher can reach the reviewer. [Separate assignment delivery from review reminders](../findings.md#assignment-delivery-and-review-reminders). In 8.5 test authorized delivery after workspace publication, reconcile an uncertain send before retrying, and measure the reviewer wake-up separately. Do not infer delivery from a ready worktree. Keep the same acceptance matrix for 8.8. `pnpm check` passed all 172 tests. Biome retained the existing warning about a dangling symlink in the ignored pnpm store.

### Desktop delivery and catalog results

**20 December 2026 · 8.5 complete in development.** Build `8d60f7c24544`, schema 14. [Managed delivery](../../README.md#managed-desktop-delivery) is opt-in. The [foreground dispatcher](../../src/desktop-delivery.ts) accepts an authorized reviewer and named local Workers. It reuses the existing assignment, queue transport and reviewer reminders. SQLite records each send separately from a claim, reply acknowledgment or review. [Discovery](../../src/desktop-catalog.ts) filters the 35-tool union for each role. The old greeting is a [test fixture](../../test/fixtures/show-greeting.html). Legacy installation digests still cover their original views.

**Live trial.** Three real local Codex Desktop chats used one temporary SQLite board and disposable synthetic Git project under the same account in Trusted mode. One approval covered three initial chats, queued assignments, a reply prompt, reminders and follow-ups. The Director specified the work split, initialized the two waiting Workers and reviewer, selected the candidate client and started the dispatcher. After setup, neither the user nor the Director relayed any assignment, report, decision or reminder through application. No Worker replacement or repeated assignment. The Director sent one cleanup-only follow-up after verifying stopped writers. This was a synthetic trial. Repeat the [external baseline](#external-objective-baseline) in 8.8 before claiming unattended delivery on a real project.

| From first chat launch | Evidence |
| --- | --- |
| 67–68 s | Two managed assignments published separate worktrees. Two fixed prompts queued. Claims followed at 80 and 86 s. Both assignment receipts reached `received` on generation one. |
| 98–130 s | The implementation Worker paused for the missing rounding rule. A fixed reminder woke the Coordinator, who sent the approved half-up decision through the board and separately acknowledged the blocker. The one authorized reply prompt woke the Worker. It acknowledged the reply and resumed the same attempt. |
| 115–236 s | The test Worker reported three passes and six expected failures against the original cart. The reviewer left the report pending. Both reports were ready at 153 s. The existing reminder window delayed the next wake-up by 82.5 seconds. Three reviewer prompts covered the blocker, first report and combined review. Both reports received exactly one decision. |
| 253–300 s | The reviewer inspected the joint candidate. Host `node --test cart.test.mjs` passed all nine cases in a 278 ms verification with confirmed cleanup. Both reports were accepted and the verified digest applied to the disposable source at 276 s. After the dispatcher stopped and the Director confirmed stopped writers, the reviewer retired both worktrees and the candidate by 300 s. |

The Director compared both sealed inputs with the verification receipt, checked the applied files against the verified digest, reran nine tests and independently checked 101,101 subtotal and percentage pairs. The inbox was empty. Integrity, foreign keys and removal of all three directories passed. No live board, production activation, cloud Worker, provider traffic outside the authorized Codex chats, launch agent or push.

**Discovery and installation.** [Desktop tests](../../test/desktop-catalog.test.mjs) exercised fresh, paired, subscribed and reconnected clients, including a cached two-tool list refreshed on registration. The Coordinator saw 29 tools, an Orchestrator 32 and a Worker 12. Direct reviewer calls failed for a Worker. The dedicated Worker server also rejected reviewer registration. Both actual Workers saw the old native catalog still offering `get_board`. They used the candidate's dedicated stdio client throughout. In a separate temporary Codex 0.177.4 App Server home, unscoped discovery went from two tools to 29 for a synthetic reviewer or 12 for a synthetic Worker, and stayed there across configuration reload. Dedicated discovery stayed at 12. The new build was never installed into the user's active Desktop session. Its native thread-specific cache behavior remains unverified.

**Faults and compatibility.** [Delivery tests](../../test/desktop-delivery.test.mjs) exercised simultaneous dispatchers, a missing checkout, wrong identity, explicit effort, unavailable chat, lost response, interrupted reservation, delayed claim, stale retry generation, replacement and duplicate reminders. No retry of an uncertain send occurs without the operator confirming absence. A disposable schema 13 upgrade preserved assignments and created no sends. Removing the greeting exposed a damaged CLI header being mistaken for a legacy package. The release check now reports invalid contents and the old-format fixtures remain covered. The HTTP preview showed 29 tools, served the board, denied the greeting and had no source root. Temporary installation and gateway rehearsals preserved scoped ACP and both seven-tool cloud catalogs. `pnpm check` passed 179 tests with the existing ignored pnpm-store symlink warning. `pnpm run verify` checked the unchanged schema 13 pin against an in-memory board.

**Limits.** Default-effort local managed work only. The [operator procedure](../../README.md#managed-desktop-delivery) covers a single attempt per named Worker for up to 15 minutes and one optional blocked reply for one selected Worker. Explicit effort stays on the existing manual path. A shared account still needs human verification before reliance. The [reminder delay](../findings.md#assignment-delivery-and-review-reminders) is part of this result.

### Board read and panel results

**20 December 2026 · 8.6 complete in development.** Build `a51df2b10762`, schema 14. The [scoped reader](../../src/board-page.ts) supplies both tools, the [panel](../../src/views/show-board.tsx) and CLI status. [Navigation and compatibility](../../README.md#read-a-paged-board) cover section cursors and explicit full history. The two reviewer skills describe when to request the complete evidence.

**Read budget.** The [fixture](../../scripts/board-fixture.mjs) uses one session and 4,000 evidence characters per completed task plus eight open tasks. One running attempt is stale, one is blocked, one awaits review and five are queued. The [tests](../../test/board-page.test.mjs) measure UTF-8 bytes of compact JSON before transport. They fail on a call to the legacy snapshot or an unbounded result list during ordinary reads.

| Completed tasks | Full store snapshot | Default structured summary | Budget |
| ---: | ---: | ---: | ---: |
| 200 | 1,220,570 B | 14,062 B | 32,768 B |
| 1,000 | 6,066,256 B | 14,133 B | 32,768 B |

An early count rescanned the activity tables for each session. Computing the set of busy sessions once per roster query reduced a single local 1,000-task sample from roughly 156 ms to 5 ms. Timing varies and has no pass threshold. Counts still depend on database size. Full exports and explicitly requested detail pages can exceed Skybridge's model context warning threshold. Use smaller pages for long evidence.

**Correctness.** A second SQLite connection inserted work and updated existing tasks during pagination. The original records remained reachable without duplicates. New records ahead of a cursor require a fresh first page. With 80 additional active attempts, 25 dependent tasks, long text and an exhausted reminder, all 13 inspection cases were counted. The stale attempt appeared on page two despite its absence from the event preview. Cross-team reads, Worker reads and mismatched cursors were rejected or scoped. Archive queries left session bindings, pending messages and total writes unchanged. The [workspace test](../../test/workspaces.test.mjs) checks the submission digest, verified profile, cleanup, application and retirement without exposing patches. The existing stdio comparison caught an omitted delivery lease field. Restoring the field brought the small-board comparison back into agreement.

**Rendered trial.** A temporary Skybridge DevTools copy used a synthetic SQLite board with 17 completed tasks, a cancelled objective, a sealed directory submission and a verified host Node test. In headless Chrome, opened `show_board`, moved forward and back, refreshed the second page, filtered inspections and archives, opened a task, checked attempts, evidence, workspace state, receipt, deliveries, activity and recipient inbox. After forcing a network failure, refresh restored the selected task evidence. A separate writer added a task and refresh displayed it. All three pending messages were unchanged. Both HTTP tools returned the stale task with the inspection filter. DevTools logged missing OAuth discovery and React refresh endpoints and the deliberate offline request. No panel exception occurred. The temporary server stopped. No native Desktop rollout or live data test.

**Verification.** `pnpm check` passed 185 tests, including CLI and bundled stdio reads across reconnects. One repeat run of the existing output-limit test reported `cleanup` instead of `output`. The 11 verification tests passed in isolation and the next full run passed all 185. The cause remains unconfirmed. Biome reported the existing ignored store symlink. `pnpm run verify` checked the unchanged installed pin in memory. No schema change in 8.6.

### Operational state and upgrade results

**20 December 2026 · 8.7 complete in development.** Build `5bc27999640b`, schema 15. The [schema migration](../../src/operational-state.ts) preserves event rows and their IDs. New events update the corresponding state in the same transaction. The [read-only check and explicit upgrade](../../README.md#upgrade-an-existing-board) are available in the working tree. Production remains on schema 13.

| Consumer | Previously read from history | Current source |
| --- | --- | --- |
| [Cloud authorization](../../src/cloud-grants.ts) and local routing | Any approval identifies a cloud attempt. Latest approval or revocation ID determines authority. | A `cloud_routes` row keeps the attempt remote after revocation. The connection must also match an approved generation and a valid temporary grant. No grants are restored. |
| [Inspection and recovery](../../src/store.ts) and [board queries](../../src/board-page.ts) | Latest task event for the attempt, excluding notices with no task | `attempt_activity` provides the observation ID, kind and time. Task update time still drives staleness. Abandoned attempts still determine the recovery limit. |
| Hook deduplication | Unique event source for a Worker and turn | `operation_sources` preserves each key. Duplicate turns post no second notice. |
| [Integration verification](../../src/workspaces.ts) | Latest verification start ID for a candidate and the exact verified receipt source | `verification_heads` and `operation_sources` preserve both checks. A newer run invalidates an older success. |
| Historical display, audit and recovery references | Full history, pages, unique sources and inspected event foreign keys | Event rows remain in place. [Explicit legacy export](../../src/board-history.ts) is separate from ordinary reads. No event retention change was attempted. |

**Upgrade and recovery.** Ran the installed schema 13 bundle `357ee01efbb1` in a temporary project with a disposable database and a synthetic Worker report over stdio. Rehearsed the new bundle before changing the temporary pin. The upgraded copies and source agreed with the previous reviewer snapshot apart from read time. Pending evidence survived. The previous CLI opened the schema 13 backup and refused the upgraded file. A second rehearsal used the uninstalled candidate in `dist` with 1,000 completions and eight open tasks. All 5,016 events matched the schema 14 source and backup. The copy had 1,003 activity rows, one inspection and two unread messages. The rehearsal left the original at 14.

**Faults and corrections.** The initial packaged check compared a macOS temporary path with its resolved path and rejected the same release. Resolving the selected directory fixed that case. An initial second online backup stalled in the interruption test. The runner now copies the completed private snapshot for rehearsal. The [regressions](../../test/upgrade.test.mjs) cover committed WAL frames, wrong source versions, mismatched or changed pins, concurrent writes, unrelated files, missing triggers, process exit during the source transaction and successful retry. The interrupted source remained on 14, passed integrity checking and retained the concurrent edit. Backups remained usable. The [older migration cases](../../test/migration.test.mjs) now enter migration explicitly.

**Verification.** `pnpm check` passed 193 tests. All 64 task state pairs agreed between the [application rules](../../src/task-state.ts) and independent SQLite triggers. The [shared board fixture](../../scripts/board-fixture.mjs) now participates in TypeScript checking. Existing tests include grant replacement and revocation, reviewer visibility and the late inspection case. Biome still reports an ignored pnpm store symlink. `pnpm run verify` confirmed the existing pin and offline resources in memory. No live board access, activation in this checkout, provider calls or new chats.

### Repeatability results

**20–21 December 2026 · 8.8 passed in development.** From a clean disposable Git snapshot of the working sources, installed the frozen lockfile offline from the local cache. Node 26.7.0 and pnpm 11.25.0 ran `pnpm check` successfully on that copy and in the project. Both passed 196 tests, produced build `af73b82cd2e1` (schema 15, product 1.4.0) and recorded source fingerprint `0d0c55e885660018928844580e538380e9cdd852ae94c8b85e432d73b98eeeaa`. The project record identifies uncommitted inputs on top of `5cfdd61`. The clean snapshot used a temporary local commit. Neither is a published release.

**Failure handling.** [Operator diagnostics](../../src/failures.ts) give an action with each code. [Runner probes](../../test/runner.test.mjs) distinguished a missing executable, an unsupported major version even with the expected flags, missing flags and supported help on stderr. No provider was called or substituted. [Runtime reload](../../test/runtime.test.mjs), [workspace preflight](../../test/preflight.test.mjs), [error filtering](../../test/releases.test.mjs) and [delivery](../../test/reminders.test.mjs) checks covered stale code, unsupported sources, denied access, timeout and failed dispatch. Skybridge HTTP preview returned the product version and an `UNSUPPORTED_REPOSITORY` action with the root remedy when no source was configured. It advertised 29 tools and the board resource. The view compiled with HTTP 200. In headless Chrome, Refresh changed the board from zero tasks to one new Ready task. The preview logged missing OAuth discovery and React refresh endpoints as in 8.6. The temporary server stopped.

**Build evidence.** [Release inventory](../../scripts/releases.mjs) verified all ten installed bundles. Three had headers older than schema 15, including the selected schema 13 build. Seven lacked schema headers and remain unknown. No installs were removed or repinned. `pnpm run verify` confirmed the existing 35-tool installation and offline resources on a fresh in-memory connection. An initial sandbox warning about PATH aliases cleared when repeated with normal CLI permissions. No existing Desktop session was reloaded. Biome reported an existing dangling link in the ignored local pnpm store. A sandboxed cancellation check failed during process-group inspection. The full suites passed with process permissions, retaining the strict cleanup requirement.

#### External objective repeat

Repeated the [8.4 acceptance matrix](#external-objective-baseline) on another clean copy of the four published files. Git tree `62ca6f16a59edd918b154f3c83fea23b4640bc86` matched. Syntax passed, zero bundled tests were discovered, all 126 new inputs returned undefined and the 42 compatibility checks passed before launch. One local Coordinator and two local Codex Workers used the [portable client](../../scripts/call.mjs) through a temporary wrapper on one fresh SQLite board. The wrapper selected the checked build and shared paths, removed pairing fields from output and invoked the fixed host verification command. Each chat supplied its own identity. All participants were Trusted under the same OS account. No cloud Worker, provider grant, VM, live data or production release change.

| Measured from first chat launch | 8.4 supervised | 8.8 managed |
| --- | --- | --- |
| Consent and setup | One request covering two decisions, five grouped setup actions | One approval covering the same copy and chat scope plus automated prompts. Same five actions plus dispatcher startup. |
| Initial chat turns | 3 | 3 |
| Managed assignments | 56–61 s, no Worker prompts | 65–66 s, two first-generation sends, both claimed by 86 s |
| Director assignment relays | 2 | **0** |
| Submissions and completion | 103–130 s | Both sealed by 116 s. Reports at 117 and 125 s. |
| Reviewer wake-up | One Director message including stop confirmation | One queued reminder at 119 s. Workers confirmed stoppage in evidence. No Director prompt. |
| Candidate and verification | 139–163 s, 255 ms check | Prepared at 140 s, verified at 153 s in 253 ms |
| Decisions and application | Applied at 178 s | Accepted at 178 and 179 s, applied at 185 s |
| Last workspace retired | 184 s | 190 s |
| User relays, retry assignments, corrections and extra trial approvals | 0 | 0 |

The original five setup actions were source preparation, baseline checks, shared client and board setup, launching the waiting pair, and launching the Coordinator with the scope and proposed split. The Director also started and stopped the authorized foreground dispatcher in 8.8. No pairing codes, statuses, results, assignment IDs or review decisions were relayed after setup. No manual follow-ups. The first reminder covered a later report because the reviewer reconciled the inbox. Both deliveries were acknowledged. [Check receipts before resending](../findings.md#assignment-delivery-and-review-reminders).

**Independent acceptance.** The Coordinator verified both files, ran `node --test weeks.test.cjs` on the host, reported 916 additional comparisons and applied one accepted digest. The Director separately matched the SHA-256 of both sealed submissions with the receipt inputs, the combined contents and the applied files. The receipt binds candidate digest `d13a6a8cff6efbc720101db67163d3a826270a05bbea6b20fcbd65fbf2fa79a7` to those inputs. The receipt recorded exit 0 and confirmed process cleanup. The Director reproduced 12 alias failures and six compatibility passes before changing the parser. All 18 passed on the applied copy and a second copy reconstructed from the patch. Both passed the independent 126 alias and 42 compatibility checks, including `2 wks` returning 1,209,600,000 ms and unchanged week formatting. Only the two approved files differed. The four original package checksums matched. SQLite integrity and foreign keys passed. No unread messages or remaining attempt or integration directories. The dispatcher exited and all three chats finished idle. The [documented replay](#reproduce-the-external-check) also passed from a fresh copy of the original package files.

#### Reproduce the external check

Use the reviewed [patch](fixtures/ms-weeks/weeks.patch) (SHA-256 `7a372e3acf6ea3f9770136c548c31052adb0c96c6e6f0e08861977881d78f4de`), [original checksums](fixtures/ms-weeks/SHA256SUMS), [MIT license](fixtures/ms-weeks/license.md) and [independent matrix](../../scripts/week-acceptance.mjs). Run from the project root after a frozen install. Use a trusted host. The first test run is a negative control. Confirm exactly 12 failed alias cases and six passes before continuing.

```sh
fixture="$PWD/docs/reports/fixtures/ms-weeks"
copy="$(mktemp -d)"
package="$PWD/node_modules/.pnpm/ms@2.1.3/node_modules/ms"
cp "$package/index.js" "$package/package.json" "$package/license.md" "$package/readme.md" "$copy/"
(cd "$copy" && shasum -a 256 -c "$fixture/SHA256SUMS")
node scripts/week-acceptance.mjs "$copy" baseline
(cd "$copy" && git apply --include=weeks.test.cjs "$fixture/weeks.patch" && node --test weeks.test.cjs)
```

```sh
(cd "$copy" && git apply --include=index.js "$fixture/weeks.patch" && node --check index.js && node --test weeks.test.cjs)
node scripts/week-acceptance.mjs "$copy" integrated
(cd "$package" && shasum -a 256 -c "$fixture/SHA256SUMS")
```

Remove only the disposable copy after inspecting it. This is a distribution-level regression check. The published package omits the upstream Mocha suite. Same-account Director verification satisfies the rehearsal. Independent human review remains necessary before relying on this change outside the trial.

## Outcome and lessons

The 8.1 pilot demonstrates Restricted MCP operations on disposable data. The 8.2 runner verifies trusted candidates on the host or in a fresh offline VM for the supported profile. The 8.3 checks catch incompatible sources and ownership conflicts before managed allocation. The [8.4 supervised baseline](#external-objective-baseline) required two assignment relays and one review prompt. The 8.5 synthetic trial reached application with no relays after setup. The [8.6 summary](#board-read-and-panel-results) stayed under budget and kept older decisions discoverable. Production remains Trusted on schema 13. The [8.7 upgrade](#operational-state-and-upgrade-results) passed on disposable data. The [8.8 repeat](#repeatability-results) delivered one independently reproducible external change with zero manual relays. Application took seven seconds longer than the baseline. Two runs establish feasibility, with no claim about speed or reliability across projects.

The operator still supplies the team, work split, board, paths and permission scope. Managed delivery uses default effort and local workspaces. Broader CI, automatic team selection, untrusted execution, live migration and rollout remain separate decisions. Before deployment, back up and rehearse against the actual board using the [upgrade procedure](../operator.md#upgrade-an-existing-board).
