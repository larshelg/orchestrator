---
id: "6G"
title: Local Gemini Workers through Antigravity ACP
status: completed
owner: director
depends_on: ["6D"]
current_phase: null
---

# Stage 6G · Local Gemini Workers through Antigravity ACP

**Completed in isolated development · 20 December 2026.** All 16 checks passed on the [amended scope](#decision-history). The [live subscription team](#live-subscription-team) combined Codex, MiniMax and Gemini patches for a verified total of 94 over nine inputs on candidate `b878d55f74f1`, schema 12. The MiniMax task needed two supervised recoveries. Use this candidate for supervised evaluation. Production remains on Stage 6E.

## Objective and scope

Let a Coordinator or Orchestrator in Codex Desktop assign work to a Gemini Worker running through Google's official Antigravity CLI on the same Mac. The reviewer should be able to monitor progress, handle a blocker, request a retry and verify a submitted patch through the existing board.

Use a single operator's Antigravity subscription. Keep SQLite, worktrees, review and integration local. Prompts, tool descriptions, tool results and assigned file contents may reach Google. Begin with synthetic text on disposable boards. No cloud gateway or [Stage 6F](../plans/stage-6f-on-demand-cloud-workers.md) setup is required.

**Boundary with 6H.** Make the smallest changes needed for Antigravity and the existing OpenCode path to coexist. Record which assumptions differ between them. Reserve general support for other compatible ACP harnesses, adapter registration and reusable compatibility tests for 6H.

## Acceptance criteria

- A local reviewer can select Gemini, launch and monitor an authorized attempt, handle a follow-up and review its evidence without the Director relaying Worker prompts. A repeated request cannot launch a second Worker.
- The selected model and any requested thinking level are verified against the actual session. Unsupported settings stop delivery. The board distinguishes unavailable observations from a confirmed setting.
- A Worker can use only its assigned tools and files. Cancellation, expiry, replacement or loss of the runner prevents stale writes. A committed receipt survives an interrupted ACP turn.
- Antigravity must use personal subscription sign-in with no API key or credit fallback. For 6G.7 MiniMax may use the existing OpenCode subscription key with included quota only. Verify the subscription route and that automatic Credit usage is disabled before live execution. Stop on uncertainty or quota exhaustion. No pay-as-you-go, purchased credits, additional purchases, credential export or silent switch.
- A reviewer verifies a mixed team's combined result from the installed candidate on disposable data. Existing Codex and OpenCode workflows, grants and MiniMax accounting still pass. Installing the candidate leaves Gemini disabled by default.

## Research and proposed design

### What the research established

**20 December 2026.** Google [announced the consumer transition](https://developers.googleblog.com/an-important-update-transitioning-gemini-cli-to-antigravity-cli/) from Gemini CLI to Antigravity. The [Antigravity terms](https://antigravity.google/terms/) and [FAQ](https://antigravity.google/docs/faq/) describe using the unmodified agent through supported interfaces, including ACP. Keep authentication inside Antigravity. Never extract a Google token for OpenCode, pool personal accounts or turn the harness into a model proxy.

The [ACP guide](https://antigravity.google/docs/ide/extensions/acp/) documents ACP v1 over stdio, `--process-per-session`, terminal sandboxing, cancellation, permission prompts and session options. The CLI can reuse its own sign-in. Antigravity settings and hooks can also affect the session. A separate process alone cannot enforce file ownership.

The [plans](https://antigravity.google/docs/plans/) and [CLI credit controls](https://antigravity.google/docs/cli/credits/) describe variable quota use and optional credit fallback. One ACP prompt can involve several internal requests. Coordinator can bound launches, turns, elapsed time and concurrency. Exact provider request counts and guaranteed parallel capacity remain unverified.

**Observed on this Mac.** The research found Antigravity Desktop 2.42.0. The shell and standard installation paths did not reveal a standalone `agy` executable. CLI version, sign-in, model availability, subscription settings and ACP behavior are unverified. No Gemini session ran.

### How Gemini fits the existing runner

| Responsibility | Proposed approach |
| --- | --- |
| Launch and monitoring | Reuse the [foreground runner](../architectur.md#installed-runner-lifecycle) and [ACP driver](../../src/acp-driver.ts). Start one Antigravity process per attempt in a clean directory. Test `agy acp --process-per-session --sandbox` against the actual binary. |
| Session settings | Discover the account's available models. Translate a reviewer's effort request to Antigravity's optional `thought_level` and verify the response. Keep execution mode separate. [OpenCode](../../src/opencode.ts) currently expects `effort`. |
| Reporting and edits | Test the [ACP session setup](https://agentclientprotocol.com/protocol/v1/session-setup) with the existing [Worker MCP server](../../src/acp-worker.ts). Evaluate a [custom agent](https://antigravity.google/docs/subagents/) for restricting built-in tools. Verify the actual capabilities before exposing project data. |
| Authority and cost | Bind the harness, model, data scope and limits to the reviewer and attempt. Keep Antigravity permission separate from [MiniMax approvals](../../src/acp-provider.ts). Preserve the MiniMax relay and its [request accounting](../findings.md#provider-request-accounting). |
| Recovery | Use the [board receipt and harness status](../findings.md#worker-completion-and-harness-shutdown) to decide whether to wait, review or replace. Keep the ACP session ID separate from the Worker UUID. Resume and fork grant no board authority. |

## Decision history

| Date | Decision or proposal | Reason and effect | Authority |
| --- | --- | --- | --- |
| 2026-12-20 | Formalize Gemini through Antigravity first. Reserve broader ACP compatibility for 6H. | Test a second real harness before choosing a general interface. | User requested the 6G plan first. |
| 2026-12-20 | Start with a supervised subscription-only pilot. | Establish authentication, tool isolation and quota behavior before managed edits. | Director recommendation pending approval. |
| 2026-12-20 | Approve all eight phases in an isolated worktree at 5c601ed. | Local tests and commits only. Use the official subscription, no paid API or fallback, live changes or general adapters. Script MiniMax where necessary and retain the real mixed-team criterion. | User in acting Director chat. |
| 2026-12-20 | Share the reviewer allowlist and keep subscription grants separate. | Each Antigravity request UUID authorizes one task and exact effort and data scope. Use a single installed foreground runner per reviewer and a single active Gemini lease per board. | Director within approved scope. |
| 2026-12-20 | Retain 6G.7 after verification of the corrected candidate. | The existing MiniMax route requires paid API authorization. No zero-charge route was verified. The two scripted runs establish integration but cannot establish real provider participation. | Director applying the user's spending boundary and original criteria. |
| 2026-12-20 | Amend 6G.7 to allow included MiniMax subscription quota alongside Google AI Pro. | The earlier restriction prevents extra spending. Only the saved OpenCode subscription key is approved for MiniMax, subject to independent billing and fallback verification. Keep the live mixed trial and all other boundaries. | User amendment in the acting Director chat. |
| 2026-12-20 | Disable only Auto credit usage on the existing MiniMax subscription and leave it off. | The authenticated console showed the switch on despite zero available Credits. The user explicitly authorized this one account preference change. No plan change or purchase. | User confirmation in this chat. |
| 2026-12-20 | Close 6G after the live repeat and cleanup. | The amended objective and all checks passed with supervised recovery. Retain the timeout evidence and keep release selection separate. | Director verification within approved scope. |

## Development checklist

### 6G.1 · Verify the local CLI and authentication path

- [x] [CLI probe](#cli-probe) · Locate the official CLI or agree on installation. Record its absolute path, version and supported ACP flags. Check the protocol handshake and behavior without authentication before sending a prompt.
- [x] [Evidence](#subscription-profile) · Verify the intended personal sign-in, available Gemini models and credit fallback setting without reading or storing credentials. Stop if the account, billing route or inherited configuration is ambiguous.

### 6G.2 · Complete one synthetic text assignment

- [x] [Evidence](#installed-text-trial) · With authorization, run one bounded attempt in an empty directory on a disposable board. Supply only `update_progress`, `report_blocker`, `complete_task` and `fail_task`. Confirm a real native tool call reaches the intended attempt.
- [x] [Independent review](#desktop-team) · Exercise a blocker and follow-up. Require one terminal receipt, an independent review and clean shutdown. Record any manual intervention.

### 6G.3 · Prove permission and subscription boundaries

- [x] [Evidence](#isolation-repeat) · Use harmless fixtures to check inherited hooks, skills, plugins, unrelated MCP servers, shell, browser, subagents and out-of-scope file access. Deny unexpected requests and check actions that may run without prompting.
- [x] [Evidence](#subscription-profile) · Exercise missing authorization, expiry, quota exhaustion and disabled credit fallback with simulations first. Confirm there is no paid fallback or automatic retry. Distinguish observed usage from enforced limits. Keep managed edits blocked if isolation is unresolved.

### 6G.4 · Integrate Antigravity alongside OpenCode

- [x] [Evidence](#delivery-and-recovery) · Add explicit harness selection to launch, status and follow-up. Bind the choice to the run. Reject mismatched approvals, unsupported settings and duplicate delivery. Preserve existing jobs and reviewer permissions.
- [x] [Evidence](#delivery-and-recovery) · Verify both paths independently. Gemini must work without MiniMax credentials. OpenCode must still work when `agy` is missing. Record reusable differences for 6H.

### 6G.5 · Verify managed worktrees and patch submission

- [x] [Evidence](#desktop-team) · Add scoped `read_file` and `submit_changes` for approved paths. Verify base, content hashes, sealed submission and independent integration in a disposable repository.
- [x] [Evidence](#delivery-and-recovery) · Reject cross-attempt reads, out-of-scope writes and stale submissions. Exercise two isolated assignments and check that neither can alter the other's work or the source checkout.

### 6G.6 · Verify reasoning, cancellation and recovery

- [x] [Evidence](#desktop-team) · Compare requested and reported settings. Test an unsupported option and a reviewer-directed retry at a higher supported level. Preserve the first attempt and its evidence.
- [x] [Evidence](#delivery-and-recovery) · Interrupt before and after a report, restart the runner and replay an uncertain request. Verify stale writes fail, no turn is silently resent and the reviewer can recover without duplicate acceptance.

### 6G.7 · Run a mixed local team

- [x] [Live team](#live-subscription-team) · With separate chat and provider authorization, have a local reviewer coordinate Codex, OpenCode with MiniMax and Antigravity with Gemini on one synthetic objective. Record actual concurrency, costs where observable and any Director intervention.
- [x] [Evidence](#desktop-team) · Require separate ownership, independent review, a verified combined result and cleanup. Distinguish a queued job from one actually running.

### 6G.8 · Package and rehearse the release

- [x] [Evidence](#candidate-checks) · Run `pnpm check` and exercise the packaged runner outside the checkout in a temporary installation. Verify both adapters, disabled defaults, failure handling, recovery and compatibility with existing boards.
- [x] [Installed repeat](#installed-repeat) · Verify a fresh Desktop connection and a real Gemini assignment against the isolated installation. Update setup, role guidance, architecture, findings and handoff. Record deployment status separately. Live activation needs its own decision.

## Evidence

### CLI probe

20 December 2026, before implementation. The existing Google-signed executable at `/Users/larshelg/.local/bin/agy` passed macOS strict signature verification outside the sandbox (team EQHXZ8M8AV). The sandbox reported an invalid signature and denied a local bind. The isolated repeat negotiated ACP 1 with Antigravity ACP Server 1.6.1 over stdio and returned −32000 on session/new with an empty HOME. No prompt. Used `acp --process-per-session --sandbox --disable-telemetry --include-default-customizations=false`. The ACP subcommand also accepts --agent and --gemini-dir. The ordinary CLI rejected --gemini-dir.

The existing sign-in worked with an empty environment apart from HOME, PATH and TMPDIR and a fresh --gemini-dir. ACP reported g1-pro-tier and gemini-4-neon with low, medium, high and xhigh. Other choices included gemini-4-carbon, gemini-helium, gemini-4-hydrogen and orchestrators. We exclude orchestrators and non-Gemini models. The official usage query returned 99% remaining for both Gemini windows and zero turns. No tokens were extracted. A fresh profile enabled swarm. Explicit plugin disablement persisted. A synthetic MCP server received discovery, initialize and tools/list. Discovery alone does not establish execution.

### Subscription profile

20 December 2026. [Google's settings reference](https://antigravity.google/docs/settings/?tab=cli) identifies useG1Credits as off by default. The pilot requires false in the temporary profile's antigravity-cli/settings.json, an explicit false in config/config.json userSettings, the signed 1.6.1 binary and g1-pro-tier from session/new. Verify profile bytes after session creation and before sending or granting permission. A probe setting only the first file did not copy the key to config.json. No inference from a missing key. No global changes or credentials in Coordinator. The ACP response supplies tier, not an invoice or account identifier. The [tests](../../test/gemini.test.mjs) reject missing grants, unsupported settings, modified credit preferences, and expired or revoked authority. A simulated quota error stopped after one prompt with no provider substitution. No real quota was exhausted.

The custom agent excludes default components. The model still listed list_resources, read_resource and manage_task in addition to call_mcp_tool. A separate synthetic prompt invoked those three helpers. The private PreToolUse hook observed and denied all three, no resource call reached the test server. An earlier request for shell, browser, files and a subagent produced no such calls or changes to a synthetic neighboring file. A refusal or absence alone is weak evidence. [User hooks can fail open](https://antigravity.google/docs/hooks/?tab=cli). Keep the runner confined to trusted synthetic trials. No claim of a general OS sandbox.

### Installed text trial

20 December 2026. Build `e174c6791e08`, schema 12, [temporary installation](../../scripts/gemini-installed.mjs) with the official CLI. The first permission probe cancelled a completion and observed no tools/call. The second established the structured server and tool names. The runner accepts only a matching session, coordinator server, matching arguments and one allow_once option for an assigned tool. The four-tool text assignment reported a real blocker. The scripted reviewer supplied the missing value, independently checked the sum and evidence, replayed launch, follow-up and acceptance and confirmed two turns, one terminal receipt and clean shutdown. Both turns reported end_turn at gemini-4-neon Low (3,559 and 3,009 reported tokens). No Director relay, separate Desktop reviewer or actual charge measurement in this check. Temporary installation removed.

### Delivery and recovery

20 December 2026. Candidate `366746c9cb56`, schema 12. All 134 tests passed with pnpm check. [Regression tests](../../test/gemini.test.mjs) include a crash during schema 11 migration and two reopens preserving the OpenCode grant and pending job. A separate connection took over an expired runner before and after a simulated report. The original request stayed at one turn. The reviewer accepted the receipt idempotently or recovered and obtained a separate launch grant. Cancellation, expiry, revocation and runner loss fenced writes. Two synthetic assignments exercised out-of-scope reads, writes, stale submissions and source preservation. No real process crash is claimed for the Gemini delivery test.

OpenCode 1.18.18 passed acp-replay, acp-worktrees, acp-mixed and acp-installed with scripted MiniMax on the same build. The installed fixture used a temporary HOME without agy. Two unconfirmed reservations survived shutdown and no turn repeated. Gemini ran with no MiniMax key. No live pin or board access.

### Isolation repeat

On 20 December 2026 the [installed text repeat](../../scripts/gemini-installed.mjs) on 366746c9cb56 left the marker absent for a synthetic operator-project SessionStart and PreInvocation hook and an unrelated MCP server. A conflicting arithmetic skill did not change the verified 42. Gemini reported 3,590 and 3,127 tokens. This observes effects, not the private model context. The temporary profile kept the default swarm plugin off. Earlier helper probes and the guard tests cover additional tools. This evidence applies to the tested CLI, restricted agent and synthetic fixtures. Recheck after any CLI or customization change before granting new access. The real CLI rejected thought_level ultra for Neon with −32602, without a prompt.

### Desktop team

**20 December 2026 · 366746c9cb56 · schema 12.** A new local Desktop reviewer and a new local Codex Worker opened the installed server through a temporary stdio client, using their Desktop thread IDs and a shared disposable database. The reviewer verified the loaded, disk and configured IDs. This exercises a fresh connection from Desktop. The projectless chats did not load a native candidate tool catalog. The Director supplied the objective, synthetic inputs, controlled partial checkpoint, operator grants, runner startup and deterministic verifier. The reviewer selected and sent assignment instructions through the client, inspected the blocker, requested a retry, reviewed the integration and retired all five worktrees without Director relay. No intervening messages were needed. Initial task creation without criteria failed validation and the reviewer corrected it.

| Attempt | Evidence |
| --- | --- |
| 1 · Codex | alpha.json, 18 over 3, accepted. Claim-to-completion overlapped Gemini by 5.33 seconds. |
| 2 · Gemini Medium | gamma.json, 49 with count deliberately missing. Sealed digest starts 8f093eaf45a4. Reviewer requeued for High. |
| 3 · OpenCode 1.18.18 | beta.json, 27 over 3. Real harness and three confirmed local relay reservations with scripted MiniMax M3 responses. No external MiniMax request. |
| 4 · Gemini Low | Delta requested the missing integer. Reviewer supplied 27 after the blocker, acknowledged it and independently confirmed 42. Two turns and one acceptance. |
| 5 · Gemini High | New worktree and session at the same base, 49 over 3. Sealed digest starts f01f6928978d. |

All four ACP sessions were distinct. ACP attempts ran serially despite simultaneous queue entries. Both Gemini file attempts showed a failed tool event before a successful combined submission. Only the status was retained, so the cause is unknown. No new turn or duplicate submission was required. Requested and observed settings matched. Gemini reported 8,305, 3,814, 3,452 and 10,975 tokens over four turns. Internal provider calls, Codex cost and actual billing are unverified.

The reviewer ran the installed verification command before acceptance and rechecked after application on base `82567cf7a365a5153cf6ec0c36e63f975b0301c0`. Digest `ce63c3a667445375886524b5a2e9f9785cd0d9ec715b034e159d4797db3c3413`. Independently recomputed all four SHA-256 patch hashes, verified three changed files, total 94 and count 9. Four tasks done, one preserved requeue, four acceptances and no unacknowledged deliveries. Integrity and foreign keys passed. Only the source worktree remained. The reviewer and Worker chats remain in Desktop.

### Candidate checks

**20 December 2026.** Milestone bca1c5a passed 134 tests. The Skybridge preview initially could not bind in the sandbox. The first external probes missed the startup message on stderr and then reached the listener too early. After waiting for readiness, all three changed tools advertised both choices and denied HTTP preview calls. No view changed.

A new test against bca1c5a exposed a follow-up from the same reviewer on a connection outside the original project and build. The runner lease check alone did not constrain the calling server. The correction checks the recorded project and build before any follow-up or replay. The regression now denies development, wrong project and wrong build connections while allowing a matching reconnect and one idempotent replay. Build `c4e71ee9b7e7` passed all 135 tests with pnpm check. Production pnpm run verify on an in-memory connection still found pin 52b455f31b1b, 35 tools and both offline views. Codex warned that it could not create PATH aliases in the sandbox. No production migration or activation.

The corrected build also passed acp-replay and acp-installed with OpenCode 1.18.18. The repeat confirmed an accepted receipt after trailing turn cancellation and no duplicate after restart. A second migration rehearsal used the actual 52b455f31b1b binaries installed in a temporary project to create a schema 11 board with a queued OpenCode assignment. The candidate upgraded and reopened it twice. All ten original rows across eight populated tables matched, integrity and foreign keys passed, and no Gemini grant appeared. The old job was inspectable but absent from the new build's queue. No live data was used.

### Installed repeat

**20 December 2026 · corrected revision 83dad79 · c4e71ee9b7e7 · schema 12.** The same Desktop participants independently repeated the whole objective using new stdio connections, a new temporary installation, fresh grants and base `1d2ceb441c788bc86f94f5fe22936a8dc840ac93`. The reviewer confirmed loaded, disk and configured builds with no reload required. The temporary client used the installed server and the Desktop identities. Native discovery in a project pinned to the candidate was not exercised. The reviewer chose the Worker instructions and decisions. No Director intervention during delivery or review.

The initial Gemini Medium attempt overlapped the Codex assignment by 10.64 seconds between their claims and the first completion. The other ACP jobs waited. The real Low blocker and follow-up stayed on a single session with two end_turn results and one accepted receipt. The reviewer preserved the partial Gamma, requested High and independently verified the corrected files before accepting. Gemini reported 8,333 Medium, 4,085 and 3,575 Low, and 10,688 High tokens. Transient failed tool events recurred before successful reports. No turn was resent. The OpenCode transport used three local scripted responses. No live MiniMax authentication, cost or latency was measured.

Independent SQLite and Git checks on both fixtures found matching sealed patch digests for each of four submissions, three changed source files and the same integrated digest, total 94 over nine inputs. The intermediate Gamma files had different whitespace across trials. Each board had four accepted tasks, one requeue, no outstanding deliveries, no active runner, four retired workspaces and a retired integration. Integrity and foreign key checks passed. Both operators exited. Temporary projects, profiles and repositories were removed. The Desktop test chats remain.

### Release decision

The candidate is ready for further isolated evaluation. Leave production at 52b455f31b1b on schema 11. Gemini is disabled without an explicit grant and selected runner. Keep the profile checks tied to 1.6.1. The [operator instructions](../../README.md#local-gemini-pilot), [review procedure](../../.agents/skills/coordinator-orchestrate/references/choose-worker.md#before-an-antigravity-launch) and [architecture](../architectur.md#local-antigravity-pilot) cover the pilot. Keep broader compatibility in 6H.

At the original checkpoint the stage paused at 6G.7 pending authority and a verified MiniMax billing route. The [amendment](#minimax-subscription-check) and [live repeat](#live-subscription-team) resolved that dependency. Any production rollout needs a separate decision, a backup, a migration rehearsal and a native build check.

### MiniMax subscription check

**20 December 2026 · amended 6G.7.** The original assumption that an OpenCode API entry necessarily meant pay-as-you-go was too broad. The private saved MiniMax entry uses type api and the subscription key format. The new selector loaded it in memory and MiniMax's official read-only endpoint accepted it. Both general windows were active and showed 0% used at the observation. A separate pool was also returned. No secret or raw response was recorded. The sandbox initially blocked DNS. A permitted read-only repeat succeeded.

[The provider agreement](https://platform.minimax.io/protocol/paid-agreement) distinguishes standard API and subscription keys. [OpenCode setup](https://platform.minimax.io/docs/m-plan/opencode) documents the subscription provider and compatible Anthropic endpoint. [Token Plan transition guidance](https://platform.minimax.io/docs/m-plan/token-plan-notice) preserves existing subscriptions. [Usage rules](https://platform.minimax.io/docs/m-plan/usage-rules) describe the five-hour and weekly status fields. The [FAQ](https://platform.minimax.io/docs/m-plan/faq) warns that automatic Credits may fund overages after included quota is exhausted. A successful response cannot establish that automatic consumption is disabled. The usage response contained no Credit toggle. The local mmx CLI was signed out. The account console initially required sign-in.

Candidate `b878d55f74f1` passed pnpm check with 139 tests. OpenCode 1.18.18 passed both packaged acp-installed rehearsals, one with the normal credential path and one with scripted subscription credentials and quota responses. Both retained three reservations, two unconfirmed responses and one accepted report after interruption. The subscription variant checked startup and each model send. Restart used the ordinary source with no outstanding job. The added tests cover ambiguous slots, ordinary keys, source mismatch, exhaustion, malformed replies and cancellation during lookup. The runner relies on a scoped operator confirmation for the console setting. At that point no provider preference had changed.

**Earlier pause after fa51669, resolved below.** The user authorizes included quota and no extra spending. This supersedes the original assumption that all live MiniMax usage is excluded. The prior status was in_progress. Before a live request, confirm automatic Credit usage is off in the matching account's Settings. The signed-out console and usage API could not establish it. At this checkpoint there had been no live model delivery under the amendment.

The repeat below used [the subscription-only controls](../../README.md#minimax-subscription-only) and a fresh board.

### Live subscription team

The signed-in Yearly Plus console initially showed Auto credit usage on with a zero Credit balance. After the user approved the specific exception, the Director switched it off and verified the off state again after reload. The confirmation stated that requests may stop at the limit. The console and the saved key's general pool both showed 0% usage with matching 53-minute and 293-minute reset intervals. No other setting was changed.

**First live Beta.** Existing local reviewer and Codex Worker chats used a new temporary installation of b878d55f74f1 and base `0beb3bd68127fed9dd533bd3d25dd87fa810e966`. The installed OpenCode 1.18.18 runner used the subscription selector for MiniMax M3.1 Flash Medium. The approval covered only beta.json with six model requests, 1,200,000 input bytes and 24,576 reserved output tokens, with no follow-ups. No model preload or transport substitution was used. Two HTTP exchanges ended within about three seconds each. OpenCode recorded a completed scoped read. After 180 seconds the turn timed out without a submission. The cause is unknown. The MiniMax console showed subscription API key usage for that model in the matching hour, with automatic Credits still off. These hourly totals can include other traffic.

The Director confirmed runner exit, both response markers, no receipt, no seal and clean unchanged source and attempt worktrees. The original OpenCode profile was gone. The reviewer received those observations and a request to reconcile before any separate replacement. This was supervised recovery. Four of the six authorized requests remained.

**Overlap and reviewer decisions.** The local Codex claim and the initial Gemini claim overlapped by 2.482 seconds until Codex completed. The Alpha submission preceded the Gemini claim, so this is overlap of open assignments, without evidence of simultaneous writes. OpenCode and the remaining Gemini tasks queued for the same serial reviewer runner. The reviewer preserved a deliberately partial Gamma submission at Medium, requested High with a specific gap, and verified a separate session and seal. The Delta Worker blocked, received a single reviewer follow-up and returned 42. Medium, the two Low turns and High reported 8,695, 3,844, 3,427 and 14,689 tokens. Both file turns showed transient failed tool activity before successful completion.

**Investigating the replacement.** The reviewer recovered attempt 3 and launched a new OpenCode attempt under the same grant with a fresh UUID. The scoped read completed. The harness showed coordinator_submit_changes pending after two more complete HTTP exchanges. A separate disposable replay with synthetic MiniMax responses fragmented the submission stream into 11-byte chunks at 5 ms intervals. Medium and High both finished with three requests each and the fixture passed integration and cleanup. Fragmentation alone did not reproduce the live behavior.

**Second timeout.** The replacement stayed pending for the rest of the turn. The installed runner stopped it at the same 180-second bound. The Director verified process exit, released lease, unchanged Git status and input array on the base and worktree, no submission or message on attempt 6 and four confirmed HTTP responses in total. The reviewer was authorized to reconcile and, if safe, use the two remaining sends for a separate attempt with the same model and scope. The task's scoped read had already completed. The reviewer could include the verified input values in the new guidance while leaving the calculation and patch to MiniMax.

**Final supervised replacement.** The reviewer recovered the second stopped assignment and supplied the previously verified input values for the same task. The Director supplied the new request UUID and the remaining limit, without supplying a sum or writing the result. Attempt 7 computed and sealed beta.json with its report and ended normally. It reported 3,775 tokens. The two timed-out turns reported no usage to ACP. One approval covered all three MiniMax attempts. All six reserved model requests had completed HTTP responses. The ledger recorded 82,516 input bytes and 24,576 reserved output tokens. These figures measure local reservations. They cannot determine a monetary charge or exact consumed tokens.

| Attempt | Path or assignment | Reviewer decision |
| --- | --- | --- |
| 1 · Codex | alpha.json, 18 over 3 | Accepted |
| 2 · Gemini Medium | gamma.json, 49 with count deliberately omitted | Requeued with a specific review note |
| 3 and 6 · MiniMax Flash Medium | beta.json, no write or terminal report | Abandoned after separate inspections |
| 4 · Gemini Low | Delta, one blocker then 15 + 27 = 42 | Acknowledged blocker and accepted one completion |
| 5 · Gemini High | gamma.json, 49 over 3 | Accepted |
| 7 · MiniMax Flash Medium | beta.json, 27 over 3 | Accepted |

**Independent audit.** The fresh Desktop client verified the loaded, pinned and disk build IDs. The reviewer ran the installed verification CLI on the candidate before accepting the three file reports and applying the verified digest. Source verification passed again. The Director independently checked each sealed SHA-256 digest, input attempt IDs [1, 5, 7], verified integration bytes and applied files against digest `d54e96dab73de160df8ff26bfc8245463b59878b5551cf21603cbab4a1e3b129`. Only the three assigned paths changed. Total 94, count 9. Six distinct ACP sessions, four accepted tasks, two abandoned attempts, one reviewed retry, no unacknowledged messages and no active runners. SQLite integrity and foreign keys passed. The reviewer retired six attempt workspaces and the integration workspace. Only the disposable source worktree remained.

**Billing observations.** The Yearly Plus console still showed Auto credit usage off after the final request. Credits were zero before and after. Both usage bars displayed 0% at console precision. The hourly row attributed MiniMax M3.1 Flash to the subscription API key. It was an aggregate, with no per-request billing or independent cost attribution. The Google profile required g1-pro-tier and disabled credit fallback on each launch. No pay-as-you-go path, purchase, switch of provider or renewal change occurred. The approved MiniMax account preference remains off.

### Closure and deployment

The Director disabled the disposable reviewer, verified revocation of all test approvals, stopped the fixture operators and removed the temporary project, test board and profiles. Both Desktop test chats remain. An in-memory check of the existing pin confirmed 35 tools and two offline views on 52b455f31b1b. No live board migration, activation, cloud Worker, push or pull request occurred.

The candidate is suitable for supervised synthetic work. Investigate the two OpenCode stalls before unattended use. A successful recovery does not explain the stalls. Recheck the signed CLI version, actual subscription settings and provider terms for any future trial. The isolated Desktop clients started the installed stdio server from their own chats. Native Desktop discovery on the candidate remains a deployment check. General ACP compatibility and billing abstractions remain outside this stage.
