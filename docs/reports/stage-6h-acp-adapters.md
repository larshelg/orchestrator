---
id: "6H"
title: Generalized ACP harness compatibility
status: completed
owner: director
depends_on: ["6D", "6G"]
current_phase: null
---

# Stage 6H · Generalized ACP harness compatibility

## Objective and scope

Introduce compatible local ACP Workers by writing and registering a reviewed adapter. Keep the Coordinator responsible for final acceptance, the assigned reviewer responsible for delegation, retries and integration, and a Worker limited to its attempt. Preserve Codex delivery, OpenCode defaults, Antigravity opt-in and existing receipts. The Director owns development and disposable experiments only. Exclude external plugin loading, production changes, cloud Workers, 6F, Stage 7, purchases, paid traffic, global settings, pushes and PRs.

## Acceptance criteria

A third independent, simulated ACP process must complete an assignment through the same reviewer tools, lease, session, scoped MCP write and review as the existing adapters with only adapter and registration changes. No test selection in the ordinary build. No harness-specific branching in the common driver, transport or reviewer routing. Separate harness, model profile, provider, credential source, billing policy, tool permissions and coordination. Reject unsupported combinations, missing decisions, drift, stale authority and unknown adapters without fallback. Preserve old data, replay and grant limits. Distinguish provider response, tool activity, seal, report, shutdown and acceptance. Investigate the 6G stalls experimentally and retain uncertainty if the cause cannot be established. Require a passing complete suite, isolated installed rehearsals and a clean local integration.

## Findings and design

