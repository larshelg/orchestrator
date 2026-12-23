# Director handoff

Use [`$coordinator-director`](../.agents/skills/coordinator-director/SKILL.md) and the [handoff protocol](../.agents/skills/coordinator-director/references/handoff-protocol.md). Start with the current entry. Earlier milestones describe their own checkpoints.

## Current handoff

**23 December 2026 UTC · [Stage 16.8](reports/stage-16-8-delivery-simplification.md) complete locally**

**Result.** The server has one grant path for Desktop delivery. Tests now exercise packaged permissions and check the sender's identity. The probes share setup and the runtime records a reminder batch in one update. Desktop and hosted review retain their existing workflow. [Final comparison and limits](reports/stage-16-8-delivery-simplification.md#final-verification)

**Checkout.** Local `main` over `1e897aa` at `/Users/larshelg/comfyui/another/coordinator`. The stage remains uncommitted. The new [Desktop fixture](../scripts/desktop-test-fixture.mjs), [probe fixture](../scripts/dot-delivery-fixture.mjs) and [report](reports/stage-16-8-delivery-simplification.md) are untracked. Include all three with the modified files. A clean checkout of the base still has the original delivery code.

**Evidence.** The clean baseline matched the [installed Stage 16 package](reports/stage-16-event-driven-coordinator.md#project-rollout) `7937c70b4f49` and passed 423 tests. Candidate `6fc0d5301ef3`, source `3e667b081268`, passed 433. Both use schema 16. The same 59 delivery checks passed on both builds. The scripted packaged trials used temporary boards, a recording queue and a signed loopback receiver. Both routes recovered a missed report once and made zero recurring SQLite calls between deadlines.

**Decision.** The [Director recommends](reports/stage-16-8-delivery-simplification.md#outcome-and-lessons) carrying these changes into the next planned release. The installed build remains selected. The [four separate reliability findings](reports/stage-16-8-delivery-simplification.md#separate-reliability-findings) are open. First check whether a hosted reply can queue after a lock wait crosses permission expiry.

**In flight.** The [Coordinator](codex://threads/01a2a080-1ace-7e70-b93e-36afd7b44c09) closed the [Worker's](codex://threads/01a2a095-e57a-7273-93b5-7d0c80efb8ba) 16.8.2 task and prepared 16.8.3. The Director integrated both and handled 16.8.4–5 directly. No active Workers or test listeners remain. Keep the [uncertain provider send](reports/stage-16-event-driven-coordinator.md#166-live-project) on hold.

**Next decision.** Review the local changes for a commit. [Stage 17](plans/stage-17-overnight-cloud-operation.md) remains proposed. The overnight budget expired. No further chats, cloud activity, commit, push or deployment are authorized by this handoff.

### Prompt for the next Director

> Act as Director using $coordinator-director. Read the current handoff and the Stage 16.8 report. Verify the working tree, summarize the release recommendation and explain the first open reliability check. Leave boards, chats and the installed release unchanged.

## Previous handoff at Stage 16

**23 December 2026 UTC · [Stage 16 deployed](reports/stage-16-event-driven-coordinator.md#project-rollout)**

**Release.** GitHub `main` received `03b5802`. The project in `/Users/larshelg/comfyui/another/coordinator` now selects `7937c70b4f49`, schema 16. The clean commit passed 423 tests. [Both live routes](reports/stage-16-event-driven-coordinator.md#167-live-desktop-delivery) finished without manual relays after setup. The standalone dispatcher and launchd controller are retired.

**Verification.** A fresh Desktop chat confirmed the selected build. The existing Director connection initially reported `12f8e8f77329` and required a reload. Reconnect any stale chat and call native `get_server_info` before relying on the new behavior. All 84 records in 22 tables and four reviewers' summary and full views matched during rollout. The previous release, private backup and [rollback instructions](reports/stage-16-event-driven-coordinator.md#project-rollout) remain available.

**Operation.** Use [explicit delivery grants](operator.md#delivery) in an authorized reviewer chat. Reconnect if all change signals are lost after the final deadline. The hosted listener still needs an online Mac and operator pairing. Cloud, provider runs and automatic delivery remain off. Leave the [earlier uncertain MiniMax send](reports/stage-16-event-driven-coordinator.md#166-live-project) on hold. Trial permissions have expired.

**Next decision.** [Stage 17](plans/stage-17-overnight-cloud-operation.md) remains proposed. No new trial, board access or chat is authorized by this handoff.

### Earlier prompt for Stage 16

> Act as Director using $coordinator-director. Read the Stage 16 rollout and current handoff. Check the loaded build with native get_server_info and explain what is ready for local use. Keep cloud off and leave boards and other chats alone.

## Previous handoff at Stage 15B

**22 December 2026 · [Stage 15B](reports/stage-15b-dot-coordinator.md) · Research complete · Development only**

**User decision.** Use [a hosted dot with MCP Events](architectur.md#coordinator-delivery) as the target for future coordination. Keep the Desktop dispatcher supported for local teams. In the target workflow, the user plans and reviews with the Director while Buddy manages delegated work. The installed project remains local.

**Baseline.** The comparison used local `main` at `ff3c2f4` and public `7133eb2` for all cloud tasks. The 15B report, four pilot scripts and 16 tests accompany this handoff. Repeating the live comparison requires recreating the temporary event listener. Stage 14 remains installed at `12f8e8f77329`, schema 16. Local [15.1](plans/stage-15-local-mcp-events.md#151-host-subscription-test) is still blocked by host policy.

**Evidence.** In the [operating comparison](reports/stage-15b-dot-coordinator.md#22-december-2026--15b6-operating-comparison), the local reviewer needed five Director relays after the cloud task launched. Buddy completed two jobs on one watch with zero relays. Both routes recovered a deliberate pause. All three produced 53 and linked only accepted evidence in the final receipt. OpenCode used scripted responses. `pnpm check` passed 337 tests. After building, `node --test test/dot-*.test.mjs` runs 16 checks. The simulated webhook receiver needs loopback access.

**Limits.** Use one reminder sender per reviewer. Preserve Desktop Worker delivery. Native task callbacks carried the correction and a Mac timer handled a missed decision. The Mac must stay online. The trial covered fixed assignments only. Inspect [undecided reports at expiry](findings.md#mcp-events-replay). [Autonomous ACP review](future-work/acp-coordinator.md) stays frozen. The [15B.3 stall](reports/stage-15b-dot-coordinator.md#22-december-2026--15b3-local-supervision) remains unexplained.

**In flight.** None. The 15B.6 watch, listener, tunnel client, dispatcher, grants and boards are gone. The original private marker catalog was restored and tested. The installed local path passed again with cloud off. The local reviewer, three cloud tasks and Buddy's trial messages remain in history. No permission to reuse the key, send messages, start Workers or deploy carries forward.

**Next decision.** Choose a small real project to test the [hosted workflow](reports/stage-15b-dot-coordinator.md#outcome-and-lessons) in isolation. Check that the Director can inspect the result without carrying messages and that local delivery still works with cloud off. No new trial or rollout is authorized.

### Earlier prompt for Stage 15B

> Act as Director using $coordinator-director. Read the handoff, Coordinator delivery decision and Stage 15B report. Propose the smallest real-project test of a hosted dot with MCP Events while preserving local Desktop dispatch. No live actions.

## Previous handoff at Stage 15.1

**22 December 2026 · Stage 15.1 · Blocked by Desktop subscription policy**

**Goal and scope.** Determine whether native MCP Events from a third-party local stdio server can wake one idle Desktop reviewer. The user requested [15.1 only](plans/stage-15-local-mcp-events.md#151-can-desktop-wake-one-idle-chat) and a handoff. Stop here.

**Baseline.** The trial used `main` at `7133eb2`. [Stage 14](reports/stage-14-director-observation.md#startup-discovery-rollout) shipped from `f8c3e0a`, build `12f8e8f77329`, schema 16. Only documentation changed since that release. This handoff includes the Stage 15 plan, [research notes](future-work/README.md), findings and [experiment guidelines](../.agents/skills/coordinator-director/references/experiment-guidelines.md). A checkout at the earlier trial revision lacks these updates.

**Evidence.** The [SDK control and two bundled app-server tests](plans/stage-15-local-mcp-events.md#151-host-subscription-test) used the same synthetic server. The SDK passed filtered push and the scoped read. Desktop 26.1215.40051 (44273), runtime `0.179.0-alpha.5.1`, discovered Events at `2026-07-28` but explicitly restricted subscriptions to hosted apps in both configurations. The versioned source confirms the restriction. No sidebar chat, model turn or idle wake observation. See [discovery and eligibility](findings.md#mcp-events-discovery).

**Decisions and open questions.** The Director recommends keeping the dispatcher. The user ruled out workarounds. The planned OpenCode Worker in 15.2 depends on a successful idle-chat test.

**Separate research decision · 22 December 2026.** The user froze [autonomous ACP reviewer research](future-work/acp-coordinator.md) and prefers investigating [a dot with Coordinator MCP and Events](future-work/cloud-coordinator.md#one-board-and-two-conversations). Keep ACP Workers. This decision leaves 15.1 blocked and authorizes no implementation or trial.

**In flight.** None. Two ephemeral threads ended with their isolated app-servers. The SDK subscription was cancelled, fixture processes stopped and temporary files removed. No board or release changes.

**Authority.** Briefing only. Prior test permission was limited to the outgoing chat. Obtain fresh authorization before creating or messaging any test chat. No later phases, global changes, live data, product edits, deployment, commits or pushes.

**Next action.** Check for evidence that Desktop now accepts third-party stdio subscriptions. Without such evidence, leave 15.1 blocked. If support changes, recommend repeating the isolated subscription check first. A pass would allow an authorized idle-chat test, with separate observations of the filter, new turn and scoped inbox read.

### Earlier prompt for Stage 15.1

> Act as Director using $coordinator-director in the existing main checkout. Read docs/director-handoff.md and the Stage 15.1 evidence. Brief me on whether Desktop support has changed enough to justify a repeat. No test chats, workarounds, changes or later phases.

## Previous handoff at Stage 14

**22 December 2026 · Stage 14 installed · Schema 16**

**Result.** [Director observation](reports/stage-14-director-observation.md) allows temporary, read-only access to one board through Mission Control. The original board stays with registered reviewers. The [operator procedure](operator.md#director-observation) explains how to grant and revoke access without enrolling a Director.

**Release.** [Startup discovery rollout](reports/stage-14-director-observation.md#startup-discovery-rollout) of `f8c3e0a` on GitHub main. Build `12f8e8f77329` passed all 321 tests. A fresh Desktop chat confirmed Mission Control was listed before registration. The installed observer flow and revocation passed on a disposable board. The live board matched its private backup. No migration or new live grant.

**Next action.** Reconnect any chat still reporting `bd3c7dd1c5fc`. Verify the loaded build and initial tool list. Native panel placement remains unverified. Test it only with a specifically authorized target and fresh observer grant. Never use ordinary reviewer pairing for the Director.

### Prompt for the next Director

> Act as Director. Read the Stage 14 startup discovery findings and roadmap. Check the current chat's loaded build and initial tool list. Leave boards and grants unchanged.

## Previous handoff at Stage 13

**22 December 2026 · Stage 13 installed · Schema 16**

**Result.** [Mission Control](reports/stage-13-mission-control.md#product-brief) shares the board server and reviewer permissions. Ask “Show Mission Control” for the overview and “Show board” for detail on a supporting build. The isolated Coordinator accepted and applied two Worker submissions with one automatic reminder. All three trial worktrees retired. The Director audited and transferred the 14 files, corrected [two upgrade issues](reports/stage-13-mission-control.md#upgrade-findings) and ran the full suite. No outstanding trial work or chat permission.

**Release.** [Project rollout](reports/stage-13-mission-control.md#project-rollout) of `82bcacc` on GitHub main. Build `76da6fb52c7c` passed 318 tests and offline browser checks. Four reviewer views matched across the prior and current releases. The project pin and a fresh native Desktop connection agree. A private backup exists beside the board. No migration ran.

**Next action.** Older connections can still report `ecfcc6074552`. Reconnect them and check native `get_server_info` before use. Native panel placement remains untested. Use the intended registered reviewer chat for a visual check when requested. Keep the Director off the live board.

### Prompt for the next Director

> Act as Director. Read the Stage 13 rollout and roadmap. Check the loaded build and summarize what remains to verify in a reviewer chat. Leave boards and releases unchanged.

## Previous handoff at Stage 8.9G

**21 December 2026 · Stage 8.9G complete · Integrated into local main**

**Goal and result.** The [completed report](reports/stage-8-9-concurrency.md#phase-g-evidence) records the supervising Director's independent review of `c7abb51`, all three benchmark corrections and the repeated measurements. The user authorized the local merge. Local `main` advanced from `fc9a298` to the verified corrections at `488b991` by fast-forward, followed by documentation only. The branch `codex/stage-8-9-concurrency` remains in the sibling checkout. Nothing was pushed.

**Evidence.** The dedicated worktree passed 205 tests on `541de60a428d`, schema 15. The expanded audit covers eight files, 254 measured runs and 20,296 acknowledged commands including the historical 100-Worker idle rows superseded by [corrected groups](reports/stage-8-9-concurrency.md#corrected-measurements). The 800 ms hold now records missed deadlines and reconciles all commands. No trial processes, workspaces or uncertain sends remain.

**Decision and authority.** Optimized direct polling is integrated. The bounded writer stays experimental. Its burst advantage survived the repeat, while [interrupted publication](findings.md#interrupted-file-publication) still requires inspection. No Stage 9 work, provider access, Desktop actions, push or rollout is authorized. The recorded installed release stays `357ee01efbb1`, schema 13. Do not open a live board for development checks.

**Next action.** Verify `git merge-base --is-ancestor 488b991 HEAD` and run `node scripts/concurrency/audit.mjs` to inspect the saved evidence. If the revision is absent, locate local main before relying on the benchmark. Refer to the [service design questions](future-work/persistent-coordinator-service.md#evidence-for-a-possible-stage-9) only when that discussion is requested.

### Earlier briefing prompt

> Act as Director using $coordinator-director. Verify the local Stage 8.9G integration at 488b991, read docs/director-handoff.md and the linked report, and summarize the evidence and remaining risks. Keep production and Stage 9 separate.

## Original preparation for Stage 8.9

Historical context only. The completed report and current handoff supersede the preparation status.

### Prepared handoff

**21 December 2026 · Development Director · [Stage 8.9](reports/stage-8-9-concurrency.md) prepared for 8.9A**

**Goal.** Determine whether multiple teams can complete work together without losing decisions or delaying oversight. Compare the current store, optimized direct SQLite access and a temporary shared writer. The [service proposal](future-work/persistent-coordinator-service.md#proposed-service-boundary) explains the longer-term direction. Stage 8 remains complete. The Stage 9 architecture is an open decision.

**Checkout.** Open the sibling folder `coordinator-stage-8-9` as the project. Expect `codex/stage-8-9-concurrency`, forked from local `main` at `fc9a298`. Verify with `git status -sb`, `git log -1 --oneline` and `git merge-base --is-ancestor fc9a298 HEAD`. This entry was prepared only in the new worktree. Preserve it when updating the handoff. At preparation, GitHub main was last verified at `6f93210`, which predates the local plan. If the plan or baseline is missing, locate the prepared checkout before doing any work.

**Evidence.** In the fresh worktree, Node 26.7.0 and pnpm 11.25.0 installed the frozen lockfile offline. `pnpm check` passed all 196 tests. `pnpm run releases` can verify the matching development build `af73b82cd2e1`, schema 15. The explicit full-board export test produced a Skybridge size warning. Keep routine reads paged. The [Stage 8 external repeat](reports/stage-8-system-review.md#external-objective-repeat) showed two local Workers could deliver a verified result with zero manual relays after setup. The [idle polling finding](findings.md#sqlite-writes-during-idle-polling) comes from code inspection. There is no measured concurrency limit, lock bottleneck or demonstrated advantage for a shared writer.

**Scope and supervision.** The user requested preparation. The plan is proposed until the user authorizes execution in the receiving chat. The development Director owns the experiment and records evidence against the [single checklist](reports/stage-8-9-concurrency.md#development-checklist). The supervising Director can inspect the branch, worktree status, per-phase results and tests on request. Leave integration into main and release decisions to a separate review. No automatic monitoring is running.

**In flight.** No Stage 8.9 benchmark, live Worker, dispatcher or provider run has started. The primary project's installed release remains `357ee01efbb1`, schema 13. This worktree has no project pin. Use explicit temporary file-backed boards, disposable repositories and simulated providers and delivery. Do not use the primary board, enable a service, open or message chats, spend provider credits, activate, push or merge. Do not commit without explicit permission.

**First step.** Verify the checkout and summarize the proposed [8.9A controls](reports/stage-8-9-concurrency.md#89a--instrument-one-complete-workflow). Once authorized, run one complete assignment through review using independent processes. Show a known lock wait, a bounded busy failure with protected state intact and a verifier that rejects a missing receipt. Preserve failed cases and corrections. Record the comparison rules before testing optimizations. Pause on a change to scope, trust, architecture or external effects that requires user judgment.

### Original briefing prompt

> Act as the development Director using $coordinator-director. Read docs/director-handoff.md and docs/reports/stage-8-9-concurrency.md. Verify the worktree, baseline and scope. Brief me on 8.9A and its controls before starting any experiments.

### Installed baseline

Stage 6H and its rollout were pushed through `caa9ecc`. Build `357ee01efbb1`, schema 13, passed [all 144 tests and the scripted replays](reports/stage-6h-acp-adapters.md#local-integration) after integration. The dedicated worktree and branch are retired.

[Register an adapter](architectur.md#add-a-compatible-harness) in a trusted build. An [independent simulation](reports/stage-6h-acp-adapters.md#independent-adapter) exposed a late report during shutdown. The regression now denies it. Real [MiniMax and Gemini Workers](reports/stage-6h-acp-adapters.md#harness-checks) passed with scripted reviewers and disabled credit fallback. Usage checks do not audit invoices. OpenCode stayed busy after a valid report and stopped after grace. The earlier missing submission remains unexplained. [Inspect the receipt and files](findings.md#worker-completion-and-harness-shutdown) before retrying.

The [6H project upgrade](reports/stage-6h-acp-adapters.md#project-upgrade-and-recovery) preserved all 77 records and four reviewer views. A fresh Desktop chat verified `357ee01efbb1`, schema 13. Before writing through an existing chat, [check its connection](../README.md#install-and-reload) and reconnect if stale. The 6E pin alone cannot restore schema 11. The private backup and matching config are beside the board.

Cloud, OpenCode and Antigravity remain off. Keep provider evaluation supervised on disposable data. No further stage is authorized. Keep 6F and 7 separate.

## Verified development baseline

**Stage 6D complete · 20 December 2026**

The [production upgrade and native verification](reports/stage-6d-opencode-release.md#production-upgrade-and-native-connection) passed on `b5c1b8a83d25`, schema 11. OpenCode requires separate reviewer enablement and provider approval.

**Stage 6D.5 passed after two supervised recoveries · 20 December 2026**

The [independent installed trial](reports/stage-6d-opencode-release.md#verified-live-integration) verified and applied the combined result on the disposable source using build `303cd9fdb51f`. Production remains on Stage 6B.

**Stage 6D.4 passed in development · 20 December 2026**

The [reviewer scenarios](reports/stage-6d-opencode-release.md#worker-choice-rehearsal) passed on `303cd9fdb51f` with 110 tests. The independent installed mixed-team trial remains open.

**Stage 6D.3 passed on disposable boards · 20 December 2026**

The [provider rehearsal](reports/stage-6d-opencode-release.md#provider-approval-and-credential-isolation) passed on `303cd9fdb51f` with schema 11. Concurrent reservations and restart recovery passed with scripted traffic. The Stage 6B pin stays on schema 8.

**Stage 6D.2 passed in an isolated installation · 20 December 2026**

The [packaged runner rehearsal](reports/stage-6d-opencode-release.md#installed-runner-rehearsal) passed on `a9fd19ef7182` with 98 tests and four scripted OpenCode replays. Schema 10 records a runner lease per reviewer and scopes installed jobs to the project and build. [Foreground controls](../README.md#manage-an-installed-runner) require an explicit existing board. Production remains on Stage 6B, schema 8. Keep the candidate on disposable data.

**Stage 6D.1 passed in development · 20 December 2026**

[Schema 9 and reviewer opt-in](reports/stage-6d-opencode-release.md#schema-9-rehearsal) passed on working build `f4e7ccb7d027` with 93 tests and three scripted OpenCode replays. The Stage 6B pin remains at `bb66a531225e` on schema 8. Keep new builds on disposable boards. Stage 6B cannot reopen a migrated board.

**Stage 6C complete in development · 20 December 2026**

The [mixed local trial](reports/stage-6c-opencode.md#mixed-local-trial) passed on `85eec79f8ec8` with 35 tools and 90 passing tests. A Desktop reviewer coordinated a waiting Codex Worker and MiniMax M3.1 Flash through a temporary client. After a timeout exposed a sealed patch with no report, the pilot gained [combined submission and reporting](architectur.md#reviewed-opencode-retries). The repeat preserved the Medium decision, verified High and applied only the two accepted results. Both fixtures were removed.

The installed Stage 6B release is unchanged. [Replay the local pilot](../README.md#replay-without-a-provider-account) with scripted responses. The live approvals covered the completed runs only.

**Stage 6C.3 passed in development · 20 December 2026**

Two [concurrent MiniMax M3 Workers](reports/stage-6c-opencode.md#concurrent-opencode-trial) delivered separate, verified patches on disposable worktrees. The first pair stalled after reporting. A scripted stall verified the five-second grace period and both live retries finished normally. Candidate `5a9d10e23e8b` has 35 tools and 88 passing tests. The installed Stage 6B release remains unchanged. Initialize a new pilot database for the [worktree workflow](../README.md#assign-scoped-worktrees).

**Stage 6C.2 passed in development · 20 December 2026**

The [local ACP controls](reports/stage-6c-opencode.md#reviewer-controls) passed on disposable boards. Working build `74efe8ef893f` has 35 tools and 85 passing tests. The [separate OpenCode replay](../README.md#replay-without-a-provider-account) verified reconnect, follow-up, stop and interruption using a scripted provider. The installed Stage 6B release is unchanged. Use the candidate and a fresh ACP fixture for further tests.

**Stage 6C.1 passed · 20 December 2026**

One [real MiniMax M3 Worker](reports/stage-6c-opencode.md#live-minimax-trial) used a temporary ACP client and a scoped reporting tool. One prompt triggered two provider requests. The disposable board retained one acceptance after review replay. The Director simulated the reviewer and removed the trial environment. The installed release still uses Desktop delivery.

## Earlier milestones

These entries describe the state at each checkpoint. Use the [roadmap](roadmap.md) for current priorities.

**Stage 6B · 20 December 2026**

[Worker reasoning](reports/stage-6b.md) passed the local Medium to High retry on the same Worker. Cloud effort was unavailable in Desktop metadata for both turns. Use [the reviewer procedure](../README.md#worker-reasoning) and preserve that uncertainty. The Director stays on Astra High.

The [installed build](reports/stage-6b.md#installation-and-live-board-verification) is `bb66a531225e` with 31 tools, schema 8 and 78 passing tests. All 77 original records matched the backup on both the rehearsal copy and the live board. The private schema 7 backup and previous project config are under `board.sqlite.stage6b-*/` beside the database. Preserve later writes before any restore. The previous binary cannot reopen schema 8.

After the Desktop restart, the Director chat reported `bb66a531225e` for all three build IDs and `reloadRequired` was false. Its native catalog exposed all 31 tools, including `record_worker_settings`. Check other chats before using them for board writes.

**Stage 6 · 20 December 2026**

[Reminder recovery](reports/stage-6.md) passed with the pinned 5E CLI, schema 7 and 73 tests. The macOS controller ran separately from the release until its [retirement in Stage 16.7](reports/stage-16-event-driven-coordinator.md#167-removal-and-verification). One dispatcher restarted under launchd, then a fresh start picked up two pending reports on a disposable board. The original Coordinator handled both despite a second chat viewing the board. The test job was unloaded. No production reminders were enabled.

Use [delivery controls](../README.md#delivery) only for the authorized reviewer. Reopen an unloaded chat to recover missed mail.

**Stage 5E installation · 20 December 2026**

The [installed build](reports/stage-5e.md#installation-and-live-board-verification) is `ebde56282630` with schema 7, 30 tools and two offline views. Managed workspaces are enabled for this project. All 77 original records and four reviewer snapshots passed verification. The private backup is in the board directory under `board.sqlite.stage5e-*/before.sqlite`. It contains the early schema 6 layout. Preserve subsequent writes before considering any restore.

After the Desktop restart, the Director chat reported the current pin for all three build IDs and exposed all seven workspace and integration tools. Check other chats before using them for board writes. The old binary cannot reopen schema 7.

**Stage 5E trial · 20 December 2026**

[Managed workspaces](reports/stage-5e.md) passed the supervised local and mixed replay. Three candidates passed 50, 52 and 54 tests. The development build `b00a82c433ec` passed 64 tests and exposed 30 local tools. The trial used the [candidate client and explicit source root](../README.md#managed-workspaces) while the project still selected the 23-tool build. The private app returned to its marker and test clients stopped.

The trial used a disposable schema 6 database. The subsequent installation check found an early schema 6 layout on the live board too. [Stage 6](reports/stage-6.md) was still open at this checkpoint.

**Stage 5D · 20 December 2026**

[All three trials](reports/stage-5d.md) passed under supervision. One local Orchestrator reviewed two local Workers and two mixed pairs. An interrupted attempt was replaced in a fresh checkout. Both tests survived an add/add conflict. The final working copy passed 55 tests. The six temporary worktrees were removed, the marker app was restored and the Desktop pin stayed at `bf537b2cf946`.

For future [mixed teams](../README.md#managed-workspaces), check the actual Git commit before registration. The saved environment served a stale checkout even with valid dependencies. The opt-in refresh from a known snapshot worked on the second launch. [Stage 6](reports/stage-6.md) covers reminder delivery across restarts. No dispatcher was started in 5D.

**Stage 5C.1 · 20 December 2026**

[Two prepared cloud checkouts](reports/stage-5c-1.md) each passed 46 tests at the published baseline plus one scoped edit. Integration passed 47 and the final local suite passed 48. The private marker app was restored and tested. The Desktop pin remains `bf537b2cf946`.

**Stage 5C pilot · 20 December 2026**

[Trial 3](reports/stage-5c.md) integrated two cloud-edited regression tests. The public base used npm and passed 35 tests on rerun. The current pnpm checkout passed 43. The original README is intact. The private app returned to the marker tool and the test clients stopped. The Desktop pin remains `bf537b2cf946`.

**Stage 5B pilot · 20 December 2026**

[Two cloud Workers and one local Orchestrator](reports/stage-5b.md) completed a delegated objective with one planned blocker. The Director relayed Desktop messages and performed final review through a disposable Coordinator identity. The live trial kept the adapter running. Local process tests covered recovery, restart and a lost report response. The private app is back to its marker tool and the tunnel client is stopped.

The working copy includes a fix for concurrent SQLite startup. Use [the pilot setup](../README.md#disposable-cloud-worker-pilot) with a new database for each trial.

**Stage 5A pilot · 20 December 2026**

[One cloud Worker](reports/stage-5a.md) completed an assignment on a disposable board. The Director operated the local reviewer and supplied the missing source material after a web-search blocker.

**Stage 4 checkpoint · 19 December 2026**

Version 1.4.0 is active for new connections, and all 77 original records matched the backup.

The selected build was `bf537b2cf946`, with SQLite schema 5, 23 MCP tools and two bundled offline views. [Supervised recovery](reports/stage-4.md) passed. [Stage 5](reports/stage-5d.md#stage-5-isolation-and-trial-checklist) followed with isolated edits using worktrees or separate directories. The record count below belongs to the upgrade snapshot. A later board may have grown.

## Start here in a fresh chat

Follow the [incoming Director procedure](../.agents/skills/coordinator-director/references/handoff-protocol.md#incoming-director) using the [current handoff](#current-handoff). The checks below apply only when verifying the installed release or reproducing recovery.

1. Run `pnpm run verify` from the project root with Node.js 24 or newer. It checks the project pin, Codex configuration, installed files, tool list and both views over a fresh stdio connection using an in-memory database.
2. Call the **native** `get_server_info` tool in the chat that will use the board. Compare `loadedBuild`, `diskBuild` and `configuredBuild`. All three should match the project pin from step 1, with `transport` set to `stdio` and `reloadRequired` false.
3. If they differ, reconnect and check again before using the board. Our original Director chat still reported 1.1.0, build `731525543574`, with `reloadRequired` true after the upgrade. A passing shell probe cannot refresh that chat. See [pinned releases and Desktop reloads](findings.md#pinned-releases-and-desktop-reloads).
4. To reproduce recovery, run the [disposable board test](stage-4-fixtures.md#installed-release) and the [in-app browser walkthrough](#in-app-browser-walkthrough). Neither needs an existing board identity, a dispatcher or a live Worker.

## What the Director did

The Director is the development chat that built the software, set up tests and compared evidence. It has no production role or special SQLite permissions. In isolated fixtures the Director simulated every participant. In Desktop trials the Director observed independent chats and recorded where intervention was needed. See the [production architecture](architectur.md).

| Test              | What we checked                                                                   | Result                                                                                                         |
| ----------------- | --------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| Working copy      | `npm run typecheck` and `npm test`, which rebuilds `dist` and runs the test suite | 33 tests passed. All three role skills also passed validation.                                                 |
| Migration         | Upgrade a copy, then compare the approved live upgrade with the same backup       | Schema 4 to 5. All original values preserved in both comparisons.                                              |
| Installed release | Fresh stdio process per call against one temporary SQLite file                    | Replacement accepted, old result rejected, three deliveries acknowledged.                                      |
| In-app browser    | Skybridge DevTools with seven synthetic tasks                                     | Filters, expanded evidence and refresh passed. No browser console errors observed.                             |
| Native Desktop    | Separate live delegation trials in Stages 2 and 3A                                | Stage 3A confirmed the native panel. Stage 4 did not repeat native panel placement or interrupt a real Worker. |

For regression details, [recovery tests](../test/recovery.test.mjs) distinguish silence, turn endings, blockers and failures. They cover resumed progress, retry limits, retained evidence and rollback. [Independent stdio clients](../test/stdio.test.mjs) race completion against recovery and compete for a replacement assignment. Only one operation may win each race. [Migration tests](../test/migration.test.mjs) cover schemas 2, 3 and 4 across reconnects.

## How we proved the upgrade preserved the board

The starting release was 1.3.0, build `9e7c93912a73`. The following records the authorized Stage 4 upgrade. Routine verification needs no activation or live migration.

1. Resolve the board path using [database.ts](../src/database.ts). Check for a `COORDINATOR_DB` override and confirm the source schema with `PRAGMA user_version` before opening a migrating `Store`.
2. Open the source read-only with `DatabaseSync`. Use `node:sqlite`'s `backup` in a private directory with umask `077` so committed changes in the write-ahead log are included. Keep `before.sqlite` untouched. Copy it to `rehearsal.sqlite`.
3. Open only the rehearsal copy with the candidate `Store` from `dist/store.js`. For each table below, use `PRAGMA table_info` on the backup to select every original column in the same order from both databases. Compare all rows ordered by the first two columns. This includes both keys of each dependency and allows new schema columns.
4. Require schema 5, `PRAGMA integrity_check` returning `ok`, zero rows from `PRAGMA foreign_key_check` and `board(id).viewer === id` for every Coordinator and Orchestrator. Investigate any mismatch before activation.
5. After the rehearsal passed and activation was authorized, we ran `node scripts/connect.mjs && npm run verify` on the tested build. We opened the live board with the matching `Store` and repeated steps 3 and 4 against the original backup. No live assignments or messages changed.

| Sessions | Tasks | Attempts | Messages | Deliveries | Events | Task dependencies |  Total |
| -------: | ----: | -------: | -------: | ---------: | -----: | ----------------: | -----: |
|       10 |     7 |        7 |        7 |          7 |     39 |                 0 | **77** |

The private backup on this machine is `~/.local/share/coordinator/2204f91f75eb5874/board.sqlite.stage4-cfKz2f/before.sqlite`. Keep it outside the repository. Changing the build pin leaves the database schema in place. Before any rollback, account for later writes and check [rollback compatibility](findings.md#what-survives-rollback).

## Installed build on a disposable board

We ran [the installed release test](stage-4-fixtures.md#installed-release) with three random thread UUIDs and an explicit temporary `COORDINATOR_DB` on every process. [scripts/call.mjs](../scripts/call.mjs) and [scripts/local.mjs](../scripts/local.mjs) selected the project release. Each call reconnected, so SQLite had to preserve the state between processes.

The first Worker saved progress. We passed a synthetic `Interrupt` event to `stop-hook` without installing hooks. The reviewer inspected the current revision and reported uncertain effects. The Coordinator reconciled the fixture, authorized one retry and assigned a replacement. The first Worker's late completion failed with `Superseded attempt.`

We deliberately discarded the replacement's completion reply. `inspect_attempt` recovered the committed receipt and the Coordinator accepted that message once. The final `show_board` snapshot showed one done task, a completed attempt, an abandoned attempt retaining “Saved draft” and three acknowledged deliveries. On a real board, follow the [recovery procedure](../README.md#recover-interrupted-work) before confirming that writers have stopped.

## In-app browser walkthrough

1. [Start the isolated preview](stage-4-fixtures.md#skybridge-preview). We used a temporary copy of the working tree with a seeded in-memory HTTP store. The ordinary preview starts empty. The test used localhost only.
2. Confirm `get_board` lists ready task IDs 2 and 6. The example prepares both at startup. In the original trial we checked `tools/list` on `/mcp` for 23 tools, called `show_board` and verified that `/assets/src/views/show-board.tsx` returned HTTP 200. We took **Run browser checks** (#2) from stopped to ready through MCP. We called `inspect_attempt`, supplied its revision and uncertain effects to `recover_attempt`, then called `resolve_recovery` with a reconciliation note to requeue the job.
3. Open `http://localhost:3000/?tool=show_board` in the Codex in-app browser (`iab`), using the port printed by Skybridge. Choose `show_board` and **Run** in DevTools. Inspect the rendered board inside the preview iframe. With Computer Use, take a fresh `tab.playwright.domSnapshot()` and locate `iframe[title="html-preview"]` by frame and controls by their visible names.
4. Expand the board and check the following results. After **Refresh board**, confirm the filter and expanded evidence survive.

| Control                     | Expected observation                                                                                     |
| --------------------------- | -------------------------------------------------------------------------------------------------------- |
| All                         | 7 tasks. Ready 2, Inspect 3, Blocked 1, Failed 1.                                                        |
| Inspect → Check deployment  | Held attempt, inspection findings, partial work, uncertain effects and pending recovery message.         |
| Inspect → Check integration | Interrupted, with two recoveries remaining. The third Inspect item is the stale **Build client**.        |
| Ready → Run browser checks  | Earlier abandoned attempt, acknowledgment and reconciliation note. **Update screenshots** is also ready. |

5. Check `tab.dev.logs({ levels: ["error"] })`, close the temporary tab and stop the preview with Ctrl+C. Record any errors alongside the failing interaction.

For a **native side panel** check, use the intended Desktop chat, verify its identity and call native `show_board`. Confirm the panel visually in that chat or inspect its `mcpapps` tab when available. A JSON snapshot or an `iab` preview alone cannot establish panel placement. See [accessing an existing board](findings.md#accessing-an-existing-board-from-another-chat) for pairing. Keep codes private.

## Earlier live delegation trials

Follow the [Director's live trial procedure](../.agents/skills/coordinator-director/references/experiment-guidelines.md#observe-a-live-desktop-trial) for future trials. The earlier scenario combined a verifiable greeting test with deliberately withheld board approval.

- In [Stage 2](reports/stage-2.md), one reminder to the idle Coordinator covered two direct Worker reports. The Coordinator verified the greeting and acknowledged the approval blocker.
- In [Stage 3A](reports/stage-3a.md), the Orchestrator received both Worker reports first. A second reminder went to the Coordinator only after the combined escalation arrived. All three messages were acknowledged. The workflow passed while release approval remained withheld.
- [Stage 3B](reports/stage-3b.md) tested dependency ordering with isolated clients. It required no live chats or reminders.
