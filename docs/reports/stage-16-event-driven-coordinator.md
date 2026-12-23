---
id: "16"
title: Event-driven Coordinator
status: completed
owner: director
depends_on: ["15B"]
current_phase: null
---

# Stage 16 · Event-driven Coordinator

**Completed · 23 December 2026 UTC.** Buddy finished the [mixed project](#166-verified-mixed-project) and resumed an [interrupted review](#167-interrupted-mixed-review). Both [live Desktop routes](#167-live-desktop-delivery) worked without a standalone dispatcher. [Build `7937c70b4f49`](#167-removal-and-verification) passed after removal. The [project rollout](#project-rollout) selected this build for Desktop.

## Objective and scope

[Stay in the Director chat](../future-work/cloud-coordinator.md#one-board-and-two-conversations) to approve a brief and ask for the result. Buddy coordinates one local ACP Worker and one Codex Cloud Worker, reviews their evidence and requests a correction when needed. After setup, nobody should have to carry messages between chats or operate the gateway during a job.

Start with one trusted operator, an online Mac, one active objective at a time and read-only work on a disposable project copy. Keep SQLite, the existing Worker tools, local review and the owner's final acceptance. The first deliverable is a reproducible, tested listener in the repository. The last is a packaged candidate with evidence for a release decision.

Leave production boards, always-on hosting, automatic Director wake-ups, new views, repository writes by trial Workers and automatic failover outside this stage. [Local Events](../plans/stage-15-local-mcp-events.md) can stay blocked. [6F](../plans/stage-6f-on-demand-cloud-workers.md) covers automatic gateway startup for a local reviewer. Stage 16 can use an explicitly started foreground connection. [Autonomous ACP review](../future-work/acp-coordinator.md) stays frozen.

## Acceptance criteria

1. A fresh checkout can reproduce the event, review and recovery checks with documented commands and no external accounts or temporary source files.
2. One approved request creates one objective. A duplicate submission, stale wake or lost reply cannot duplicate a launch, decision or final receipt. Ambiguous external effects stop for inspection.
3. Buddy delivers a useful real-project answer backed by both Workers' accepted reports. The Director independently checks it without joining the board. Count zero manual relays or mid-job gateway commands. Record setup, approvals and any intervention separately.
4. Interruptions end in a verified result or a visible, recoverable hold. After shutdown, local assignment delivery, blocker replies and reviewer reminders still work with cloud off. No reviewer receives reminders from both routes.
5. Hosted and local teams receive authorized prompts without a separate dispatcher process, a launchd reminder job or recurring scans for deliveries. Demonstrate this on the packaged candidate before retiring the old commands.

## Findings and proposed design

[15B.6](../reports/stage-15b-dot-coordinator.md#22-december-2026--15b6-operating-comparison) measured five Director relays after cloud task creation in the local control and zero on each of two hosted jobs. The dot reused a watch. The Mac still scheduled recovery. The exercise used fixed sums, scripted OpenCode responses and a temporary listener that was removed. The saving was fewer handoffs. Speed and cost remain unproven.

| Starting point | Keep | Change for Stage 16 |
| --- | --- | --- |
| [Handoff](../../scripts/dot-handoff.mjs) and [request channel](../../scripts/research-channel.mjs) | Separate submission, pairing and scoped inspection | Bind an approved brief to a durable request ID. Replace the in-memory objective lookup. |
| [Mixed review](../../scripts/dot-mixed.mjs) and [cloud grants](../../src/cloud-grants.ts) | Exact task, revision, challenge and attempt checks | Accept cited evidence, variable completion order and success without a forced correction. |
| [OpenCode replay](../../scripts/dot-worker.mjs) and [ACP runs](../../src/acp-runs.ts) | Send accounting, receipt and exit checks | Keep scripted answers in tests. Use the existing approved runner for real work. |
| [Recovery](../../scripts/dot-recovery.mjs) and [dispatcher](../../src/dispatcher.ts) | Inbox leases, bounded retries and acknowledgment | Tie a delivery ID to its occurrence. The pilot's board-wide last-reminder lookup assumes an isolated sender. |

Drive the application from the fixtures. Leave synthetic owners, test credentials and fixed answers in the test harness. Give each trial job a disposable SQLite board and reuse the existing Store transitions. Avoid a second queue or a new scheduling service.

```mermaid
sequenceDiagram
    participant D as Director
    participant M as Mac MCP and SQLite
    participant B as Buddy
    participant L as Local ACP Worker
    participant C as Codex Cloud task
    D->>M: Submit approved brief once
    M-->>B: Signed wake after commit
    B->>M: Read authorized work and request local run
    M->>L: Launch within approved limits
    B->>C: Delegate in approved environment
    C->>M: Register, then claim after scoped approval
    L->>M: Report evidence
    C->>M: Report evidence
    C-->>B: Native completion callback
    opt Action still pending at deadline
        M-->>B: Wake the same reviewer
    end
    B->>M: Reconcile, decide and submit accepted evidence
    D->>M: Read scoped result on request
    M-->>D: Findings, references and acceptance state
```

**Authority.** Buddy coordinates the work through the existing delegated Orchestrator role. The owner retains final acceptance and application rights. The Director can submit an operator-approved request and read its limited result. This grants no board membership and leaves [Mission Control observation](../operator.md#director-observation) unchanged. Use one reminder sender per reviewer. Native task callbacks carry routine replies. A valid event only prompts a fresh authorized read.

**Connection.** [OpenAI's event guide](https://developers.openai.com/plugins/build/mcp-events) describes authenticated subscription, verified callbacks, refresh and signed webhook delivery. [Dots can revisit tasks they create](https://learn.chatgpt.com/docs/dots/tasks-and-memory). The [private tunnel](https://developers.openai.com/api/docs/guides/secure-mcp-tunnels) carries incoming MCP calls. The Mac sends webhooks outward.

**Subscriber identity.** [15B.1](../reports/stage-15b-dot-coordinator.md#22-december-2026--15b1-event-probe) used Skybridge 2.1.2. The [lockfile](../../pnpm-lock.yaml) resolves 2.1.3. Its event handler requires an authenticated subject or client ID before callback verification. The [16.1 listener](../../src/dot-events.ts) requires the expected subject. The [existing private gateway](../../src/cloud-http.ts) checks the local tunnel secret and passes no authenticated subject to MCP. Keep the simulated identity in tests. Choose how to authenticate the subscriber before live work.

## Decision history

| Date | Decision or proposal | Effect | Source |
| --- | --- | --- | --- |
| 22 December 2026 | Target a hosted dot and retain local dispatch | Keep both routes supported. Count the work each removes or adds. | User decision after [15B](../reports/stage-15b-dot-coordinator.md#decision-history) |
| 22 December 2026 | Propose a foreground candidate and read-only review of Coordinator itself | Test a useful result before considering edits or production access. | Director proposal in response to the planning request |
| 22 December 2026 | Implement 16.1 only, from plan `40bb1f8` | Use a simulated subscriber and disposable board. Leave the installed release and private connection alone. | User approved the first checkpoint after committing the plan. |
| 22 December 2026 | Implement 16.2 from `dd60765` | Reopen a disposable board after a lost reply. Use the existing owner for final acceptance and keep the Director outside the board. | User requested 16.2 only. |
| 22 December 2026 | Implement 16.3 from `6ad8de3` | Verify two successive disposable jobs under one simulated watch. Stop for independent review before 16.4. | User authorized offline experiments only. |
| 22 December 2026 | Complete 16.3 after independent review | Commit the reviewed changes on `codex/stage-16-3` and fast-forward local `main`. Leave 16.4 pending. | User confirmed the supervising Director’s review and authorized local integration only. |
| 22 December 2026 | Implement 16.4 from `dc04280` | Reproduce interruption failures before changing recovery. Preserve Desktop dispatch. Stop for independent review before 16.5. | User authorized offline experiments and a separate worktree. |
| 22 December 2026 | Complete 16.4 after independent review | Integrate the recovery work into local `main` while preserving the separate research and Stage 17 proposal. Leave 16.5 pending. | User authorized local commits and integration only. |
| 22 December 2026 | Rehearse 16.5 from `b2aee33` | Use the existing release and temporary pin. Keep the host and callbacks local. Stop before 16.6 for independent review. | User authorized this phase only, without commits, integration, push or deployment. |
| 22 December 2026 | Plan [16.7](#167--retire-the-standalone-dispatcher) after 16.6 | Preserve local delivery and retire the standalone dispatcher once both routes pass. Keep the existing release working during the transition. | User requested a simplification phase. Implementation and rollout remain separate decisions. |
| 22 December 2026 | Complete 16.5 after independent review | Integrate `1829ec3` into local `main` alongside the [16.7 plan](#167--retire-the-standalone-dispatcher) in `22c38b2`. Keep the installed release unchanged. | User authorized local commits and integration. The 16.6 trial remains pending. |
| 22 December 2026 | Run 16.6 from `d657424` on public [`3e79799`](https://github.com/larshelg/orchestrator/commit/3e79799de515978a432d12c5adbd7993d9ed738b) | Give Buddy a disposable board, a privately paired watch, one cloud task with at most one correction and one local OpenCode run. Compare the published code with the newer local guard separately. | User approved one temporary probe refresh, the dedicated tunnel with Studio's key by reference, setup and cleanup messages and six included MiniMax M3.1 Flash requests. Automatic Credits confirmed off. No rollout or live board. |
| 22 December 2026 | Repeat 16.6 once after a scope mismatch | Reuse the existing cloud task on a fresh board. Give Buddy the exact six-file cloud assignment and reserve the comparison for Buddy. | User approved one further pairing and watch, temporary app refresh and tunnel key reference, one subscription-only Flash run capped at six requests and at most one cloud correction. Automatic Credits reconfirmed off. |
| 22 December 2026 | Allow one final guarded run after a local stall | Keep the same task, a fresh board, a single watch and at most one cloud correction. Stop OpenCode at 60 seconds or 1 GiB sampled resident memory. Force shutdown at 1.5 GiB. | User separately reapproved the temporary app, dedicated tunnel and key reference, and up to six subscription requests with automatic Credits off. |
| 22 December 2026 | Compare OpenCode versions after the cutoff | Test real binaries with scripted responses. Install [2.6.7](#166-opencode-comparison) under the current account only. Preserve the Homebrew binary, PATH, default Worker adapter and installed release. | User approved a side-by-side v2 installation only. No further live requests. |
| 22 December 2026 | Qualify OpenCode 2.6.7 on `main` | Switch the development adapter to the account-local CLI. Verify the existing MiniMax profiles, relay, permissions, interruption and recovery with scripted responses. Preserve the shared v1 binary and installed release. | User requested the v2 upgrade on `main`. A live retry and activation remain separate decisions. |
| 22 December 2026 | Run the v2 project on `4146770` | Use the previous cloud task with fresh permissions, separate challenges and a disposable board. Apply the memory thresholds to the entire process tree. | User confirmed one watch, probe refresh, key reference, at most one cloud correction and one subscription-only run with automatic Credits off. |
| 22 December 2026 | Repeat once with a fresh cloud task | Require six numbered file reads and check the native execution record. Keep the same public revision and acceptance criteria. | User separately approved one new task in Coordinator Development, the private watch, probe refresh, key reference, one optional cloud correction and the same bounded Flash run. |
| 22 December 2026 | Check the existing cloud task once after shutdown | Require direct Git output in the task that had reported the environment unavailable. | User approved one diagnostic turn only, without a watch, provider or tunnel. |
| 22 December 2026 | Reuse the checked task for one mixed trial | Recheck the checkout before authorizing the claim. Require both current reports, the integrated comparison and the owner's decision on one new disposable board. | User approved one Buddy watch, pairing, temporary probe refresh, dedicated tunnel with Studio's key by reference, at most one same-task correction and one guarded OpenCode 2.6.7 subscription run. M3.1 Flash inclusion and automatic Credits off reconfirmed. No new chats or rollout. |
| 22 December 2026 | Investigate 16.7 offline at `fdcb5b8` | Reproduce the blocked Worker alone and alongside a report. Test a late independent commit after the one-shot check. | User authorized disposable boards, scripted participants, recording senders and documentation only. No production changes, live activity, installation or integration. |
| 22 December 2026 | Test a bounded recovery deadline offline | Check watcher failures, early and duplicate notifications, WAL replacement, lost hints and idle cost. | User authorized offline experiments and evidence only. Preserve zero periodic idle reads. No new service, dependency, schema, production implementation or live trial. |
| 22 December 2026 | Investigate one timer across two Workers | Reproduce the supervising Director's three cases and compare observed and silent late commits. | User authorized offline experiments and evidence only. Keep idle reads at zero and reuse existing infrastructure. |
| 22 December 2026 | Implement the first part of 16.7 after independent verification of the 42 offline cases | Reuse one timer, scope hosted reminders and answers, and verify stored mail separately from Desktop prompts. | User authorized implementation and local verification. Stop for independent review before dispatcher removal, live trials, commits or integration. |
| 22 December 2026 | Address two findings from independent review | Schedule delivery of already-due mail and exclude superseded blocker IDs. | User authorized the smallest fixes and offline verification. Retain both dispatchers and stop for another review. |
| 22 December 2026 | Correct the recovery snapshot after resumption | Preserve superseded questions as history without delaying the next check. | User confirmed the two previous fixes and authorized a narrow correction and local verification. Keep both dispatchers and stop for review. |
| 22 December 2026 UTC | Record the independently verified 16.7 checkpoint on its branch | Keep both delivery commands, the launchd controller and the selected release. | The user approved a branch commit, then one isolated mixed trial. No integration, rollout or push. |
| 22 December 2026 UTC | [Interrupt one hosted review](#167-interrupted-mixed-review) on `9e90a40` | Use the existing read-only cloud task, one guarded OpenCode run and one paired watch. Leave both dispatchers off on the disposable board. | User approved one trial with the temporary catalog and dedicated tunnel. Restore the marker and stop. |
| 22 December 2026 UTC | Integrate the verified 16.7 checkpoint and [trial evidence](#167-interrupted-mixed-review) into local `main` | Keep both dispatchers available while local delivery and cross-process recovery remain open. | The user approved local integration. No push or release activation. |
| 22 December 2026 UTC | Test local delivery with cloud off on `fd8b145` | Start with a recording sender and a second SQLite connection. Exercise the existing stdio process, including authorized Worker replies and reviewer reminders. | The user approved the next delivery check. Keep live chats, deployment and dispatcher removal separate. |
| 22 December 2026 UTC | Investigate recovery after an independent writer dies on `944ed9a` | At simulated second 300, after the existing checks, kill the writer immediately after commit. Within five real seconds of exit require one authorized wake or a fresh hold identifying that report. No exit relay, subsequent writer, manual read to trigger recovery or polling. A kill before commit must send nothing. | The user approved an offline fix and verification. Leave removal, live trials, publication and installation separate. |
| 23 December 2026 UTC | Complete the packaged comparison and retire the old paths only on success | Compare 900 seconds across all participating delivery processes. Require zero recurring delivery queries, one receipt per permitted prompt, one decision per report and no manual relays. Verify rollback without competing senders. | The user approved both remaining steps, four local Desktop chats including one Worker for Buddy, one reply per route, automatic prompts and review reminders, one private watch with operator confirmation, temporary probe refresh and Studio's key by reference for the dedicated tunnel. Disposable synthetic work only. Restore the marker, stop the tunnel and leave the installed release alone. |
| 23 December 2026 UTC | Publish and activate Stage 16 | Preserve the board, previous build and project workspace root. Check the new pin in a fresh connection. | The user authorized commit, push and deployment, then one fresh Desktop chat for native `get_server_info` only. |

## Development checklist

Use the [experiment guidelines](../../.agents/skills/coordinator-director/references/experiment-guidelines.md). Record evidence beside each check. Phases 16.1–16.5 use disposable boards, local receivers and simulated hosts or providers. No account, tunnel, paid request or new chat is needed for those phases.

### 16.1 · Restore one complete event flow

- [x] Add a Skybridge listener and one documented replay command to the repository. After building, run `node --test test/dot-events.test.mjs`. On a temporary board exercise discovery, a simulated authenticated subscription, callback verification, a committed report, one signed `coordinator.attention_required` event, a scoped read and one decision. Verify the signature and receipt independently. Close the listener and repeat from a clean checkout. [Replay evidence](#161-offline-replay)
- [x] Reject an absent subscriber, wrong queue, invalid challenge and stale reference. A rolled-back report sends nothing. After unsubscribe, a matching commit stays silent. Keep event data to an opaque reference and a bounded reason. Keep secrets out of traces. [Refusals and cancellation](#161-offline-replay)

**Recommended first checkpoint.** Reproduce the missing transport without the original Mac session. Record how the subscriber was authenticated and what still needs a live check.

### 16.2 · Hand off a real brief

- [x] Bind the request to the operator, project revision, allowed inputs, acceptance criteria, Worker and correction limits, expiry and stopping conditions. Submit twice across a lost reply and reopen the same board. Return the original objective. Reject a changed brief under the same ID. [Retry and rollback evidence](#162-offline-handoff)
- [x] Pair the intended reviewer and scope every read and decision to the active objective. Deny a Worker, another session, a stale proof and a revoked grant. Verify the Director can retrieve only the request's status, authorized evidence and final decision, including after reconnect. [Pairing and result checks](#162-offline-handoff)

### 16.3 · Coordinate two Workers without fixed answers

- [x] Run two different briefs under one simulated watch with separate grants. Exercise local-first and cloud-first completion. Require a current revision and challenge before cloud access. Preserve the [seven Worker tools](../../scripts/cloud-tools.json). Reject reviewer calls from a Worker even if names are visible. [Watch and access checks](#163-offline-mixed-review)
- [x] Pass one job on the first attempt. In the other, retain the correct report and requeue only the incomplete one with a reason. Obtain a fresh grant for a new attempt in the same cloud task. Verify one final receipt links only accepted evidence. Reject completion with missing evidence or an outstanding provider send. [Correction and receipt checks](#163-offline-mixed-review)

### 16.4 · Recover interrupted work

- [x] Drop a callback before a report, interrupt after a report and pause after the first decision. Reconcile the objective, attempts, inbox and receipts on reconnect or a bounded deadline. Cover a late local result and an [ACP stall](../reports/stage-15b-dot-coordinator.md#22-december-2026--15b3-local-supervision). Recover known work or expose the exact unresolved step. Never relaunch on silence. [Evidence](#164-offline-recovery)
- [x] Restart the entire listener before and after webhook acceptance. Retry uncertain delivery with the same event ID. Give a later reminder a new ID. Check duplicate and out-of-order arrivals, watch refresh, expiry, disconnect, cancellation and revocation. A refresh cannot extend a job grant. Surface [undecided reports at expiry](../findings.md#mcp-events-replay) even when marked `awaiting_ack`. [Evidence](#164-offline-recovery)
- [x] Keep callback URLs and signing secrets out of board evidence and logs. Rotate signing material on refresh without creating a second watch. If authority cannot be re-established, suspend delivery until fresh pairing. Verify zero idle board scans by the event sender between known signals and deadlines for the controlled writers. Count any other processes or polling. [Evidence](#164-offline-recovery)

### 16.5 · Rehearse the packaged candidate

- [x] Package the opt-in foreground entry point and document startup, health, stop and recovery. From a separate temporary installation, run it without the source checkout. Verify catalog and build identity. Refuse a stale build, unsupported authentication or overlapping reviewer sender. Expose reviewer operations separately from the seven Worker tools. Keep the installed catalogs unchanged. [Installed package and refusals](#165-installed-rehearsal)
- [x] Run `pnpm check`, candidate verification and a cloud-off replay. The [team dispatcher](../../src/desktop-delivery.ts) also polls the reviewer. Verify ordinary Desktop assignments, blocker replies and reminders still arrive once. Confirm clean teardown, SQLite integrity, foreign keys, no active grants and an unchanged project pin. Rehearse any schema change on a copy first. [Cloud-off replay and cleanup](#165-installed-rehearsal)

### 16.6 · Run the first real project

**Question.** Can Desktop Worker delivery coexist with Buddy reviewing the same objective? Return a table covering assignments, blocker replies and reviewer reminders. For each, compare documented behavior with the source and tests. Identify any duplicate delivery risk and recommend the smallest justified change, including leaving the code alone.

- [x] Obtain separate approval for the public revision, data scope, private connection, app catalog, key reference, Buddy setup and watch, one cloud task with at most one correction, and one local OpenCode run with an explicit provider and spending limit. Verify the subscriber identity before submitting work. Confirm the actual [checkout directory](../findings.md#mcp-events-discovery). Stop if any boundary is unavailable.
- [x] Give the local Worker approved public excerpts from the [operator guide](../operator.md) and the cloud Worker a disposable read-only checkout of that revision to trace [assignment delivery](../../src/desktop-delivery.ts) and [reminders](../../src/dispatcher.ts). Use text assignments without workspaces. The [Desktop-only research flag](../../SPEC.md#desktop-delivery-and-discovery) cannot apply to these Workers. Require file and test references. Let Buddy decide whether a correction is needed. [Assignments and partial review](#166-live-project)
- [x] Qualify the account-local OpenCode 2.6.7 adapter offline after the [memory cutoff](#166-opencode-comparison). Check delayed responses, model and effort selection, scoped tools, cancellation and installed bundles on disposable boards. [Qualification results](#166-opencode-2-qualification)
- [x] Independently compare the returned claims with the pinned source and reproduce the delivery behavior using recording senders. Count relays, approvals, turns, wake latency, idle reads and setup separately against 15B.6. A scripted provider only proves rehearsal. Stop the watch, revoke access, restore any temporary catalog, verify cloud-off operation and record the release recommendation. [Director checks](#166-independent-delivery-review), [earlier v2 trials](#166-live-opencode-2-trials) and [one verified mixed result](#166-verified-mixed-project).

### 16.7 · Retire the standalone dispatcher

**Passed.** The [offline probes](#167-offline-delivery-probes) reproduced two delivery gaps. The goal is to let operators run either team without starting or supervising a dispatcher. The [15B.6 baseline](../reports/stage-15b-dot-coordinator.md#22-december-2026--15b6-local-baseline) counted 2,700 idle SQL reads in 15 simulated minutes for two Desktop Workers and a reviewer. Removing the reviewer check alone left 1,800 Worker checks.

- [x] **Implement and verify the [first delivery changes](#167-first-implementation) offline.** Include all current attempts on one timer. Scope hosted questions, answers and reminder leases. Prove one durable answer and at most one authorized prompt on replay.
- [x] **Fix both [independent review regressions](#167-independent-review-fixes).** Reproduce the publication race and stale question, then rerun the supplied probes, permanent suite and offline cases.
- [x] **Restore [recovery after resumption](#167-recovery-after-resumption).** Keep old questions and receipts intact, verify a silent completion and check unrelated mail separately.
- [x] **[Independently review the revised candidate](#167-independent-checkpoint).** Verify the timer, grant boundaries, reminder leases, duplicate answers and retained dispatcher paths. Stop for the user's decision before proceeding.
- [x] **[Run the mixed team without a dispatcher](#167-interrupted-mixed-review).** Repeat the 16.6 workflow with both polling loops stopped. Verify Buddy receives MCP Events, the cloud task returns through its native callback and the local ACP Worker reports to the board. Interrupt a review and verify that the existing [recovery logic](#164-offline-recovery) wakes only Buddy.
- [x] **[Rehearse local delivery with cloud off](#167-local-desktop-delivery).** Test an existing Coordinator process calling [`codex queue`](../../src/dispatcher.ts) after commit, outside the transaction. Cover workspace assignments, workspace-free research, approved blocker replies and local reviewer reminders. Preserve the [operator’s explicit limits](../operator.md#managed-desktop-delivery) on recipients, attempts and duration. Separately test a packaged Desktop Worker with a simulated Buddy receiver. Only the hosted reviewer should receive review events. No [local MCP subscription](../plans/stage-15-local-mcp-events.md#151-host-subscription-test) is required for the queue.
- [x] **[Prove recovery across processes](#167-cross-process-recovery).** Kill an independent writer after commit but before signaling, with no further writes. Set a recovery deadline before the test and require delivery or a visible hold by then. The [first deadline experiment](#167-bounded-recovery-experiment) missed silent commits after the cutoff. The [two-Worker experiment](#167-shared-timer-and-late-writers) recovered late reports on observed exit. Test restart, reconnect, duplicate signals, a crash after queueing and a review interrupted before a decision. Reconcile from SQLite at startup, on signals and at known deadlines. Preserve leases, receipts, acknowledgments and bounded retries. Retry an uncertain Worker send only after confirming absence and authorization.
- [x] **Measure the [packaged replacement](#167-packaged-comparison) and [live delivery](#167-live-desktop-delivery).** Replay the same idle window across all delivery processes. Require zero periodic delivery reads, zero duplicate assignments or decisions and no new watcher service. Compare setup steps and delivery latency. Verify both routes on disposable boards, with separate approval for live trials. Include real Desktop delivery with cloud off and Desktop Workers with Buddy reviewing. Only Buddy should receive review events on the hosted route. Rehearse stopping old jobs and rolling back without overlapping senders.
- [x] **[Remove the old paths](#167-removal-and-verification).** Delete the [`dispatch` loop](../../src/cli.ts), [`dispatch-team` loop](../../src/desktop-delivery.ts) and launchd controller. Move the shared board path lookup so [board checks](../../scripts/board.mjs) still work. Keep `desktop-receipts` and `retry-desktop`. Update package scripts, CLI help, operator instructions, skills and tests. Run `pnpm check` and repeat packaged verification after removal.

The removal decision required both routes to work without recurring delivery scans. Any remaining dependence on polling would have kept 16.7 open.

## Evidence

**Planning baseline · 22 December 2026.** Revision `3e79799` contains the [15B report](../reports/stage-15b-dot-coordinator.md) and 16 focused tests. Stage 14 remains installed at `12f8e8f77329`, schema 16.

### 16.1 offline replay

**22 December 2026 · Passed.** On plan `40bb1f8` plus the working changes, run the [seven checks](../../test/dot-events.test.mjs) from the project root with Node 24+ and a local loopback socket available. The last command repeats the replay after a build.

```sh
pnpm install --frozen-lockfile
pnpm run build
node --test test/dot-events.test.mjs
```

**What ran.** Node 26.7.0, pnpm 11.25.0 and Skybridge 2.1.3. The test host supplied simulated authentication to the actual stateless MCP HTTP handler in memory. A real loopback receiver independently checked both signatures over the raw bodies. The [single-report fixture](../../scripts/dot-handoff.mjs) paired a simulated reviewer and committed a Worker report from a second process. The writer's completion triggered publication through the [existing inbox lease](../../scripts/dot-recovery.mjs). The signed event carried a reference and the reason `review`. The reviewer checked 4 + 6 + 8 and accepted 18. A separate read-only SQLite connection saw a pending decision after delivery and exactly one acceptance after review.

**What failed and changed.** A delayed callback response originally restored a watch after unsubscribe. The listener now invalidates pending verifications on cancellation. The timed regression and ordinary unsubscribe both left later reports silent. A rollback sent nothing even when the writer tried to publish inside its transaction. A later committed report delivered once. Missing or wrong identity, a different callback, queue or pairing challenge, a failed callback echo, wrong session, wrong proof and stale reference all failed closed.

**Independent repeat.** A fresh Git index checkout of the candidate started without dependencies, build output or local configuration. A frozen offline install and build reproduced all seven passes. Both checkouts matched the source digest beginning `c5a0988c4595`. All 23 dot tests and all 344 tests in `pnpm check` passed. Biome reported a pre-existing broken pnpm store link and a style suggestion in an unrelated test. The four changed code and test files passed targeted lint. The ordinary Skybridge preview listed 30 tools, including both views, with no event or trial tools. Both release packages verified as `12f8e8f77329`.

**Limits and cleanup.** Local socket tests needed permission outside the filesystem sandbox. The preview, callback receivers and disposable boards were closed. No dot, tunnel, external account, live board or release activation was used. A host must still supply a verified subscriber and an approved callback. The replay uses a known writer signal and one in-memory subscription. Arbitrary writers, restart recovery and a live wake remain outside this result.

### 16.2 offline handoff

**22 December 2026 · Passed.** On `dd60765` plus the working changes, repeat the [request tests](../../test/dot-requests.test.mjs) after the install and build above. The [shared test host](../../scripts/dot-test-host.mjs) needs a loopback socket.

```sh
node --test test/dot-requests.test.mjs
```

**Brief and retry.** The [request board](../../src/dot-requests.ts) adds one table only when creating a new, dedicated SQLite file. The trusted host approves a brief for a specific operator, requester, owner and reviewer. The request channel accepts only `submit` and `status`. After a lost reply a fresh Node process resubmitted the brief and recovered the original objective. A forced failure while binding the attempt rolled back the delegation and reviewer registration. Changing any brief field failed. Two requester channels under the same operator could neither access each other's work nor run overlapping objectives.

**Concurrent submission.** In a separate check from the clean build, two Node processes opened the same approved board. Once both were ready, the host sent the same brief to both. Each returned objective 1. An independent read-only connection counted one binding, one delegation, one task and one attempt. Integrity and foreign keys passed.

**Review and result.** The brief asked for the initial retry delay for a Desktop reviewer reminder. A scripted Worker reported 120,000 ms. A signed wake let the paired reviewer read and accept the report through MCP. The host submitted the reviewer's finding through the Store and the owner accepted it. The Director retrieved the same finding and citation after reconnecting without gaining a board role. Line 10 of the [retry schedule](../../src/dispatcher.ts) at `dd60765` confirms 120 seconds. Before acceptance the channel withheld the finding. It also withheld private notes, raw reports, extra fields and citations outside the approved inputs.

**Boundaries.** The public challenge lasts five minutes. A confirmed proof lasts up to fifteen minutes and ends by the brief deadline. Replacing the pairing invalidated the old proof on a second connection. Wrong sessions, a Worker, stale references, revoked access, excess work and an unauthorized correction could not change a decision. An owner requeue initially hid the original decision because it cleared the current attempt. The [regression](../findings.md#mcp-events-replay) now preserves that decision and withholds a later attempt's accepted evidence.

**Independent repeat and limits.** All 35 dot checks and all 356 tests in `pnpm check` passed. Targeted lint passed. The two unrelated Biome notices from 16.1 remain. A clean Git index checkout after a frozen offline install reproduced all 19 listener and request tests. Both source digests began `351bb5ab6a1a`. Both builds and the pinned release verified as `12f8e8f77329`. This was a local function channel with simulated identities and a scripted review. The operator and owner remain trusted to check the revision, stopping conditions and meaning of the finding. No live subscriber, Worker launch, board migration or release change. Linking a final receipt to two accepted Worker reports belongs to 16.3.

### 16.3 offline mixed review

**22 December 2026 · Complete after independent review.** The supervising Director passed all 41 focused tests and four additional edge cases, as confirmed by the user. To reproduce the repository checks on the 16.3 revision, use the installation and build from [16.1](#161-offline-replay) and allow a loopback receiver. Run the [six mixed checks](../../test/dot-team.test.mjs) alone or include them in the full replay.

```sh
node --test test/dot-team.test.mjs
node --test test/dot-*.test.mjs
pnpm check
```

**One watch, two grants.** The [host](../../scripts/dot-test-host.mjs) supplied the same authenticated subject and reviewer session throughout. The [listener](../../src/dot-events.ts) verified one callback and delivered two signed wakes on that subscription. After owner acceptance the host switched to a second disposable board with a fresh pairing, queue, proof and reference. Mixing any one of the previous credentials into a read or decision failed. The Worker could see the reviewer tool names but could neither read nor decide even with the review credentials. Private Worker discovery matched the full catalog and the [seven allowed names](../../scripts/cloud-tools.json).

**First failure.** Both wakes originally had the same ID. Each board started with the same last-reminder counter for the same reviewer. Including the durable request ID in the [publisher](../../scripts/dot-recovery.mjs) produced distinct IDs on repeat. The [counter still assumes one sender](../findings.md#mcp-events-replay). Listener restart and delivery recovery remain open.

| Brief | Report order and decision | Owner-accepted evidence |
| --- | --- | --- |
| Reminder timing | Local first, then cloud. Both passed immediately. | 30-second lease and 120-second initial retry delay, [dispatcher lines 9–10](../../src/dispatcher.ts). Both original reports. |
| Cloud access lifetime | Cloud first with no citation. Keep the local report, requeue only the cloud report with a reason and accept the correction. | Five-minute challenge and fifteen-minute approval, [cloud grant lines 6–7](../../src/cloud-grants.ts). Local original and cloud correction. |

**Checks.** The [assignment](../../src/dot-mixed.ts) checked the supplied revision, session, native task and current challenge. Wrong or expired inputs left no Worker attempts or local run. The correction returned the stored reason and used a new attempt and proof on the same cloud task. A spare earlier challenge, the old proof and another correction failed. Each board recorded one ACP run, one final receipt and zero approved cloud routes after review. Integrity and foreign keys passed.

The [request board](../../src/dot-requests.ts) derived the receipt from current accepted reports. Missing or unapproved citations, one missing acceptance, an unfinished run and an outstanding provider send blocked progress. The exit and send tests independently held one condition after both decisions, then satisfied it without another launch. The requester saw the result only after owner acceptance, including on a fresh connection. A deliberately mislinked receipt submitted directly through the trusted Store stayed hidden even after owner acceptance. The two cited files matched `git show` at the approved revision.

**Verification.** Node 26.7.0, pnpm 11.25.0, Skybridge 2.1.3. All 41 dot tests and all 362 project tests passed. Targeted lint passed. Biome suggested a template literal in an unrelated reminder test. The ordinary preview listed exactly the 30 tools visible to a Coordinator. Comparing that role with the entire Desktop allowlist initially included six Worker-only names. The source digest begins `fe9f7747c02e`. The packaged build remains `12f8e8f77329`, schema 16.

**Limits.** Real SQLite transactions, MCP calls, signed webhooks and ACP accounting. The host simulated identities, supplied the observed revision and invoked scoped approval and final submission locally. Workers, provider responses and reviewer judgment were scripted. The host and owner still verify the meaning of the evidence. A Skybridge help invocation attempted telemetry and failed at DNS. Builds and preview used disabled telemetry. The preview, loopback receiver and temporary boards were closed. The offline trial used no live chat, external provider, tunnel, production board or installation. Local Git integration leaves the installed release unchanged. Work stops before 16.4.

### 16.4 offline recovery

**22 December 2026 · Complete after independent review.** Reviewed on `codex/stage-16-4` from `dc04280` with source digest prefix `6ed250b34224`. With Node 24+, the locked dependencies and loopback available, run from the project root. The focused command runs 29 tests, including the earlier [publisher controls](../../test/dot-recovery.test.mjs).

```sh
export SKYBRIDGE_TELEMETRY_DISABLED=1
pnpm run build
node --test test/dot-events.test.mjs test/dot-recovery.test.mjs test/dot-team.test.mjs
node --test test/dot-*.test.mjs
node --test test/desktop-delivery.test.mjs test/reminders.test.mjs test/reviewer-reminders.test.mjs
pnpm check
```

**Failures and decisions.** First ran the 16.3 mixed fixture on a fresh disposable board. These observations determined the changes.

| Observation | Change and repeat |
| --- | --- |
| With both assignments committed but no callback or report, the inbox had no deadline. | The [host](../../scripts/dot-recovery.mjs) checks once 30 seconds after observed task activity. It identified the missing reports and retained the two attempts. A later missed local signal after the cloud decision was recovered at the next bound. |
| After a failed send, queuing a reminder to the owner changed the reviewer's retry ID. | A random occurrence ID now lives on the request. A SQLite trigger advances it with a successful delivery or closure of the last outstanding attempted message. The same owner reminder between crash and retry left the ID unchanged. |
| A fresh connection read the saved cloud report but failed to decide it with `no such table: temp.cloud_grants`. | On confirmed replacement the [request board](../../src/dot-requests.ts) retires previous cloud authority through the existing revocation event. A committed report remains reviewable. An unfinished remote attempt requires inspection. |
| At expiry one undecided message remained `awaiting_ack` with no next check. | The deadline now includes grant and watch expiry. In the three-delivery replay the host surfaced the pending report at minute 15, before the minute-22 delivery deadline. There was no fourth send. |
| With both decisions saved, a fresh pairing had no pending report to supply a reference. The submission rehearsal failed at the scoped read. | Active reconciliation supplies the current reference. The paired review tool returns current accepted evidence separately. The reviewer submitted once from those citations. The listener denied a Worker and the old reviewer proof. |

**Interrupted team.** The [mixed checks](../../test/dot-team.test.mjs) compared the original objective, child attempts, run, inbox, decisions and owner receipt. They kept a provider reservation on hold, confirmed its response, then let the busy ACP lease expire after 15 seconds without a report. The host identified the local attempt for inspection. The board retained one send and three attempts including the objective. No second launch. After a requeue the new reviewer recovered the prior attempt and reason. Only explicit approval with a new challenge in the same cloud task created a correction. The accepted local report remained intact.

**Listener loss and watch changes.** Two Node child processes ran the [Skybridge listener](../../src/dot-events.ts) on separate test boards. Each was killed with its subscription, pairing and SQLite connection, once after leasing before HTTP delivery and once after HTTP 202 before recording success. A replacement needed fresh pairing and subscription. At 29,999 ms the lease still held. At 30,000 ms the retry reused the ID with a fresh reference. After the first decision a later reminder had a different ID. Repeated and reversed notifications returned only the remaining work under current authority. Each job ended with two child acceptances, one owner acceptance and one ACP run. Integrity and foreign keys passed.

The [loopback receiver](../../scripts/dot-test-host.mjs) verified signatures after key rotation under the same subscription ID. A delayed verification could not overwrite the new key. Watch expiry, disconnection and unsubscribe suspended access and sends. Request revocation refused fresh pairing. Refresh did not move the job deadline. Captured child output and inspected board records contained neither the destination nor signing material.

**Idle work.** One host process ran the sender, receiver and scripted participants. Each kill test added one short-lived listener process. No Desktop dispatcher, runner, recurring sender poll or other board polling process ran in these fixtures. The controlled clock counted zero SQLite statement preparations between signals and deadlines. A separate 2.1-second wall-clock observation counted 15 initial SQLite prepare/exec calls to arm the 30-second deadline, then zero additional calls and zero wakes. The host must signal after controlled writes, watch changes and reconnects. These trials used one reminder sender per reviewer. A silent job stays visible for inspection after the one-shot check.

**Verification.** Node 26.7.0, pnpm 11.25.0, Skybridge 2.1.3. All 51 dot tests, 19 Desktop delivery and reminder tests and 372 tests in `pnpm check` passed. Targeted lint passed. The in-memory Skybridge preview matched all 30 ordinary reviewer tools and exposed no trial tool. The preview and receivers were stopped. Biome suggested a template literal in an unrelated reminder test. Working source digest prefix `6ed250b34224`, packaged build `12f8e8f77329`, schema 16.

**Independent review.** The supervising Director rebuilt an isolated copy with the same source digest and reran all 51 dot tests and 19 Desktop delivery and reminder tests. All 70 passed. Four additional disposable checks passed. Cancelling after both Worker decisions prevented final submission. Overlapping signals produced one wake. A stale asynchronous response could not replace a newer hold or restart a stopped listener. An unconfirmed provider send held a pending cloud report until confirmation, then released one wake. The Desktop dispatcher and Worker delivery code were unchanged.

**Merged verification · 22 December 2026.** The clean merge on local `main` at `b2aee33` passed `pnpm check` with all 372 tests, zero failures and zero skips. The checked record matched source digest prefix `6ed250b34224`, build `12f8e8f77329` and schema 16. Biome reported a pre-existing broken pnpm store link and an unrelated style suggestion. The documentation check resolved 2,056 local links and parsed 52 diagrams. These checks covered the 16.4 baseline. The separate 16.5 installation rehearsal remains open.

**Limits.** Only new disposable request boards use the occurrence column and trigger. No upgrades of earlier trial files or ordinary boards. The host re-establishes identity and supplies fresh subscription material. No durable callback storage or automatic recovery of Worker credentials. Participants and provider responses were scripted. Live callback behavior and the cause of the original OpenCode stall remain unverified. No live chat, provider, tunnel, production board, installation or deployment. The next decision is whether to rehearse the packaged candidate in 16.5.

### 16.5 installed rehearsal

**22 December 2026 · Both checks and independent review passed offline.** Candidate `1829ec3` on `codex/stage-16-5` builds on `b2aee33`. Use Node 24+, pnpm from the lockfile and loopback. The [runbook](../../README.md#rehearse-the-foreground-reviewer-offline) covers startup, health, stop and recovery. From the prepared checkout with frozen dependencies, run

```sh
export SKYBRIDGE_TELEMETRY_DISABLED=1
pnpm check
node --test test/dot-installed.test.mjs
node --test test/dot-*.test.mjs test/desktop-delivery.test.mjs test/reminders.test.mjs test/reviewer-reminders.test.mjs test/installation.test.mjs test/cloud-release.test.mjs
```

**Verification.** Node 26.7.0, pnpm 11.25.0, Skybridge 2.1.3. The final `pnpm check` passed 376 tests with zero failures or skips. The separate focused run passed 85, including the four installation checks. Targeted lint passed. Biome suggested a template literal in the pre-existing reviewer reminder test. Checked source digest prefix `38472dc0cb9f`, build `a072440d5699`, schema 16. Against the baseline, source and scripts including the shared receiver changed by +256/−52 lines, plus 559 lines of installed tests. No new dependency or service.

**Package.** The unmodified [installer](../../scripts/installation.mjs) produced a valid baseline release `12f8e8f77329` with no listener. The [bundle](../../scripts/bundle-views.mjs) now includes [review.mjs](../../scripts/dot-foreground.mjs) and the [CLI header](../../src/release.ts) selects it for the digest. The same installer copies and verifies it. A separate calculation hashed each of ten installed files in order and hashed the concatenated hex digests. The first twelve characters matched `a072440d5699` only with the listener included. Listener size 4,721,760 bytes, SHA-256 `60b751cdce21f8ffad9ccac741a9f636dc7480141451685cf494ace35c00257f`. Older CLI formats retain their previous lists. No schema change.

**Isolation.** The [four installed tests](../../test/dot-installed.test.mjs) ran the actual release from temporary projects. The driver stayed in the checkout. The listener had its own working directory, home and environment, no source dependencies and Node filesystem permissions confined to the temporary project. A changed or missing listener failed release verification. A wrong build, ordinary board and production-mode start failed. Changing the temporary pin under a paired process refused health and closed it. Desktop reported matching loaded, configured and disk IDs with no reload required.

**Host boundary.** Skybridge 2.1.3 initially refused the loopback callback in production. Retained that restriction and required test mode and a fixed loopback destination in this offline child. The [host](../architectur.md#foreground-reviewer-rehearsal) must verify the subscriber. The test supplied simulated identity over private IPC. Private mode, missing identity, client ID alone and a different subject caused no callback. Only `read_trial_reports`, `review_trial_report` and `coordinator.attention_required` appeared on the reviewer connection. A Worker session with the proof could not read. A Worker tool call failed. Independent signature verification saw one challenge and one wake across two signals. The reviewer read and accepted the report once. A repeated decision failed.

**One sender.** Both installed Desktop commands refused the reserved reviewer before any lease attempt. A direct reminder reservation also failed. A second listener using a symlink failed. After SIGKILL, another process could not take over until the fixture confirmed exit and explicitly retired the stale reservation. Fresh pairing changed the proof. With callback verification held open, disconnecting the parent kept contenders out through drain. The first ad hoc driver stayed open waiting for a child close notification after exit. Stopped the driver, revoked its request and checked and removed the board. The repeat waited for process exit with a deadline and verified the reservation disappeared. Ordinary SIGTERM also released it.

**Catalogs and Desktop.** SHA-256 hashes of the Desktop allowlist and both Worker manifests matched the baseline byte for byte. The existing [cloud verifier](../../scripts/cloud-catalog.mjs) compared full generated contracts in OAuth and private modes, seven tools each, without starting a gateway. Installed Desktop stdio exposed 30 Coordinator tools and 12 dedicated Worker tools. Both offline resources passed content and CSP checks. The in-memory loopback Skybridge preview listed 30 Coordinator tools and no trial tool. No view changed.

On a separate fresh board with cloud off, the packaged team dispatcher ran against a prepared isolated directory. Only a recording `codex` executable was on its PATH. One assignment, one blocker reminder and one reply arrived. A separate one-shot reminder poll and an extra team polling interval produced no duplicates. Claim and reply acknowledgment settled both generation-one Worker sends. The driver stopped the dispatcher, cancelled the synthetic task and retired the workspace.

**Cleanup and limits.** Revoked trial requests and checked for approved cloud routes, active provider and turn grants, runs and outstanding leases. None remained. SQLite integrity returned `ok` and foreign key checks returned no rows. The first expanded cleanup check named a historical grants table. Repeating against schema 16's `acp_turn_grants` passed. The temporary processes, receivers, workspaces and installations were retired. The development worktree remained unpinned with no installed releases. The original project was outside the authorized worktree and was neither accessed nor changed. Its Stage 14 pin is from the handoff. No live connection was probed.

The candidate runs one request per foreground child. Earlier dispatcher binaries do not know about the reservation. Keep them away from these boards. No real subscriber, Desktop chat delivery, provider, tunnel, production board, migration or deployment was exercised. Recovery after an uncertain send still requires inspection. Live subscriber authentication and the original OpenCode stall remain unresolved.

**Independent review.** A disposable Git checkout of the same base with the candidate changes and locked dependencies passed all 376 tests. Local socket access was required. A source-only copy lacked the Git history required by the cloud upload fixture. All ten release files reproduced byte for byte, including the listener. The Desktop tool list and both generated cloud catalogs matched the 16.4 baseline. Three additional disposable checks passed. An incorrect challenge left the request unclaimed and released the reservation. During a disconnect the local owner could receive a reminder while the reserved reviewer's report waited for fresh pairing and one event. Revoking the request prevented delivery of the next report.

### 16.6 live project

**22 December 2026.** The public project was [larshelg/orchestrator at `3e79799`](https://github.com/larshelg/orchestrator/commit/3e79799de515978a432d12c5adbd7993d9ed738b). The [project fixture](../../scripts/dot-project.mjs) used the development build on a disposable SQLite board. The installed project stayed on `12f8e8f77329`. An ephemeral foreground process connected the private socket to the existing dedicated Coordinator tunnel. The temporary app listed five reviewer tools, the seven Worker tools and one event. No live board or Studio service changed.

**Pairing.** The operator compared a public challenge in Buddy with the Mac’s record. The host verified a separate short-lived watch credential and destination before allowing callback verification. Only then could that same session submit the approved brief. The operator checked the second public challenge before starting the objective. Reviews required the session, private proof, active watch and reference. This established possession for one trial. It did not establish a signed-in account or deploy the packaged test listener.

**First run.** The native cloud task returned the approved checkout and revision. Buddy copied the entire project brief into the cloud prompt. The claim allowed six source and test files while the prompt also required `docs/operator.md`. The Worker stopped before reading files. Buddy ended the watch. The local run stopped after two confirmed provider responses. Neither Worker submitted a report. The request was revoked, the original marker restored and the tunnel stopped. No approval from that run carried over.

**Correction.** Return the exact cloud assignment with the attempt ID. Use the same string for the claim. The local assignment covers the operator guide and Buddy compares the reports. A [regression](../../test/dot-project.test.mjs) checks the task ID, both copies of the assignment, the six paths, the role boundaries and loss of the watch. A separate rehearsal used an actual OpenCode process, scripted quota and model responses, a private socket and a signed loopback callback. It verified the catalog before pairing and after restoration.

**Second run.** The same cloud task checked the revision again and received exactly the six assigned files. It committed a source and test report at 19:53:00.131 UTC. The signed wake was accepted 0.536 s later. Buddy read the report at 19:53:14.796 and accepted it at 19:53:21.736. The cloud task also returned its native receipt. These observations cannot attribute the read to just one trigger.

The local Worker had attempt 3. OpenCode's tool records showed attempt 1 on progress and completion. Both failed validation. Two model responses ended with stream stop markers. Another completion stayed pending without a board receipt. At 83 seconds the process used 8,386,864 KiB resident and 156% CPU. It ignored termination and the Director stopped just that process. SQLite recorded `failed` and `disconnected`. The run had no unconfirmed sends. The Director requested cleanup, Buddy confirmed its subscription disabled, and the app returned to the marker. Local revocation had already blocked the unsubscribe request. The [cutoff test](../../test/dot-project.test.mjs) now preserves authenticated unsubscribe alone after access closes.

**Guarded rehearsal.** The [initial ACP prompt](../../src/acp-runs.ts) now names the current attempt and asks the Worker to omit the optional ID. [Retry coverage](../../test/acp.test.mjs) checks that it follows the actual attempt. A real OpenCode process rejected a scripted wrong ID and completed with no ID. A second rehearsal injected an alarm at the fourth memory sample and verified shutdown, no remaining lease and a closed cloud route. The temporary monitor sampled the direct OpenCode child every 200 ms and used the existing cancellation path. The operational limits are specific to this experiment. The cause of the memory growth remains unknown.

**Final guarded run.** Buddy used the same native task, confirmed the revision again and issued the six-file assignment. The cloud claim started local attempt 3. At 20:02:07.461 UTC the relay reserved send 1 for Flash at Medium. At 20:02:10.423 the monitor observed 1,053,264 KiB at 5.044 seconds. It cancelled immediately. OpenCode exited 94 ms later with `runner_interrupted`. The 60-second and 1.5 GiB emergency limits did not fire. The board rejected the late cloud completion. Buddy disabled the watch at 20:02:41.990 without another setup message. Neither report reached the board.

**Accounting.** Across the three boards, four MiniMax exchanges had confirmed responses and one had an unknown outcome. Only the subscription route was enabled. The guard stopped the last run while its first request was outstanding. Treat this as potentially consumed. The reservation covered 16,142 input bytes and up to 4,096 output tokens. The revoked approval retained five unused requests and one unconfirmed exchange. Both `responded` and `stream_stop` were null. No refund, automatic retry, metered fallback or later account query. Keep the outcome unknown unless independent provider evidence settles it. The [cutoff regression](../../test/dot-project.test.mjs) checks a real reservation on a simulated turn, a released lease, refusal of a late claim and report, and successful unsubscribe after revocation.

**Operating comparison.** Each attempt used a fresh board, app refresh and private watch. The first created one cloud task. Both repeats reused it. Two setup messages per trial covered pairing and the watch. The Director compared two public challenges per run. The user authorized each trial separately before work started. The Director delivered no Worker messages and entered no commands to advance work after launch. The second run required a protective process stop and one cleanup message.

| Observation | First | Repeat | Guarded |
| --- | ---: | ---: | ---: |
| Tunnel ready to objective submission | 114.2 s | 73.9 s | 77.2 s |
| Accepted start webhook to first authorized read | 15.5 s | 14.7 s | 15.9 s |
| Cloud turns for checkout, registration and assignment | 3 | 3 | 3 |
| Local ACP turns | 1 | 1 | 1 |
| Start events / report events | 1 / 0 | 1 / 1 | 1 / 0 |
| Authorized Buddy report reads including empty reads | 3 | 4 | 3 |
| Manual relays / new approvals during work | 0 / 0 | 0 / 0 | 0 / 0 |
| Accepted cloud / local reports | 0 / 0 | 1 / 0 | 0 / 0 |
| Integrated receipts | 0 | 0 | 0 |

The one committed report reached the first read in 14.665 s and acceptance in 21.605 s. The native callback and event could both wake Buddy. Internal reviewer turn counts were unavailable. Each one-second idle check and subsequent discovery showed zero additional board reads in the listener's instrumented `one` and `all` calls. This excludes active runner lease checks and process sampling. No Desktop dispatcher ran on these boards. [15B.6](../reports/stage-15b-dot-coordinator.md#22-december-2026--15b6-operating-comparison) needed five relays locally and zero on both hosted jobs. Only 15B.6 finished. There is no comparable completion time or cost here.

**Cleanup.** Each listener restored the single marker, confirmed zero events, observed a fresh ChatGPT discovery and tool list, and stopped its own tunnel client. The final listener closed at 20:05:34.369 UTC. All three request grants were revoked. No active provider grants, turn grants or run leases remained. SQLite integrity and foreign keys passed on all three boards. The first board retained an approved route flag after the connection-local grant had disappeared. The revised fixture explicitly revokes that route before closing. Both later boards had zero approved routes. Studio and the live board were outside the trial.

### 16.6 independent delivery review

**Director finding.** Keep one reviewer sender. Desktop Worker delivery and hosted review can be separated below the CLI. The public team command also wakes the reviewer. Running it alongside Buddy would allow the reminder channel to change on a retry. The current guard already prevents this combination.

The Director verified all 16 references in the one accepted cloud report against the six files at [`3e79799`](https://github.com/larshelg/orchestrator/tree/3e79799de515978a432d12c5adbd7993d9ed738b) and independently read the [operator guide](https://github.com/larshelg/orchestrator/blob/3e79799de515978a432d12c5adbd7993d9ed738b/docs/operator.md#L190-L219). The table is the Director's assessment. Buddy never submitted a combined answer.

| Delivery | Published instructions | Source, tests and recorded behavior at the public revision |
| --- | --- | --- |
| Assignments | Lines 190–193 and 218–219 require an approved workspace or explicit direct Desktop research. | `desktop-delivery.ts` lines 49–69 and 120–162 exclude ordinary text, remote, ACP and explicit-effort work. Separate per-attempt receipts suppressed duplicate polls. One prepared assignment arrived. The delegated reviewer could not enable direct research. See `desktop-delivery.test.mjs` line 85 and `research-delivery.test.mjs` line 52. |
| Blocker replies | Lines 191, 199, 201 and 219 allow one named reply. An acknowledgment alone cannot resume the Worker. Research has no automatic reply. | `desktop-delivery.ts` lines 63 and 90–103 require a blocked attempt, a received assignment, permission and matching unread reviewer mail. Duplicate polls sent one eligible reply. Acknowledgment alone and a disabled reply sent none. See `desktop-delivery.test.mjs` lines 114, 126 and 179. The candidate's [report reader](../../src/dot-requests.ts) returned no blocker. A hosted team still needs a way to see and answer one. |
| Reviewer reminders | Lines 193 and 256–258 describe a shared inbox, 30-second leases, retries after two and five minutes, then a 15-minute wait for attention. | `desktop-delivery.ts` line 273 also polls the inbox. `dispatcher.ts` lines 8–10 and 46–98 group ready mail. Events sent first. The public Desktop sender stayed quiet at 119,999 ms and took the retry at 120,000 ms. One decision settled both paths. See `reminders.test.mjs` lines 234 and 252 and `reviewer-reminders.test.mjs` line 67. |

**Method.** Built a disposable Git archive of the public source. An offline install lacked a cached package, so the Director verified identical lockfiles and copied the prepared dependencies. All 22 tests in those four published files passed. Two additional checks used recording senders, a disposable request board and a controlled clock. The [candidate](../../src/dispatcher.ts) refused the reserved reviewer both initially and at retry. The low-level Worker sender behaved independently. No real mixed Desktop team was exercised.

After shutdown, `pnpm run verify` confirmed the unchanged project pin `12f8e8f77329`, 30 Coordinator tools, 12 Desktop Worker tools, both seven-tool cloud contracts locally and offline resources. All 26 tests in the following command passed, including packaged cloud-off delivery. The candidate passed `pnpm check` with 379 tests, zero skips, build `428e9d845235`, source prefix `358883c864da` and schema 16. The existing pnpm store symlink warning and template suggestion remained.

```sh
node --test test/dot-installed.test.mjs test/desktop-delivery.test.mjs test/reminders.test.mjs test/reviewer-reminders.test.mjs test/research-delivery.test.mjs
node --test test/dot-project.test.mjs
```

### 16.6 OpenCode comparison

**22 December 2026 · Offline only.** Delaying the first scripted response by 4.5 seconds reproduced the 1 GiB cutoff twice on 1.18.18, at 3.228 and 3.234 seconds, before either response was available. An idle `opencode acp --pure` also crossed the limit with no initialize message, session, prompt, MCP server or model call. A smaller model catalog and an empty Git project did not prevent the cutoff. The first idle control required forced shutdown. Neither the MiniMax response nor a wrong tool argument is necessary to reproduce this symptom.

The Director compared official Apple silicon builds in disposable profiles. A temporary macOS sandbox restricted the OpenCode child and its descendants to loopback IP connections. The Node relay used simulated quota and model responses. For the longer check it withheld the first response for 15 seconds. The ordinary and restricted launches differ in more than version. The cause of the growth remains open.

| OpenCode | Standard launch with a 4.5 s delay | Loopback restriction with a 15 s delay | Sampled peak in the longer run |
| --- | --- | --- | ---: |
| Homebrew 1.18.18 | Cutoff | Passed twice | 752,752 and 755,040 KiB, direct child |
| [1.19.6](https://github.com/anomalyco/opencode/releases/tag/v1.19.6) | Cutoff | Passed | 666,112 KiB, direct child |
| [2.6.7](https://github.com/anomalyco/opencode/releases/tag/v2.6.7) | Original 1.x adapter refused it | Passed with temporary adapter | 582,512 KiB, sum of three processes in the user installation |

**Launch boundary.** The test used `sandbox-exec` on the OpenCode child with outbound IP access restricted to localhost. The parent retained the scripted relay. Restricting 1.18.18 to the relay port alone failed during startup before any send. With loopback restored, interruption during the delayed first exchange left one unconfirmed send, zero messages and no Worker lease. The broader loopback rule still permits other local destinations. These measurements do not establish a production isolation policy or a memory ceiling.

**Side-by-side installation.** The user approved the [official npm CLI](https://opencode.ai/docs/) `@opencode/cli@2.6.7` under `$HOME/.local/opencode-v2`. Its executable matched the verified release archive byte for byte. The shell PATH, startup file and shared Homebrew executable remained unchanged. Check explicitly with `"$HOME/.local/opencode-v2/bin/opencode" --version`. The Stage 14 runner still uses `/opt/homebrew/bin/opencode`.

**Compatibility.** V2 prints `opencode v2.6.7` and uses [`opencode acp`](https://opencode.ai/docs/cli/acp/) with the working directory supplied by the child and ACP session. The old flags and version probe fail. The unmodified profile selected Flash but rejected Medium. In a disposable copy, the Director set `providers.minimax.settings.baseURL` to the private relay and defined a [model variant](https://opencode.ai/docs/models/) for `MiniMax-M3.1-Flash` with `{"id":"medium","body":{"output_config":{"effort":"medium"}}}`. Only a disposable relay token reached OpenCode. The test checked ACP's selected model and effort, the outgoing effort field, the four permitted reporting tools and a committed receipt before the second response. A wrong attempt was rejected. A separate simulated interruption during the first exchange left one unconfirmed reservation and no report. No subscription calls or user profile changes were needed for these checks.

### 16.6 OpenCode 2 qualification

**22 December 2026 · Passed offline on `main`.** The user selected the account-local 2.6.7 installation for the [OpenCode adapter](../../src/opencode.ts). The runner requires this version at CLI and ACP startup. It uses an empty working directory and independent profile, without a copied model catalog. [V2 policies](https://opencode.ai/docs/policies/) restrict the provider and MCP server. [Tool permissions](https://opencode.ai/docs/permissions/) deny other actions. Only the parent can send to MiniMax through the [relay](../../src/minimax-relay.ts). The child and its private server have loopback IP access. This still permits other local services. The [credential source](../local-workers.md#choose-a-minimax-credential-source) stays explicit. V2's own saved-login database is outside this integration.

**Candidate.** `pnpm check` passed all 380 tests with zero skips on build `b100d7d7179c`, source prefix `d46cb0936bdf`, schema 16. `pnpm run verify` checked the unchanged Stage 14 pin `12f8e8f77329` in memory. The following [replays](../local-workers.md#replay-without-a-provider-account) ran against the candidate on Apple Silicon with real OpenCode processes, temporary boards and simulated provider responses.

| Check | Observed result |
| --- | --- |
| [Flash](../../scripts/acp-replay.mjs) with `low`, `medium`, `high`, `xhigh` and `max` | Each ACP level matched the outgoing request. Four reporting tools, one receipt and one acceptance per replay. Reconnection, cancellation and interruption caused no duplicate delivery. |
| [M3 worktrees](../../scripts/acp-worktrees.mjs) and [mixed team](../../scripts/acp-mixed.mjs) | Two simultaneous M3 sessions confirmed `none`, once implicit and once explicit. Six scoped tools, denied cross-file edits and two verified patches. The mixed fixture passed a reviewed Flash retry from Medium to High. |
| [Stream controls](../../scripts/acp-stalls.mjs) | Fragmented and delayed streams each used three reservations and sealed a patch. Truncation inside tool input stopped at two. A header-only stop on a text reply stopped at one. Neither cut produced a seal or receipt. |
| [Packaged runner](../../scripts/acp-installed.mjs) with and without `--subscription` | Missing v2 reported unavailable even with Homebrew on PATH. A missing saved key left work queued. Both modes kept a committed report through grace shutdown. Interruption and restart sent no duplicate. The subscription case checked simulated quota at startup and before every send and refused a plan key in metered mode. |

**Retry correction.** Before the fix, a clean HTTP end inside tool input consumed a third reservation. Checking for the event name alone still let OpenCode repeat a text request with the same one-message history. The relay now requires a [complete stop event](https://platform.claude.com/docs/en/build-with-claude/streaming) before permitting another exchange. On a failed or truncated response it cancels the turn and refuses further sends. The [regression](../../test/provider.test.mjs) distinguishes HTTP completion from a disconnect and retains the original charge. The packaged test also checks the CLI's fixed error response in place of obsolete expectations about private credential errors.

**Additional isolated checks.** A temporary monitor sampled the OpenCode process, private server and Node MCP child about every 200 ms. The packaged subscription fixture waited 15 seconds for its first reply without resending. The highest summed resident reading was 568,800 KiB in 99 samples. All observed processes exited. In a separate forced loss of the ACP process, the runner recorded `disconnected` and removed its profile. Neither descendant remained. The one reservation stayed unconfirmed and there was no report or replay. These samples establish neither a production memory limit nor the cause of the older growth.

A temporary copy of the [16.6 fixture](../../test/dot-project.test.mjs) replaced its simulated local turn with the candidate and the pinned operator-guide excerpt. The first scripted reply waited 4.5 seconds and supplied a wrong attempt. Validation returned an input error before a tool ran, with no message or successful tool timestamp. Omitting the optional ID succeeded. Three simulated quota checks covered three sends, with a local receipt and zero unconfirmed responses. Simulated peers completed review and owner acceptance. Loss of the watch before claim prevented launch. A separate cutoff retained one uncertain reservation and released the lease. No real Buddy, cloud task, subscription or tunnel participated in these checks.

### 16.6 live OpenCode 2 trials

**22 December 2026 · First two v2 trials.** Each run used a fresh board, two setup messages to Buddy, two public challenge checks and one private watch. Both targeted [the pinned public revision](https://github.com/larshelg/orchestrator/tree/3e79799). Only a successful cloud claim could release the local OpenCode 2.6.7 Worker with MiniMax M3.1 Flash at Medium. The operator confirmed model inclusion and that automatic Credits were off before each trial. For the one Worker that launched in these two trials, the parent checked subscription quota before startup and each send. No metered fallback. Limits were six requests, 60 seconds, cancellation at 1 GiB summed resident memory and forced shutdown at 1.5 GiB. The temporary monitor sampled the ACP client, private server and MCP child. The earlier [unconfirmed send](#166-live-project) stayed on hold.

**First v2 run, reused task.** The local report reached the board at 21:13:43.341 UTC. Buddy read it after 11.617 seconds and accepted it after 14.852 seconds. The report correctly distinguished ordinary and research delivery. Line 219 describes the research claim check. The assignment flag itself is on line 218. The fifteen-minute wait in line 258 starts after the third reminder.

The cloud task matched the checkout, registered and claimed attempt 2. It then reported a script error involving cached comparison data. The native turn contained only `cat src/desktop-delivery.ts` after the claim. It exited zero and its full 8,917-character output matched the pinned file. The history showed no script invocation or failed command. The cause remains unknown. There was no `complete_task` call, cloud report to requeue or integrated result. Buddy stopped the watch at 21:14:13.099 UTC. The host revoked access, restored the marker and stopped the tunnel at 21:14:57.168 UTC.

**Bounded correction.** The [trial assignment](../../scripts/dot-project.mjs) now asks the cloud Worker to run `cat -n` once per approved file, use only the current outputs and give the command, exit status and observed error if a read fails. The guide assignment includes line 218. The [regression](../../test/dot-project.test.mjs) withholds an owner receipt after an accepted local report and a cloud claim without a report. Unsubscribe also prevents a late submission. A local check reproduced all 1,498 lines in the six files. The simulated private-socket rehearsal rejected reuse of the old task. `pnpm check` passed 381 tests with zero skips on source prefix `cf0aaed4e485`. The runtime build remained `b100d7d7179c`.

**Repeat, fresh task.** Buddy created one native task in Coordinator Development. The task reported the selected environment was unavailable. The native history showed no executed Git command. The checkout was unverified during the trial. A subsequent read of the saved environment listed it as ready and runnable for the repository. This does not establish that a particular task can start. Buddy unsubscribed at 21:20:58.415 UTC, before registration or claim. The board had zero ACP turns, sends and reports. This run stopped before the cloud Worker received the revised brief. The tunnel stopped at 21:21:43.690 UTC.

**Separate checkout check.** At 21:32:17 UTC, with both trial connections off, the Director sent one separately authorized diagnostic to the same task, *16.6 Desktop source review*. The execution record showed only `git -C /workspace/orchestrator rev-parse HEAD`. It exited zero with `3e79799de515978a432d12c5adbd7993d9ed738b`. This establishes that the checkout worked later. The initial failure remains unexplained. No board, Worker grant or watch was reopened. This turn is outside the trial counts below.

| Measure | Reused task | Fresh task |
| --- | ---: | ---: |
| Ready tunnel to submitted objective | 114.669 s | 78.232 s |
| Start webhook acceptance to first authorized read | 14.359 s | 14.439 s |
| Native cloud turns / local ACP turns | 3 / 1 | 1 / 0 |
| Start events / report events | 1 / 1 | 1 / 0 |
| Authorized Buddy reads including empty reads | 4 | 1 |
| Director relays / new approvals during work | 0 / 0 | 0 / 0 |
| Confirmed MiniMax responses / uncertain sends this run | 2 / 0 | 0 / 0 |
| Accepted local / cloud reports | 1 / 0 | 0 / 0 |
| Submitted objective to unsubscribe | 173.557 s | 58.102 s |

**Operating evidence.** In the first run the local turn finished in 8.266 s. Its summed resident peak was 583,952 KiB over 42 samples. All three observed processes exited. Three quota checks covered startup and both exchanges. Both streams ended cleanly. The board reserved 21,254 input bytes and an 8,192 output-token ceiling. Those limits do not measure billed usage. Across the first five 16.6 trials there were six confirmed exchanges and the one earlier unconfirmed send. No subsequent run retried that reservation.

Each listener recorded zero additional `one` or `all` calls during a 1.2-second idle window before pairing. This excludes other processes and active lease checks. No Desktop dispatcher ran on either board. There were no corrections or operator interventions during work. Internal Buddy turns were unavailable. [15B.6](../reports/stage-15b-dot-coordinator.md#22-december-2026--15b6-operating-comparison) needed five Director relays locally and zero for each completed hosted job. These trials ended early, so zero relays cannot establish equivalent completion or cost.

**Independent review and cleanup.** All 22 published delivery tests passed on a disposable Git archive with the same lockfile and a copy of the prepared dependencies. With recording senders and a controlled clock, the published Desktop code took an event retry at 120,000 ms, after staying quiet at 119,999 ms. The candidate refused Desktop delivery for that reviewer twice. One decision settled the item. This confirms the [existing comparison](#166-independent-delivery-review). It tests neither a real mixed Desktop team nor automatic blocker handling by Buddy.

Both requests were revoked. The boards retained an unfinished objective with no owner decision. Neither had an approved cloud route, local lease, runner, active provider or turn grant. Both passed SQLite integrity and foreign key checks. Each ChatGPT refresh retrieved the original marker after a local check of one tool and zero events. Both private sockets and dedicated tunnel clients stopped. The Director removed both temporary directories and their boards after inspection. After the second shutdown, `pnpm run verify` checked the unchanged `12f8e8f77329` pin in memory. All 30 focused tests passed, including packaged cloud-off delivery and the [missing-report regression](../../test/dot-project.test.mjs).

### 16.6 verified mixed project

**22 December 2026 · Passed on one objective.** Buddy paired on a fresh board and rechecked the existing *16.6 Desktop source review* task in Coordinator Development. At 21:43:43 UTC the task ran `git -C /workspace/orchestrator rev-parse HEAD` and returned [`3e79799`](https://github.com/larshelg/orchestrator/tree/3e79799). The task registered, received approval and claimed attempt 2. That claim launched local attempt 3. All six numbered reads exited zero. The Director compared all 1,498 lines with the output of `git show` piped to `cat -n` for each approved path. All six matched exactly. The native history showed no Worker edits or test runs.

**Result.** Buddy accepted guide report 1 and source report 2, submitted comparison 3 at 21:45:58 UTC and unsubscribed. The owner accepted it at 21:46:36 after independent review. The requester returned `done` with both report IDs. The board preserved all five guide references and sixteen source and test references in order. All three tasks were complete, each with one acceptance. The Director never registered.

| Question | Verified answer | Limit |
| --- | --- | --- |
| Can the Worker still receive an assignment? | A test sender recorded one fixed prompt after workspace preparation. The ordinary and research paths each skip the other kind. Buddy correctly resolved ambiguous wording in the local report using the source. | Workspace-free research needs explicit direct assignment. The delegated reviewer could not enable it. |
| Can Buddy handle a blocked Desktop Worker? | Acknowledging the blocker sent nothing. The local test reviewer supplied an answer. One authorized prompt reached the recording sender, and the second delivery attempt did nothing. | The [hosted reader](../../src/dot-requests.ts) returned no report or review notice for the blocker. This trial did not give Buddy an answer path. |
| Can both channels remind the same reviewer? | On the published code an Events send was followed by a Desktop retry at exactly 120 seconds. Both paths settled after one decision. The [candidate](../../src/dispatcher.ts) refused the Desktop sender both initially and at retry. | One reviewer can still have two senders. The published team command polls that inbox as well as delivering Worker prompts. Keep only one reminder sender per reviewer. |

**Scope of acceptance.** Buddy recommended retaining existing receipts and making no code change for this comparison. The [independent checks](#166-independent-delivery-review) support that limited conclusion. All 22 published tests passed again, along with two disposable tests using recording senders. The assignment check used a second connection with a workspace root on the same disposable test board. No Desktop Worker participated in the hosted trial. Do not combine the published team loop with Buddy on the strength of this result.

**Setup and operation.** Two setup messages, two public challenge comparisons, one private watch and a temporary catalog refresh preceded work. The tunnel was ready 245.545 seconds before submission, including operator time. The prior diagnostic was separate. The first authorized read came 17.436 seconds after start webhook acceptance. The first cloud turn began about 42 seconds after submission.

| Measure | [15B.6 local control](../reports/stage-15b-dot-coordinator.md#22-december-2026--15b6-operating-comparison) | 15B.6 hosted, first job | 16.6 verified job |
| --- | ---: | ---: | ---: |
| Director relays / new user approvals during work | 5 / 0 | 0 / 0 | 0 / 0 |
| Cloud turns / ACP turns | 4 / 1 scripted | 4 / 1 scripted | 3 / 1 live |
| Reviewer turns after setup | 5 | 5 | Unavailable |
| Desktop reminders / accepted MCP events | 3 / 0 | 0 / 1 | 0 / 3 |
| Cloud corrections | 1 | 1 | 0 |
| Submission to integrated receipt | 347.9 s | 195.5 s | 177.4 s |

Buddy reported three native callbacks. The listener recorded one start event, two report events, three empty reads and one read of each pending report. No mid-job gateway commands, cleanup message or manual Worker relays were needed. The local and cloud reports reached the first authorized read in 14.211 and 12.290 seconds from commit. Decisions took 18.267 and 16.037 seconds respectively. The cloud callback and webhook could both wake Buddy. Submission to owner acceptance took 215.3 seconds. The jobs differed in scope, setup, corrections and pauses. These timings do not establish a speed advantage.

The listener made zero additional `one` or `all` calls during the 1.2-second idle sample before pairing. No standalone dispatcher ran on this board. The [15B.6 local baseline](../reports/stage-15b-dot-coordinator.md#22-december-2026--15b6-local-baseline) measured 2,700 queries in 15 simulated minutes. This short sample excludes other processes and active lease checks. The matched idle comparison remains in 16.7.

**Provider limits.** The same six-request, 60-second, 1 GiB cancellation and 1.5 GiB forced shutdown limits applied. OpenCode 2.6.7 with MiniMax M3.1 Flash at Medium finished in 7.511 seconds. Summed resident memory peaked at 573,408 KiB over 40 samples. All three processes exited. The parent checked subscription quota at startup and before each of two sends. Both streams ended cleanly. The board reserved 19,718 input bytes and an 8,192 output-token ceiling. No metered fallback or retry. Across six live boards eight exchanges had confirmed responses. The [earlier uncertain exchange](#166-live-project) remains potentially consumed.

**Return to local operation.** No open decisions, active grants, routes, runners or leases remained. SQLite integrity and foreign keys passed. The restored catalog exposed one marker and zero events. ChatGPT fetched the single tool and confirmed the refresh. The dedicated client and private socket stopped by 21:47:01 UTC. The Director removed the temporary boards and project copy after verification. `pnpm run verify` confirmed the existing Stage 14 pin `12f8e8f77329` in memory. All 30 focused tests passed after shutdown, including packaged cloud-off assignment, reply and reminder delivery. The full `pnpm check` passed 381 tests with zero skips on build `b100d7d7179c`, source prefix `cf0aaed4e485` and schema 16. Biome flagged the existing pnpm store symlink and template style suggestion. A large board fixture triggered the Skybridge size warning.

### 16.7 offline delivery probes

**22 December 2026 · Both gaps reproduced at `fdcb5b8`.** The [replay](../../scripts/dot-delivery-probe.mjs) exercises the current Store, request grant, hosted review route, recovery timer and Desktop reservation code. Scripted identities and recording senders replace chats, subscriptions and queues. No dispatcher loop ran. The next three sections record the original experiments at the baseline. The linked scripts now exercise the [implementation](#167-first-implementation) and assert the new outcomes.

**Blocked Desktop Worker.** A prepared workspace assignment was queued and claimed. The Worker posted a question. In the two-Worker cases separate connections committed the blocker and a cited completion at the same simulated timestamp, in both possible orders, before the first publication. The second Worker was a scripted text assignment. The reviewer had a current pairing, proof, queue and reference.

| First publication | Items leased | Items Buddy could read | Blocker after review |
| --- | ---: | --- | --- |
| Blocker alone | 0 | None | `pending`, zero tries |
| Blocker then report | 2 | Report only | `awaiting_ack`, one try |
| Report then blocker | 2 | Report only | `awaiting_ack`, one try |
| Blocker then report, decision delayed through the first retry | 2 | Report only | `awaiting_ack`, two tries |

The [hosted reader and notice](../../src/dot-requests.ts) select current completions. The [reservation](../../src/dispatcher.ts) groups due inbox items for the reviewer. One report therefore spent a try on a question the paired reviewer could neither read nor answer. The hosted report decision rejected the blocker ID. After acceptance the blocker remained unread. Its SQL deadline was still present, but the [recovery route](../../scripts/dot-recovery.mjs) returned no next review and scheduled only expiry. Local inspection said `inspect inbox`.

Duplicate publication and a check at 119,999 ms produced no extra wake. With the decision delayed, Events sent one new occurrence at 120,000 ms. The candidate refused Desktop reminders initially and at the retry boundary. As a separate positive control, a scripted reviewer used the local Store. Acknowledgment alone produced no prompt. One answer produced one fixed reply prompt, even after a repeat check. Claim and reply acknowledgment left two generation-one receipts at `received`. Buddy had no such answer operation.

**Silent independent writer.** The test set a five-second observation window after child exit. Require a wake or a fresh hold identifying the committed report. The old warning cannot satisfy this check. On a new WAL board the listener ran at startup and at simulated second 30, reported `inspect missing report` and armed only grant expiry. At second 35 an independent Node process called `Store.finish` and killed itself with SIGKILL immediately after commit. No application signal, subsequent writer or exit-triggered reconciliation. A control died inside the transaction. The parent watched the containing directory, counted filenames and optionally forwarded WAL hints to the existing `followReview.signal()`. Board time was controlled. The five seconds and notification delays used a real clock.

| Condition | Observed result |
| --- | --- |
| Commit, ignore filesystem hint | At the bound the listener still reported a missing report. SQLite held one pending completion with zero tries. Two explicit signals after measurement yielded one wake and one readable report. |
| Kill before commit | No report, no send. The attempt remained running even after reconciliation. |
| Commit, forward WAL hints, three fresh boards | Each saw one WAL notification, zero main database notifications and one extra reconciliation. The final replay produced one wake per board at 12, 9 and 13 ms after observed exit, with a 120-second retry armed. Duplicate signals produced no additional send. |
| Commit, suppress hints through grant expiry | No new inspection until simulated second 900, 865 seconds after commit. The trusted inspection then included the pending message and returned `pair`. No wake, no further timer, old access rejected. |

**Recommendation.** Use one scoped definition of actionable mail for the hosted notice, read, reservation and deadline. Include current authorized Desktop blockers. Derive the recipient from the blocker and current attempt. In one transaction validate the paired grant, record one answer and acknowledge that blocker. Reject stale or conflicting replies. Preserve the separately authorized Worker prompt and its independent receipt. Keep the Events reservation through outages.

Try a filtered directory watch in the existing process as a hint alongside explicit post-commit signals. Reconcile from SQLite after startup, reconnect and relevant hints. Retain the existing lease and retry deadlines. For a hard bound, arm a single independent deadline for outstanding work before a writer can disappear. At that deadline reconcile or expose a specific hold, without repeating idle scans. The five-second window was an experimental criterion. File notifications alone did not prove a bound. Test lost hints, WAL replacement, unrelated writes and an early hint before commit before relying on this design. Keep the dispatcher until both packaged routes pass.

**Reproduction and limits.** With prepared dependencies and a current build, run `node scripts/dot-delivery-probe.mjs` from the root. Read the `watch` counts and timing for the host under test. The script permits an observed miss and rejects duplicates. On this Mac the checkout lacked dependencies and build outputs. A temporary in-memory loader transpiled this checkout with cached TypeScript 6.0.3 and loaded cached Zod 4.6.7. Node 26.7.0, SQLite 3.53.4, schema 16. All ten disposable boards in the final replay passed integrity and foreign-key checks and were removed. Six focused controls passed in [Desktop delivery](../../test/desktop-delivery.test.mjs) and [reviewer reminders](../../test/reviewer-reminders.test.mjs). Biome checked the replay. No dependency installation, full build, `pnpm check`, packaged test, live participant, external call or release change. The matched idle measurement remains open.

### 16.7 bounded recovery experiment

**22 December 2026 · A deadline bounds the wait for a known attempt. A later silent commit can still be missed.** The [offline replay](../../scripts/dot-deadline-probe.mjs) added one candidate time to the existing [recovery timer](../../scripts/dot-recovery.mjs) in the fixture only. It used the persisted claim time plus 60 simulated seconds. This choice placed the cutoff after the original 30-second inspection and the prior 35-second writer crash. It is an experimental value. No production timeout was chosen.

**Method.** Each of 16 disposable boards had one scripted, claimed Worker and one paired reviewer with a recording sender. The listener checked at startup and second 30. Unless specified, an independent process committed at second 35 and killed itself before signaling. Exit never woke the listener. The existing timer selected the earliest applicable deadline. A still-running attempt at the cutoff produced a local inspection hold with its attempt ID. This fixture hold neither stops a writer nor changes SQLite authority. Board time was simulated. SQLite transactions, child exits and WAL recreation were real.

| Case | Observed result |
| --- | --- |
| Lost notification, missing directory, synchronous or asynchronous `EMFILE` | Each silent report received one wake at second 60, 25 seconds after commit. The missing directory threw `ENOENT`. Both forms of `EMFILE` were injected for repeatability. The separate sandbox probe also observed real `EMFILE` **after** `fs.watch` returned. |
| Hint during an open write transaction | A second connection saw no report and sent nothing. Commit without a later hint led to one wake at 60. Rollback produced a hold and zero sends. |
| WAL replacement | Kept a directory watch while all database connections closed. SQLite removed the WAL and recreated it on reopen. Fresh pairing rejected old access. Each run saw one WAL hint during the writer window. Forwarding it woke the reviewer at simulated second 35. Suppressing it recovered at 60. Reopening did not reset the claim time. |
| Eight simultaneous hints | The first run exposed a stale timer. Eight checks scheduled second 65 from the in-flight 30-second lease, although SQLite recorded a retry at 155. The early check corrected the timer without spending another try. Allowing one check at a time and retaining one pending signal reduced eight checks to two and scheduled 155 directly. Both runs sent once. |
| Other mail and progress | A different recipient's message spent zero tries. A progress update at 59.999 seconds did not extend the bound. A silent completion at 59.999 was visible at 60. |
| No report, late report and transaction spanning the deadline | At second 60 the listener identified the outstanding attempt. A silent commit at 60.001 stayed pending until the test explicitly reconciled at 899.999, just before grant expiry. An early hint at 59.999 followed by a commit at 60.001 behaved identically. The hold still described the attempt, without identifying the new report. Explicit reconciliation delivered each once. |

**Idle cost and limits.** All 14 cases with committed reports ended with a single recorded wake, one delivery try, one child acceptance and owner acceptance. After each settlement, the running listener had no timer. Advancing 15 simulated minutes added zero reconciliation calls and zero SQLite statement preparations on the listener connection. Holds also stayed quiet through the millisecond before grant expiry. This measures the fixture. It excludes unrelated process traffic, multiple outstanding attempts, real host suspension and the packaged all-process idle comparison. The 25-second fallback misses the earlier five-second observation target.

**Recommendation.** Keep explicit post-commit signals and the existing single timer. Use an agreed absolute work deadline, reconstructed on reconnect, to reconcile or identify an attempt for inspection. Keep lease, retry and permission deadlines independent. Treat directory notifications as optional acceleration. Catch initialization failures and handle asynchronous errors, close a failed watcher, surface degraded operation and combine overlapping hints. Never infer a commit from a file change.

A second arbitrary timeout only moves the last blind spot. For work allowed to continue past a hold, use a known writer completion or reconnect to reconcile before resuming. An independent writer with no reliable final signal can still commit silently after the last check. Keep the existing delivery path for that case until there is a verified bound or a real end to write authority. No recurring idle scan was introduced. **16.7 remains open.**

**Repeat.** On a prepared checkout with a current build, run the first command inside the target sandbox for an isolated startup observation. The second runs the board matrix. Run the [original probe](../../scripts/dot-delivery-probe.mjs) separately for the baseline.

```sh
node scripts/dot-deadline-probe.mjs --watch-only
node scripts/dot-deadline-probe.mjs
```

The original ten-board replay also passed its characterization checks. All disposable boards passed integrity and foreign-key checks and were removed. The same cached TypeScript and Zod setup as the [first probe](#167-offline-delivery-probes) ran directly against `fdcb5b8` with the offline scripts. Both scripts passed Biome and Node syntax checks. No installation, full build, `pnpm check`, production change or live trial.

### 16.7 shared timer and late writers

**22 December 2026 · Reproduced the supervising Director's three cases.** Both scripted Workers claimed at second 0. At 35, A's completion was accepted or left pending, or A posted a blocker. At 45, B committed in a separate Node process and died by SIGKILL before signaling. No watcher ran. The observer withheld exit from the listener. Discovery means B's message first appeared in the listener's saved inspection. A separate SQL read verified the receipt after the observation window. Times are simulated seconds.

| A at B's commit | [Previous deadline](#167-bounded-recovery-experiment) first saw B | Shared timer first saw B | What happened at 60 with the shared timer |
| --- | ---: | ---: | --- |
| Accepted | 60 | 60 | One new wake for B. |
| Awaiting review | 155 | 60 | B was readable, with zero tries. A's outstanding reminder kept the next wake at 155. One retry then covered both. |
| Blocked | Unseen through 899.999 | 60 | One wake for B also charged A's unreadable blocker a try. After B's acceptance, the blocker still required the scripted local reviewer. |

**Why.** The first fixture considered B's cutoff only during `wait` or `inspect missing report`. A changed the reviewer step to `review` or `inspect inbox`. The [shared variant](../../scripts/dot-deadline-probe.mjs) retains the [existing timer](../../scripts/dot-recovery.mjs) and takes the minimum of its existing delay and every future attempt deadline, independent of the reviewer's step while authorized. The fixture adds 60 seconds to the assigned task's update time before claim and to the recorded claim time thereafter. An overdue attempt appears separately and cannot cause an immediate timer loop. The timer never overrides a reminder lease or extends a grant.

**Staggered control.** A started at 0, B at 20. At 60, A entered the overdue list and B's check remained armed for 80. B silently committed at 65 and was found at 80. A's observed late exit at 81 exposed its report without a second wake. Both were accepted once. Leaving B unclaimed instead produced two distinct holds at 60 and 80, with no further checks during the next quiet minute.

**Late writes.** The [team replay](../../scripts/dot-deadline-team.mjs) compared the same post-commit kill at second 300 with and without an observer. A host that already awaited the child reconciled on exit and recorded one wake at 300. Without forwarding exit, the listener saw no report through 899.999. Explicit reconciliation then found it. Killing the child before commit left the overdue attempt with zero sends. Exit established only that it was time to read SQLite.

For an operation the host already owns, reconciling in `finally` found a normal late completion, a committed write followed by a lost response and a transaction opened at 59.999 that committed at 60.001. Each yielded one wake. With the listener stopped during commit, reopening and pairing again found the receipt once and rejected old access. At grant expiry the trusted inspection saw pending mail while the reviewer remained suspended with zero sends.

**Recommendation.** Keep one timer. Include the claim time in the existing child snapshot to avoid the fixture's separate lookups. Preserve the earliest retry, lease, expiry and attempt deadlines. Keep overdue attempts visible alongside review work. Reconcile on operation completion, supervised writer exit and authorized reconnect. Use the actual process that can write. A launcher exiting while a descendant still writes is insufficient. Preserve the [separate blocker fix](#167-offline-delivery-probes).

An unobserved writer can still commit after the final check. No timer calculation distinguishes that silent commit from an unchanged board. Keep the working dispatcher on routes without a reliable observation or an enforced end to writes. Do not add repeated idle checks. This experiment leaves 16.7 open.

**Repeat and limits.** With a current build, run `node scripts/dot-deadline-team.mjs`. The 16 new disposable cases used real SQLite, controlled time and recording senders. All 13 settled cases recorded one acceptance per child and zero additional listener checks or statement preparations during 15 simulated idle minutes each. The other three covered outstanding holds, rollback and expiry. The earlier 10 and 16 cases passed again. All three replays ran against `fdcb5b8` with the [same offline setup](#167-offline-delivery-probes). This tests the fixture alone. Packaged delivery, real chat authority and all-process idle measurements remain open. No new service, dependency, schema or production implementation.

### 16.7 first implementation

**22 December 2026 · Local checks passed before independent review.** The supervising Director independently verified the 42 original cases before implementation. At this checkpoint the candidate was uncommitted on `codex/stage-16-7` over `fdcb5b8`. The release and dispatcher commands were unchanged. No new service, dependency, watcher or schema.

**Recovery.** The [host](../../scripts/dot-recovery.mjs) reads claim times with the existing child snapshot. One timer takes the earliest future deadline among the existing checks and each assigned, running or blocked attempt. The candidate uses 60 seconds from assignment update until claim, then 60 seconds from claim. This is an inspection threshold for testing, with no new execution limit or automatic retry. The host retains overdue IDs independently of its review step. One reconciliation runs at a time. It rechecks after a signal arrives during delivery. The [foreground listener](../../scripts/dot-foreground.mjs) reconciles after tool and subscription calls even on error. The [mixed trial](../../scripts/dot-project.mjs) signals after cloud approval and when Worker calls settle. Its existing local success and failure handling remains in place.

| B silently completed at 45 seconds | Discovered by candidate | Reminder behavior |
| --- | ---: | --- |
| A accepted | 60 | One new wake for B. |
| A awaiting review | 60 | B was readable with zero tries. A's reminder delayed the combined wake until 155. |
| A blocked on managed Desktop | 60 | The question woke the reviewer at 35. Its retry covered B at 155. The question remained answerable after accepting B. |
| A blocked on text assignment | 60 | B woke the reviewer at 60. A's question stayed outside the grant with zero tries. |

**One question, one answer.** The [request board](../../src/dot-requests.ts) restricts questions to the current objective, reviewer, blocked attempt, managed workspace and received Desktop assignment. The hosted notice, read, timer and [reservation](../../src/dispatcher.ts) use the same eligible IDs. Both commit orders gave one wake for two visible items. Deciding the report left a valid retry for the question. A check at 60 did not consume a reminder try. The ordinary Desktop reminder path still refused the Events reviewer.

The [private tool](../../src/dot-events.ts) accepts a blocker ID and answer under the current session, proof, queue and reference. One write transaction derives the recipient, posts the reply and acknowledges the question with the reply ID in the note. A matching replay while still blocked returns the same ID. The [regressions](../../test/dot-blockers.test.mjs) counted stored rows on a second connection, including acknowledged answers. Overlap during queueing, Worker acknowledgment, a lost response and fresh pairing each left one answer. A forced acknowledgment failure left zero replies and the original question. Wrong credentials, stale attempts, a plain acknowledgment, conflicting text and a matching note on an unrelated assignment failed.

**Delivery permission.** The default answer writes only to the board. A trusted host can separately authorize one fixed reply prompt for one Worker and attempt during the foreground grant. [Desktop delivery](../../src/desktop-delivery.ts) checks the exact unread reply before reserving. It skips older mail and other Workers. A simulated queue failure left one uncertain receipt across repeated calls. The [packaged listener test](../../test/dot-installed.test.mjs) used a temporary pin, verified loopback subscription and a recording executable alone on PATH. Two calls produced one stored reply and one fixed prompt. Claim and Worker acknowledgment left two generation-one receipts at `received`. The existing packaged cloud-off dispatcher test also passed.

**Verification.** Node 26.7.0 and pnpm 11.25.0. Prepared the existing lockfile offline with no downloads. `pnpm check` passed lint, formatting, TypeScript, build and all 396 tests with zero skips. Build `32748442b728`, source prefix `7a807f619024`, schema 16. Biome reported an existing template suggestion and Skybridge warned about the large board fixture. The normal app and Worker catalogs are unchanged. To repeat the additional disposable cases after the build, run these commands from this checkout.

```sh
node scripts/dot-delivery-probe.mjs
node scripts/dot-deadline-probe.mjs
node scripts/dot-deadline-team.mjs
```

All 10 + 16 + 16 cases passed against the candidate using controlled time, real SQLite and recording senders. The scripts include expected misses. Missing notifications, early hints, both injected forms of `EMFILE` and a lost WAL replacement hint recovered the committed report at 60. Eight concurrent signals produced two reconciliations and one wake with the retry at 155. Staggered attempts kept checks at 60 and 80. The listener prepared zero SQL statements during measured quiet intervals, including 15 simulated minutes after settlement. The packaged all-process comparison remains open.

**Remaining boundary.** A killed independent writer that silently committed at 300 stayed unseen through 899.999. The same exit forwarded by the harness produced one wake at 300. A launcher exit cannot guarantee that its descendants have stopped writing. Preserve the local dispatcher paths and require an observed completion, a signal or authorized reconnect for late hosted writes. The candidate adds no general process supervisor. Verify the actual writers on each route before considering removal. No live chat, provider, production board, deployment, commit or integration.

### 16.7 independent review fixes

**22 December 2026 · Both fixes passed independent review.** Four of five supplied tests failed on `32748442b728`. Reports committed between publication and inspection at seconds 30 and 60 and a blocker at 60 remained pending with zero tries until the next scheduled check at grant expiry. A blocker at 30 passed only because the attempt still had its 60-second check. The remaining failure exposed both blocker IDs when one Worker resumed and blocked again.

- **Missed delivery.** The [shared timer](../../scripts/dot-recovery.mjs) previously discarded a delivery deadline at or before the inspection time. It now schedules that eligible mail on the next timer turn with a 1 ms delay. The normal publication path still checks authority, leases and retry limits. Each controlled race produced one wake and one try, then `awaiting_ack`. The tests counted no reads in the following quiet second.
- **Superseded question.** The [hosted query](../../src/dot-requests.ts) selects the newest blocker ID for the current attempt before checking acknowledgment or replay. The earlier question stays in local history and cannot take a reminder lease or consume the reply prompt. Identical questions with identical timestamps remained distinct. Answering the new one twice left one stored answer and one prompt tied to that answer. The old ID still failed after the new answer.

**Verification.** All five [permanent regressions](../../test/dot-blockers.test.mjs) failed before the fixes and passed afterward. They commit on a separate SQLite connection immediately after an empty publication, without another signal, and check delivery on the next turn. The supplied five loopback tests passed against the rebuild. `pnpm check` passed all 401 tests with zero skips on build `eb6f6278d80c`, source prefix `3bf5c4e8554a`, schema 16. All 42 [offline cases](#167-first-implementation) passed again, including the known miss for an unobserved writer committing after the last inspection. Keep both dispatchers. No live trial, commit or integration.

### 16.7 recovery after resumption

**22 December 2026 · Ready for independent review.** Two of five supplied resume tests failed on `eb6f6278d80c`. The [host](../../scripts/dot-recovery.mjs) still counted an older unanswered blocker as an inbox hold after the current blocker was answered. When the Worker resumed at second 70, the next check moved to grant expiry at 900. A silent completion at 80 remained pending with zero tries at 100.001. With a final signal, delivery succeeded but acceptance left the host at `inspect inbox`.

The correction changes only the recovery inbox query. A later blocker on the same attempt from the same sender to the same recipient supersedes the old one, even when the newer question has been acknowledged. The [permanent regression](../../test/dot-blockers.test.mjs) failed before the correction. It now observes `wait` at 70, no listener reads from 80 through 99.999 and one wake with one delivery try at 100. Acceptance yields `submit`. Ordinary mail still yields `inspect inbox`. The original message and delivery rows compare equal before and after, and the old answer request is refused.

**Verification.** Build `abc49abade5e`, source prefix `08b76014a036`, schema 16. All five supplied resume cases and the five earlier independent regressions passed against the rebuilt checkout. `pnpm check` passed all 402 tests with zero skips. The [42 offline cases](#167-first-implementation) passed again. The missed callback check still needs observed activity to arm it. A silent commit after the last check remains outside the guarantee. Both dispatchers remain in place.

### 16.7 independent checkpoint

**22 December 2026 UTC · Passed offline.** The supervising Director rebuilt the uncommitted candidate over `fdcb5b8` in a disposable clone, including the three new probes and the new blocker tests. All 307 input files matched. Source prefix `08b76014a036`, build `abc49abade5e`, schema 16. All 402 tests passed with zero skips. All 42 [additional cases](#167-first-implementation) matched their expected outcomes, including the known miss. Both independent suites passed three consecutive times, ten cases per run.

The host scheduled the 30-second recovery check after resumption at second 70. A separate writer committed at 80 and exited without signaling. One wake at 100 led to one acceptance and the host step `submit`. Four further two-Worker checks combined repeated questions with a sibling's managed blocker, ordinary message, unmanaged blocker or completed report. Only authorized messages spent a reminder try. Genuine local mail still required inspection. Across fresh pairing and replay, each case preserved both older rows and produced one stored answer and one authorized prompt.

**Limit.** The [mixed host](../../scripts/dot-project.mjs) observes its cloud calls and the guarded local run. A queued Desktop prompt does not establish the end of writes by a [separate MCP server](../../src/server.ts), ACP child or independent gateway. A silent commit at 300 after the last inspection still went unseen through 899.999. An observed exit recovered it at 300. Keep both dispatchers available until local delivery, cross-process recovery and the packaged comparison pass.

### 16.7 interrupted mixed review

**22 December 2026 UTC · Passed on one disposable board.** The [mixed host](../../scripts/dot-project.mjs) ran from `9e90a40` on `codex/stage-16-7`, build `abc49abade5e`, schema 16. Neither `dispatch` nor `dispatch-team` ran on this board. Buddy reviewed the [same public question](#166-verified-mixed-project) about Desktop delivery at `3e79799`. The existing cloud task checked its checkout, registered and claimed attempt 2. Its claim started local attempt 3. The Director never registered.

**How to reproduce the interruption.** Use one paired watch. Have Buddy read the first review event and end its turn without deciding. Keep the watch active. Leave the native cloud completion callback free to return its receipt only. Compare the pending messages and delivery tries from a separate read-only connection before and after the scheduled retry. Require the second review event to prompt a fresh read before any decision. The [offline rehearsal](../../test/dot-recovery.test.mjs) covered bounded retries. Three additional disposable checks exercised this sequence with scripted responses, watch loss before claim and a cutoff with an unconfirmed send.

| UTC | Observation |
| --- | --- |
| 23:13:14.446 | The start event succeeded. Buddy first read the board 12.868 seconds later. |
| 23:14:46.976 | The first review event succeeded. Buddy read local report 1 at 23:14:55.101, confirmed the pause and ended the turn. |
| 23:15:07.506 | Cloud report 2 arrived. Both decisions stayed open. Report 1 awaited acknowledgment with one try. Report 2 remained pending with zero tries. |
| 23:16:47.695 | One retry reached Buddy after 120.719 seconds. Delivery tries became two and one respectively. Buddy read both reports 8.228 seconds later. |
| 23:16:59–23:17:03 | Buddy accepted each report once. The first decision followed the retry by 11.763 seconds. |
| 23:17:11–23:17:33 | Buddy submitted comparison 3 and unsubscribed. After independent verification, owner acceptance returned `done` with reports 1 and 2. |

**Independent review.** The Director matched all 1,498 numbered lines from the six cloud reads to the pinned Git files and checked the five guide and sixteen source and test citations. The comparison preserved all 21 in order. All 22 published delivery tests and two recording-sender checks passed. Buddy recommended keeping receipt checks and deciding only outstanding message IDs. The published Desktop sender could take a hosted retry at 120 seconds. The candidate refused both attempts to use Desktop for that reviewer. Keep one reminder sender per reviewer.

**Work and cost.** Two setup messages, two public challenge checks and one watch preceded the job. Buddy reported three native callbacks. The existing task took three turns with no correction. One OpenCode 2.6.7 turn with MiniMax M3.1 Flash at Medium used two of six requests, with a quota check at startup and before each send. Both streams ended cleanly in an 11.491-second run. Peak summed resident memory was 573,792 KiB. All three processes exited. No metered fallback, manual relays, mid-job commands, additional approvals or Desktop sends. From the start of the objective attempt, integration took 237.854 seconds and owner acceptance took 259.464 seconds, including the deliberate pause.

**Cleanup and limits.** All three attempts had one claim and one acceptance each. No unresolved mail, leases, active grants or approved cloud routes remained. SQLite integrity and foreign keys passed. ChatGPT fetched one marker tool after restoration to zero events. The dedicated tunnel and private socket stopped by 23:18:00 UTC. `pnpm run verify` confirmed the existing Stage 14 pin `12f8e8f77329` in memory. All 57 focused tests passed after shutdown, including [packaged cloud-off delivery](../../test/dot-installed.test.mjs). The idle sample showed zero additional listener reads in 1.2 seconds. The 15-minute comparison, live Desktop Workers under Buddy and [unobserved late commits](#167-shared-timer-and-late-writers) remain open. The listener stayed running throughout the pause.

### 16.7 local Desktop delivery

**22 December 2026 UTC · Offline rehearsal on local `main` over `fd8b145`.** On the baseline, a successful MCP assignment created the workspace and left the recorder empty. A second connection confirmed the reservation was missing. Explicitly checking twice with the existing sender produced one assignment. The [new test](../../test/desktop-commit.test.mjs) first failed on that missing automatic prompt.

**Change.** An opted-in [stdio server](../../src/server.ts) now calls the [delivery rehearsal](../../src/desktop-trial.ts) after a successful write. The launcher shares one fixed board, reviewer, Worker list, mode, last pre-run attempt ID and expiry across participating processes. Only the first newer attempt per named Worker qualifies. A connection can close and reopen without selecting a replacement. The rehearsal shares [team validation and Worker receipts](../../src/desktop-delivery.ts) with the dispatcher. Research needs both operator selection and an explicitly marked attempt. A managed reply also needs the selected Worker and exact unread answer.

| Check | Observed result |
| --- | --- |
| Committed workspace assignment and forced rollback | One assignment on success, zero attempts and zero invocations on rollback. The recorder opened its own SQLite write transaction and saw the committed send reservation. |
| Separate local reviewer and Worker processes | Preparing twice produced one assignment. A blocker and final report each produced one reminder. Acknowledging the question alone sent nothing. Two answers produced one approved reply prompt. |
| Workspace-free research | One read-only assignment, two reviewer reminders, zero workspaces and zero reply prompts. No prompt for an unlisted Worker or a replacement after reconnect. |
| Concurrent report signals on two connections | One immediate reminder. The next one waited 30 simulated seconds after the first decision, or 120 seconds if no decision arrived. Unrelated mail retained zero tries. |
| Lost queue response, stop and expiry | The Worker send stayed uncertain at generation one across repeated signals. Claim settled it. Expiry during reservation prevented a send. A stopped or expired reviewer route spent no tries on busy mail. |
| Separate [packaged Worker and simulated Buddy](../../test/dot-installed.test.mjs) | One explicit assignment and one reply to the Worker. The signed loopback receiver got one blocker event and one report event after verification. Replaying the answer and signaling the report twice produced no duplicates. The hosted reviewer rejected Desktop reminders. |

**Reproduce.** Run `pnpm run build` then `node --test test/desktop-commit.test.mjs test/dot-installed.test.mjs`. The disposable fixture supplies the test flag and restricts the child’s executable search path to the recorder directory. The packaged listener uses loopback. Normal stdio, the HTTP preview and the selected project release stay passive.

**Verification.** Build `e0633507245f`, source prefix `162dfd097181`, schema 16. The first `pnpm check` passed 409 of 411 tests. An ACP fixture lost its Worker lease and a cloud catalog subprocess timed out. Both passed alone and the unchanged full rerun passed 411 with zero skips. All [42 delivery and deadline cases](#167-first-implementation) matched their expected outcomes, including the known silent-writer miss. The HTTP preview returned 30 tools and both views without creating a board file. In-memory `pnpm run verify` confirmed the Stage 14 pin, 30 tools, 12 dedicated Worker tools and both local seven-tool cloud catalogs.

**Limit.** A participating writer can schedule a one-shot retry for outstanding mail. Another connection may already have armed a deadline when the reviewer acknowledges it. After letting that deadline pass, the two connections prepared zero further SQL statements through simulated expiry. The hosted test used an explicit host signal. Neither check covers a writer that dies after commit and before signaling. The full idle comparison and live Desktop trials remain open. No actual chat, provider, tunnel, hook or launchd job was used.

### 16.7 cross-process recovery

**23 December 2026 UTC · Offline on this Mac, over local `944ed9a`.** At simulated second 300 a separate Node process committed a report and immediately killed itself. The host received no application signal or exit callback. We allowed five real seconds from observed exit for one authorized wake or a fresh hold identifying the report. We watched only the recording senders during that window. The baseline left both reports pending at zero tries. The hosted snapshot still showed the earlier missing-report warning.

**Change.** The existing reviewer process [observes SQLite's write-ahead log](../../src/board-changes.ts) before inspecting the board. A file change triggers a short check for a committed change on another connection. The observer briefly takes the SQLite write lock without waiting, checks `data_version` and releases the lock before invoking the existing delivery logic. Contention triggers bounded retries for that hint. The local reviewer also includes assignment and claim checks on its existing timer. Neither route gains authority to send a Worker prompt.

| Check | Result |
| --- | --- |
| Kill immediately after commit, twice per route | From observed exit to the recording sender, the local reminders took 6 and 9 ms. The hosted events took 9 and 8 ms. Each report spent one try. Both routes stayed quiet for the rest of each five-second window. |
| Kill before commit | Both recorders stayed empty for five seconds. Neither board had a delivery row. |
| Open writer, early hint, rollback | A [packaged Worker](../../test/dot-installed.test.mjs) stayed open after completing a blocked assignment. The paired listener delivered the report without a host signal. A separate single hint while the write lock was held recovered a later commit and ignored a rollback. |
| Restart and replay | [Desktop reconnection](../../test/desktop-commit.test.mjs) recovered a report left during downtime. SQLite recreated its WAL on [hosted restart](../../test/board-changes.test.mjs). Fresh pairing rejected old access. Eight repeated signals spent no extra try. An unanswered report retried at 120 seconds and acknowledgment ended retries. |
| Crash after the recorder received a prompt | The Worker receipt stayed at generation one in `sending` until claim. The reviewer reminder retained its 30-second lease, then retried once. The decision prevented further reminders. |
| Contention and watch failure | A 10 ms timer ran at 10 ms while the writer held the lock until 152 ms. Reconciliation saw the commit at 254 ms and restored the original busy timeout. A persistent lock exhausted retries within five seconds. A failed watch surfaces on local stderr or in hosted health. |

**What the repetitions caught.** On this Mac an in-place WAL update after checkpoint appeared as `rename`. Treating it as file replacement lost a packaged report on the third repeat. The observer now checks device and inode. All four checkpoint modes passed. A write during watch startup could also go unnoticed through the first immediate callback. One check after a full event loop turn covered all 12 startup timings. Eight sensitive cases then passed five consecutive runs. The [engineering finding](../findings.md#mcp-events-replay) includes the clock and lock controls.

**Five-minute repeat.** Both boards stayed open for 300 real seconds before starting the writers. The local reviewer used real timers. The hosted fixture advanced its board clock at the corresponding checkpoints. From second 60.5 to 300, neither reviewer prepared another SQL statement. The local recorder received one reminder 9 ms after observed exit and the hosted recorder received one event after 8 ms. Each receipt showed one try. This sample covers two reviewer connections only. The [packaged comparison](#167-packaged-comparison) extends this to all six processes.

**Reproduce.** Run `pnpm run build` and `node --test test/board-changes.test.mjs test/desktop-commit.test.mjs test/dot-installed.test.mjs`. The tests need local file notifications, disposable child processes and loopback. The millisecond samples above describe two instrumented comparisons on this Mac. The permanent tests use a five-second bound.

**Verification.** Build `4da332b378c8`, source prefix `eb1e08222550`, schema 16. All 121 focused tests and all 421 tests in `pnpm check` passed. The 42 original delivery and deadline probes reproduced their expected outcomes. The preview returned 30 tools and both views without creating a board file. In-memory `pnpm run verify` confirmed 30 tools, 12 dedicated Desktop Worker tools and both local seven-tool cloud catalogs. Native `get_server_info` confirmed the installed, loaded and configured Stage 14 build `12f8e8f77329`. No remote check, real queue, chat, provider or deployment.

**Limit.** The file notification is a hint. Losing every hint and every application signal after the last deadline can still leave a report waiting for a reconnect. The earlier probes keep this negative control. Before removing any supported route, measure the full idle window, test real Desktop delivery on each route, and rehearse recovery when observation is unavailable. Keep one sender per reviewer.

### 16.7 packaged comparison

**23 December 2026 UTC · Build `e7dd614edbc4`, schema 16.** The local operator issued one 15-minute [delivery grant](../../src/desktop-grant.ts) for a specific board, build, reviewer, two Workers and one possible reply. The reviewer kept its ordinary packaged stdio connection open. The hosted fixture kept one packaged [review listener](../../scripts/dot-foreground.mjs) open. Each used two separate packaged Worker connections. The hosting fixture supplied identity, pairing and a signed loopback receiver. No production pin, board or launchd job changed.

**Idle measurement.** After startup and subscription verification, a temporary Node preload counted SQLite statement preparations, executions and calls to `get`, `all`, `run` and `iterate` in those six processes for 15 minutes. Both Worker pairs were idle. No message arrived and neither queue recorder ran.

| Route | Periodic delivery reads | Other idle work |
| --- | ---: | --- |
| [15B.6 foreground loop](../reports/stage-15b-dot-coordinator.md#22-december-2026--15b6-local-baseline), two Workers and one reviewer | 2,700 | Earlier simulated window, 450 intervals per participant |
| Packaged Desktop with cloud off | 0 | Zero SQLite calls across all three processes |
| Packaged hosted review | 0 | Zero Worker calls. The listener executed 16 reads near 30 seconds and 20 at grant expiry. Both checks were tied to known deadlines. |

The old count measures logical read operations, while the new instrumentation counts actual SQLite calls. Compare the presence of periodic work. This experiment gives no general speedup or cost estimate.

**Rollback rehearsal.** A launchd stand-in started the actual Stage 14 CLI against a temporary board and a recording queue. Stop the old sender and wait for process exit before switching the disposable pin. Enable inbox delivery on the candidate and register the reviewer. To roll back, revoke delivery and close the connection before selecting Stage 14 and restarting its CLI. The three reports each received one reminder, one try and one acknowledgment. Pending mail survived both transitions. No two senders ran together. The operator's real launchd configuration stayed untouched.

**Checks.** All 423 tests passed. An early test acknowledged a blocker while a different process was still recording the reminder. It now waits for observed delivery before acknowledging. The private-host test uses bounded shutdown and verifies assignment binding, session checks and rejected callbacks. The offline exchange delivered one assignment and one approved reply through the packaged listener, verified two signed events, accepted one result and restored the marker.

### 16.7 live Desktop delivery

**23 December 2026 UTC.** Four new local Desktop chats used two disposable boards and synthetic files. A private socket forwarded MCP calls to a persistent packaged stdio connection per thread. Each temporary install verified build `e7dd614edbc4`. The package used the real `codex queue` transport. The Director handled setup and independently checked the sealed patches, actual files and unchanged input bytes, including the other row in A's input that the local reviewer could not fully check.

| Observation | Local reviewer, cloud off | Buddy as sole reviewer |
| --- | --- | --- |
| Setup | Three chat setups and one reviewer brief. After registration the operator issued a grant. The reviewer registered again, preflighted the files and assigned both Workers. | A synthetic owner prepared one child assignment. Three setup messages included a clarification when Buddy first reported failure, then returned the matching public challenge. One private watch covered four tools and one event. |
| Assignment | Worker turns began about 6.6 and 2.0 seconds after the queue confirmations. | After an intentional ten-second pause the host requested the approved assignment. The Worker started about five seconds after queue confirmation. |
| Blocker | The reviewer woke after about 6.3 seconds. One reply prompt started a Worker turn about 4.2 seconds after queue confirmation. | Buddy read the blocker after 16.4 seconds and answered once after 18.9 seconds. |
| Result | Accepted `7 + 19 + 23 = 49` and `11 + 14 + 6 = 31` once each. Three reminders each spent one try. One reached an already empty inbox. | Buddy read the report after 16.5 seconds and accepted 49 once after 20.0 seconds. Each of the two event turns spent one try. No Desktop reviewer woke. |

**Zero manual relays after setup.** All three assignments and both replies showed generation one and a received state. The three reports had one decision each. A separate user request to inspect the local board was observational. The temporary client exposed `get_board` only for this purpose. This trial did not test an embedded board, apply results to a source checkout or integrate the hosted parent objective. Only its child report was in scope. No cloud Worker or external model provider participated in this comparison.

**Cleanup.** Buddy disabled the watch. The operator revoked the request and removed the local grant. The original marker-only catalog was restored, refreshed and verified by a matching marker. The test tunnel and IPC clients stopped. Both boards passed integrity and foreign key checks.

### 16.7 removal and verification

**Candidate `7937c70b4f49` · Source prefix `9aeae0782c6c` · Schema 16.** The working tree on `944ed9a` removes the `dispatch` and `dispatch-team` loops and the launchd controller. [Board selection](../../src/board-path.ts) now stands alone. The [shared delivery code](../../src/dispatcher.ts) retains leases and the one-shot queue transport. Operators retain `desktop-receipts`, `retry-desktop` and [explicit grants and revocation](../operator.md#managed-desktop-delivery).

- All 123 focused tests and all 423 tests in `pnpm check` passed after removal. The [Desktop tests](../../test/desktop-commit.test.mjs) and [installed listener tests](../../test/dot-installed.test.mjs) used recording senders and a signed loopback receiver. The live chats ran before deletion with the old paths stopped. Repeating rollback on the final build gave three decisions, no duplicate and no sender overlap.
- Preview registration stayed passive. Research assignment checks passed. The preview built 30 tools and both views without creating a board file. In-memory `pnpm run verify` checked the selected release's 30 tools, 12 dedicated Worker tools and both seven-tool cloud catalogs locally. Native `get_server_info` confirmed loaded, on-disk and configured Stage 14 build `12f8e8f77329`.
- The full [15-minute measurement](#167-packaged-comparison) covers the live comparison build. We stopped an optional repeat on the final build after 271 seconds to finish the stage. Only the hosted 30-second check had run, with 16 reads. The partial repeat adds no second full-window result.

## Outcome and lessons

**Stage 16 passed in development.** The mixed project, interrupted review and both Desktop routes completed without manual relays after setup. Existing connections can deliver approved prompts and recover pending decisions. SQLite receipts still govern retries. Losing every change signal after the last deadline can delay a late report until reconnect. Reopen the reviewer or signal the listener and inspect receipts before retrying.

Hosted review still requires an online Mac, a trusted foreground host and temporary pairing. Overnight operation and account-level authentication remain unverified. Keep the earlier uncertain MiniMax send on hold.

## Project rollout

**23 December 2026 UTC.** GitHub `main` received `03b5802`. The clean commit reproduced build `7937c70b4f49` and passed all 423 tests. The project switched from `12f8e8f77329` to this build with its workspace root preserved. There were no active reminder jobs, senders or delivery grants. Cloud and automatic delivery remain off.

**Board safety.** Both builds use schema 16. No migration ran. A private SQLite online backup, previous configuration and pin are beside the board. Before and after activation, all 84 records across 22 tables matched the backup. Both CLIs produced matching summaries and full views for all four reviewers on copies, excluding timestamps and runtime metadata. Integrity and foreign key checks passed.

**Desktop.** In-memory verification passed for 30 tools, both offline views, 12 dedicated Worker tools and two local seven-tool cloud catalogs. A fresh Desktop chat called only native `get_server_info`. Its loaded, disk and configured builds all matched `7937c70b4f49` with `reloadRequired: false`. The existing Director chat initially retained Stage 14. Reconnect older chats and check again before using the new delivery commands. The rollout opened no live grant or remote connection.

**Rollback.** Follow the [sender shutdown procedure](../operator.md#background-reminders-on-macos). With compatible data and separate authorization, select `pnpm run activate 12f8e8f77329`, verify the pin and reconnect before using an older sender from its matching checkout. Preserve later board changes.