ACP [initialization](https://agentclientprotocol.com/protocol/v1/initialization) lists v1 as current and v2 in preview. Support v1 [newline-delimited JSON-RPC over stdio](https://agentclientprotocol.com/protocol/v1/transports). Start a fresh [session](https://agentclientprotocol.com/protocol/v1/session-setup) with an absolute empty cwd and a single stdio MCP server. Use text, select [configuration options](https://agentclientprotocol.com/protocol/v1/session-config-options), [tool updates and permission decisions](https://agentclientprotocol.com/protocol/v1/tool-calls) and [prompt cancellation](https://agentclientprotocol.com/protocol/v1/prompt-turn). Keep optional file, terminal, elicitation, session history, remote and multimodal capabilities off. ACP [authentication](https://agentclientprotocol.com/protocol/v1/authentication) does not certify account billing. Refuse delivery if required observations are absent.

| Responsibility | [OpenCode](https://opencode.ai/docs/cli/acp/) | [Antigravity](https://antigravity.google/docs/ide/extensions/acp/) |
| --- | --- | --- |
| Version under test, launch | 1.18.18, pure, private XDG profile | signed 1.6.1, per-session sandbox, isolated Gemini directory |
| Provider and sign-in | MiniMax via tokenized local relay, saved or environment key | Google through existing CLI sign-in, verified Pro tier |
| Authorization | Request ledger, byte and token ceilings. Explicit subscription mode with [credit check](../findings.md#provider-request-accounting). Legacy metered route only simulated here. | One launch, 1–4 turns, serial lease, credit fallback off in both files |
| Settings, tools | model + effort, fixed allowlist, no interactive grants | model + thought_level, scoped agent, structured allow_once and hook |

Reuse [6C delivery and supervised review](../reports/stage-6c-opencode.md), [6D reservations](../reports/stage-6d-opencode-release.md#concurrent-reservations-and-recovery) and [6G scope checks](../reports/stage-6g-gemini-antigravity.md). Use a build-time registry and two existing units of authority. A universal cost conversion would invent data. Replace schema 12’s closed harness list once, bind grants by harness and check the migration on disposable data. Treat [pending input reports upstream](https://github.com/anomalyco/opencode/issues/27871) as a hypothesis. [Receipt ordering](../findings.md#worker-completion-and-harness-shutdown) and a successful 67-second pause rule out a shorter silence timeout as a safe fix.

## Decision history

| Date | Decision | Reason and effect | Authority |
| --- | --- | --- | --- |
| 2026-12-20 | Approve autonomous development, bounded trials, local integration and retirement | Included quota only after fallback checks. No release or live board operations. | User request in acting chat |
| 2026-12-20 | Use compiled adapters and isolated registration tests | Prevent board-supplied executables and keep experiment code out of the release. Use scripted reviewers for deterministic trials. | Director within approved scope |
| 2026-12-20 | End tool authority before teardown and reject recognized subscription credentials in metered modes | The third adapter exposed a late write. A restart trial showed why the runner must distinguish credential routes. | Director within approved scope |
| 2026-12-20 | Retain deadlines and separate provider and tool observations | Interrupted streams failed promptly. No experiment established the cause of the 6G timeout. | Director within approved scope |

## Development checklist

### 6H.1 · Establish the baseline
- [x] [Baseline](#baseline) · Verify 6G ancestry, current protocol, harness differences and a baseline replay. Record stall hypotheses.

### 6H.2 · Register and negotiate
- [x] [Registration and policy](#registration-and-policy) · Drive reviewer choices, runner startup and settings through adapter registration. Reject invalid identities, protocol, selection and changed settings.

### 6H.3 · Preserve authority
- [x] [Registration and policy](#registration-and-policy) · Migrate schema 12 with crash rollback and two reopens. Preserve both queues, approvals and fingerprints. Reject cross-harness grants and out-of-scope follow-ups.
- [x] [Registration and policy](#registration-and-policy) · Test credentials, quota, request and turn limits, scoped tools, cancellation, lease loss, recovery and receipt races.

### 6H.4 · Exercise an independent adapter
- [x] [Independent adapter](#independent-adapter) · Through an isolated build prove selection, real stdio negotiation with distinct option keys, scoped work, one decision and no replay. Check denial and cancellation. Verify the ordinary build excludes it.

### 6H.5 · Investigate and verify both harnesses
- [x] [Stream investigation](#stream-investigation) · Compare complete and interrupted exchanges and a delayed tool or response on real OpenCode. Add bounded diagnostics and regression checks. Keep failed cases and unknowns.
- [x] [Harness checks](#harness-checks) · Run installed scripted OpenCode checks for both billing paths and bounded synthetic subscription checks on both harnesses when fallback is verified. Stop the affected live path on uncertainty. Inspect receipts and cleanup separately.

### 6H.6 · Close development
- [x] [Verification](#verification) · Pass pnpm check, verify reviewer tool contracts and pin, reconcile documentation and links.
- [x] [Local integration](#local-integration) · Repeat the suite on local main and retire the merged worktree and branch.

## Evidence

### Baseline

20 December 2026. Clean main 375a6b6 includes be7b68c. Dedicated codex/stage-6h checkout, Node 26.7.0 and pnpm 11.25.0. Offline store lacked the React archive. Cloned the existing dependency directory locally with the same lockfile. The 6E pin remains separate. No active trial inherited.

The temporary path selected a different pnpm store. Used the local dependency copy and disabled pnpm’s automatic reinstall check for this shell only. pnpm check passed 139 tests on b878d55f74f1. Real OpenCode and scripted Flash completed the mixed replay in three requests at each effort, mean 7.5. Test incomplete SSE separately from a stall after tool invocation or after a committed receipt.

### Registration and policy

The first suite after the change passed 137 of 139. The new SQL grant trigger denied a raw launch before the old reviewer trigger. Updated the assertion to require the new denial. A schema 9 job lost provider authority as required, but the new status field exposed an outdated fixture expectation. Assert unknown billing when no grant exists. The registry supplies reviewer choices, preparation, prompt guidance and session policy. The operator CLI retains the 6G commands.

Build 2ec8639986b9 passed all 139 existing tests. Two added [adapter tests](../../test/adapters.test.mjs) passed separately. A separate upgrade used the actual 6G b878d55f74f1 Store, both queued profiles, one working lease and an unconfirmed reservation on a synthetic board. Forced process exit inside the schema 13 transaction left schema 12 and all 16 rows across ten tables intact. Two reopens matched original fields and rowids, both launch replays returned their original attempts, the reservation remained unconfirmed and integrity and foreign keys passed. The old binary rejected schema 13. No live database. OpenCode reconnect, mixed review and installed subscription simulation passed, including cancellation, one acceptance after grace, three reservations and no restart send.

### Independent adapter

20 December 2026. [Compatibility test](../../test/compatibility.test.mjs) added one [example adapter](../../scripts/acp-example/adapter.mjs) during temporary bundling. An independent Node [peer](../../scripts/acp-example/agent.mjs) negotiated engine and intensity from grouped choices. It used a real scoped MCP subprocess. The installed reviewer rejected an ungranted launch and the wrong harness. Shell permission and the sibling read were denied. The Worker submitted 42 from 41, the reviewer checked the bytes and replayed acceptance, and one worktree was retired with source unchanged. A separate pending run cancelled with no receipt. The ordinary build lists only two adapters.

The first drift test only checked disconnect. A stronger version tried to report on stdin closure after an unauthorized effort change. A second receipt appeared. The driver now ends delivery before awaiting exit and MCP requires a live turn. The repeat denied the write. The runner lease check now applies to both paths. One existing denial test encountered the more specific lease error, so the error retains explicit denial wording. The full suite passed 143 tests on bad75bca598c including bad version and missing capability responses.

### Stream investigation

20 December 2026. [OpenCode experiment](../../scripts/acp-stalls.mjs) used synthetic value.json in private Git worktrees, real OpenCode 1.18.18, the scoped Worker server and a scripted reviewer. Predicted that closing an HTTP 200 response during tool input might reproduce the sustained [6G.7 stall](../reports/stage-6g-gemini-antigravity.md#live-subscription-team). All jobs used Flash Medium and at most three sends. The first run used bad75bca598c.

| Controlled change to the second response | Observation |
| --- | --- |
| Split the submission into 11-byte chunks separated by about 3 ms | Three reservations, correct sealed 27 and count 3, report and normal shutdown |
| End HTTP after tool start, before input delta | Two confirmed responses, pending then failed and idle within 2.5 seconds, no seal or report. The test stopped the idle process at 15 seconds, inspected and recovered. |
| Add 1.8 seconds before delivering the complete arguments | Pending persisted across the delay, then in progress and completed. Verified file and receipt, three sends. |

The truncated exchange reproduced a pending tool and zero unconfirmed reservations. It did not reproduce a 180-second pending turn. The [6D timing](../reports/stage-6d-opencode-release.md#independent-installed-trial) remains reason to retain the original timeout. No attribution to the provider, network or OpenCode is justified.

On 357ee01efbb1 the repeat recorded whether a message_stop event line appeared before clean EOF. The truncated input produced 0 and the complete streams produced 1. Last successful scoped MCP return time remained distinct from provider and ACP activity. These bounded observations affect neither authority nor retries. The upgrade comparison with 6G passed again including null diagnostics on old rows.

### Harness checks

20 December 2026, 357ee01efbb1. All 144 tests passed. Real OpenCode scripted reconnect, two simultaneous worktrees and reviewed retry passed. The integration digest remained 70a9fa666120192e799411b10f929ce54212327189113871e0f3381bc4a6bfef. Both installed variants used disposable pins and scripted provider traffic. The first subscription restart used a plan-format key as a normal environment credential and exited 1. The strengthened [fixture](../../scripts/acp-installed.mjs) checks that rejection, then requires a successful restart with an independent synthetic environment key and no duplicate delivery. Both repeats passed with three reservations and two uncertain exchanges each. Both verified 35 tools and both offline resources. The in-memory Skybridge HTTP preview exposed 35 tools and rejected each local control. No view changed.

**MiniMax.** The [console](https://platform.minimax.io/console/usage) showed Yearly Plus, Auto credit usage off, zero credits and both windows at 0% at display precision. The private OpenCode subscription entry matched both reset windows (17 and 257 minutes) at the [official endpoint](https://platform.minimax.io/docs/m-plan/usage-rules). Both statuses were active. [Overage rules](https://platform.minimax.io/docs/m-plan/faq) require the separate switch check. No setting changed. The live development run used a new grant for one synthetic file and three requests with quota checked before each. All three HTTP responses ended with a stream marker. The second completed at about 6.2 seconds, then a successful MCP submission and terminal report followed at about 6.4 seconds. The reviewer independently verified 27 over three values, checked the seal against disk and accepted once. The third response finished at about 7.7 seconds. The ACP prompt did not finish within the report grace period. The runner recorded report_grace_elapsed and finished by 16.8 seconds. This demonstrates a post-report delay, distinct from the earlier missing submission. No retry.

**Gemini.** The [isolated installed trial](../../scripts/gemini-installed.mjs) ran the Google-signed Antigravity 1.6.1 CLI with a verified Pro session, both private credit settings false and no API key. Gemini Neon Low reported the missing input. The scripted reviewer acknowledged it, supplied 27, replayed the follow-up and verified 15 + 27 = 42. Both turns ended normally in the same session, reporting 3,563 and 3,016 tokens. One accepted receipt. The unrelated customization marker stayed absent. [CLI credit controls](https://antigravity.google/docs/cli/credits/) are separate from Coordinator's turn count.

These trials used real subscription Workers and deterministic reviewer scripts. No independent Desktop review or new chat was needed. Neither usage metadata nor the grant ledger proves invoice-level costs. Test installations, boards, repositories and profiles were disposable.

### Verification

20 December 2026. Candidate b6db53c built 357ee01efbb1 on schema 13. pnpm check passed again after the installed fixture correction. The registry lists only OpenCode and Antigravity. The operator instructions, architecture, selection guidance, specification, findings and handoff agree. Both reviewer skill validators passed. All 836 local Markdown references and fragments resolved. No diagrams or views changed. The fresh in-memory pin verifier confirmed 35 tools and both views on 52b455f31b1b. A sandbox PATH alias warning did not affect the result. No native candidate discovery or live upgrade.

### Local integration

20 December 2026. Fast-forwarded local `main` from 375a6b6 through e7cbceb. On main, `pnpm check` passed lint, formatting, type checking, build and 144 of 144 tests with no skips. The build ID matched the subscription trials, 357ee01efbb1. Repeated both reviewer skill checks and `pnpm run verify` against the unchanged installed pin with an in-memory store. The latter confirmed 35 tools and two offline views on 52b455f31b1b.

Ran the scripted `acp-replay`, `acp-worktrees`, `acp-mixed`, `acp-stalls` and both `acp-installed` variants again on main. The mixed digest matched. Fragmented and delayed input produced valid seals. Truncation produced two reservations and no seal. Neither installed restart duplicated delivery. No additional live provider calls were needed. Confirmed ancestry and a clean checkout, then removed the dedicated worktree and deleted the merged local `codex/stage-6h` branch. No push or pull request.

## Outcome and lessons

All six phases passed for local development. A developer can [register a compatible harness](../architectur.md#add-a-compatible-harness) using the existing authority models. The independent example required no changes to common delivery or review. A new metered provider still needs explicit request validation and credential handling. The trial did not establish compatibility with arbitrary ACP implementations.

Check the verified files and receipt before retrying. A tool may never receive its arguments, or a harness may stay busy after a successful report. The new diagnostics distinguish those observations. The original 6G timeout remains unexplained. Keep use supervised and limited to approved synthetic work.

Development ended with 6E still selected on schema 11. The following rollout was authorized separately.

## Project upgrade and recovery

20 December 2026. Rebuilt local main at `5d32679`. All 144 tests passed, including interrupted migration with an approved OpenCode delivery. Verified both release directories and staged `357ee01efbb1` without changing the 6E pin. No runner, gateway or dispatcher was active. The private recovery directory beside the board holds a consistent SQLite backup, the original project config and pin `52b455f31b1b`.

On separate copies, compared the 6E reviewer snapshots with 6H after migration from schema 11 to 13 and again after reopening. Only the snapshot timestamp was excluded. Checked all 77 original records by key, including row IDs where present, all four reviewer views and inboxes, integrity and foreign keys. The new turn grant table was empty. The old binary refused the migrated copy. A deliberately changed session on a third copy failed the comparison.

Rechecked the live board against the backup and confirmed the writer lock was available. Selected 6H for this project and opened the board with the installed CLI. Both live passes matched the rehearsed schema and data. Three tasks were done, four blocked and all seven deliveries acknowledged. The four reviewer inboxes stayed empty. Only the build references and managed checksum changed in the config. The workspace root was preserved.

`pnpm run verify` confirmed 35 tools, both offline views and both local seven-tool cloud catalogs. A fresh Desktop chat returned `357ee01efbb1` for loaded, disk and configured builds over stdio with `reloadRequired: false`. The existing Director chat still loaded `b5c1b8a83d25` and reported a required reload. [Reconnect stale chats](../../README.md#install-and-reload) before board writes. No provider grants, tunnel, remote catalog refresh or global configuration changes.

**Recovery.** A pin change alone cannot return this board to 6E. Prefer a compatible forward fix. For a separately authorized restore, stop all writers, back up the current board including committed WAL data and reconcile any later changes. Restore the matching schema 11 snapshot and 6E config together, keeping newer WAL and shared memory files separate. Check [integrity, reviewer views and fresh connections](../../README.md#install-and-reload) before resuming.
