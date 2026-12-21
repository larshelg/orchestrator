---
id: "10"
title: Simplification through self-use
status: completed
owner: director
depends_on: ["9"]
current_phase: null
---

# Stage 10 · Simplification through self-use

**Completed in development.** [Candidate acceptance](#candidate-acceptance) verified zero manual relays and immutable research scope. Two additional reviewer turns were observed. No release activation.

## Objective and scope

Use the installed Coordinator to investigate its own complexity. Make the next project easier to start, review and recover. Keep the Director free to work directly when a team would add overhead.

> Run the same objective with less setup, fewer moving parts or less manual coordination. Preserve the verified result, permissions, independent review and recovery behavior. Show what improved and what became harder.

Start with read-only investigation. The Director stays outside SQLite and records the effort of organizing the challenge. Use one local Coordinator and three local Workers on a disposable development board. Keep the installed release separate from any candidate. No new orchestration infrastructure, permanent development board, cloud or external provider runs, skill installs, live board changes or rollout.

## Acceptance criteria

- Reproduce a recurring cost with a concrete example. Trace what the step protects and count work shifted to the user, Director, Coordinator or Workers.
- Have an independent Worker challenge the strongest finding. Show the evidence for keeping the current design alongside the proposed change.
- Stop for a user decision before implementation. Keeping the existing design is a valid outcome when the evidence supports it. Record that decision and close without a patch if selected.
- For an approved change, compare one reversible patch against the same objective on the baseline. Adopt only if the selected cost falls and independent checks preserve permissions, receipts, outcomes and recovery. Report regressions even when the change saves time. Fewer lines alone prove little.

## Findings and proposed design

[Experiment 12](stage-9-persistent-coordinator.md#live-desktop-results) eliminated the manual objective relay on repeat. An operator still prepared the repository, wrappers, identities, grants and dispatcher. One Worker initially guessed the discovery command and stopped. [Stage 9.9](stage-9-persistent-coordinator.md#phase-99-evidence) delivered two verified changes with zero manual relays after six setup groups per team. Measure setup from the first operator action, including failed attempts.

Use the [installed core](stage-9-persistent-coordinator.md#project-upgrade-and-recovery) with an explicit disposable database and a separate checkout. Check each participant’s connection before registration. Workers wait for assignment. The [standard dispatcher](../../src/desktop-delivery.ts) expects a workspace. For 10.1 we counted authorized manual wake-ups. The 10.3 experiment tests an explicit exception on a disposable board. [Workspace-free delivery](development-pilot.md#experiment-10--live-research-delegation) was a pilot. If delivery is uncertain, inspect the send and claim before retrying.

```mermaid
flowchart TD
    U[User] <--> D[Director]
    D -->|Research objective| C[Development Coordinator]
    C --> A[Worker A · Architecture]
    C --> B[Worker B · Operator experience]
    A -->|Findings| C
    B -->|Findings| C
    C -->|After both reports| V[Worker C · Independent challenge]
    V -->|Counterexamples and checks| C
    C -->|Reviewed evidence| D
    D -->|Recommendation| U
```

Apply the [Director simplicity guidance](../../.agents/skills/coordinator-director/SKILL.md#keep-the-system-simple). A fresh Director can lead from a separate worktree. The [development instance](../future-work/development-instance.md) and [skill comparison](../future-work/agent-engineering-judgment.md) remain separate proposals.

## Decision history

| Date | Decision | Effect | Authority |
| --- | --- | --- | --- |
| 2026-12-21 | Promote the post-Stage 9 challenge into Stage 10. | Use Coordinator itself and measure the cost of doing so. Separate investigation, review and optional implementation. | User requested formalization. Execution awaits approval. |
| 2026-12-21 | Run 10.1 with the current Director. | Investigate Worker selection and delivery across harnesses. Use local Codex for all four chats. | User authorized the Coordinator, three Workers, observation and wake-ups. Read-only investigation only. |
| 2026-12-21 | Select automatic research delivery for 10.3. | Repeat the workspace-free 10.1 objective. The original ms trial uses workspaces and already had zero relays. Retain its delivery regression tests and defer a new code-editing trial. | User chose the research experiment and authorized a fresh local Coordinator, three Workers, automatic assignments and reviewer reminders after scripted checks. No rollout. |
| 2026-12-21 | Implement 10.4. | Bind read-only intent to the attempt, reuse Desktop delivery and keep unmarked assignments unchanged. | User approved the change and a four-chat candidate repeat after scripted checks. No live migration, installation or push. |

## Development checklist

### 10.1 · Independent investigation

- [x] Agree on scope and obtain direct permission for the four local chats, messages and follow-ups. Record the revision, installed build, disposable paths by purpose and permitted operations. Confirm roles use the isolated board and read-only source scope.
- [x] Worker A traces one repeated responsibility across code, tests or dependencies. Identify its callers, protected behavior and the smallest plausible removal. Worker B independently walks the setup, assignment, review and recovery instructions and identifies the costliest recurring operator action. Each cites concrete evidence or reports no worthwhile change.
- [x] The Coordinator reviews both reports before assigning Worker C to reproduce the strongest claim and look for a failure the proposed removal would expose. If neither finds a change, challenge the conclusion that the current workflow is sufficient.
- [x] Return reviewed findings and the Director’s setup log. Count launches, manual steps, relays, elapsed time, failed attempts, review and cleanup. Reconcile receipts, stop temporary processes and account for unfinished activity.

### 10.2 · Director and user decision

- [x] Present the strongest candidate, the case for leaving it alone, the affected safeguard, and a measurable pass condition. Separate observed costs from estimates. Record the user’s decision to stop, revise or authorize one experiment. No implementation follows automatically.

### 10.3 · Automatic research delivery

- [x] Reuse the [research pilot](../../scripts/research-fixture.mjs) and [inbox dispatcher](../../src/dispatcher.ts) on a separate checkout and disposable board. Require a named local team and explicit opt-in on assignment. Bind each grant to the board, reviewer, Worker, task and exact attempt. Keep the default path unchanged.
- [x] Before launch, script the A/B then C sequence. Check that unmarked or incomplete code assignments stay silent. Reject mismatches, stale attempts and duplicate delivery after interruption. Keep uncertain sends on hold. Check ordinary workspace delivery separately.
- [x] Repeat 10.1 with the same baseline, roles and questions. Require three claims, three independently reviewed reports, C assigned after both initial decisions, no unresolved effects and no source changes. Count actual reviewer turns, including early reminders.
- [x] Compare against five manual wake-ups. Target zero without replacing messages with manual grants or moving equivalent work to another role. Count setup, review, failures and cleanup. Record whether to adopt, revise or stop. Product integration and release remain separate decisions.

### 10.4 · Immutable research assignments

- [x] Reproduce the race and deny workspace attachment before, during and after delivery. Reject mixed scope, stale attempts and duplicate sends.
- [x] Check migration from schema 15 on a copy, ordinary delivery and MCP discovery. Run the full suite.
- [x] Repeat the four-chat research objective on a disposable candidate board. Verify claims, review order, interventions and cleanup. Decide whether to recommend adoption.

## Evidence

### 10.1 · 21 December 2026

The Director prepared a detached checkout of `47a0057` under a private temporary directory. Its siblings held the brief, disposable SQLite board and temporary wrapper around [the installed client](../../scripts/call.mjs). The wrapper fixed the database and workspace paths, preserved the calling thread identity and limited the tools for this trial. The owner and Worker connections reported build `541de60a428d`. The board started on schema 15 with no registered sessions. All participants shared one trusted OS account. Read-only source access was an instruction under the shared account.

| Director log · UTC | Observation |
| --- | --- |
| 21:46:39–21:48:18 | Five setup groups by purpose. Prepare checkout and brief, verify release and board, configure client, launch three waiting Workers, launch owner with scope and identities. First timed action was temporary directory creation. Earlier discussion and consent time excluded. A read-only SQLite inspection initially returned error 14. Reopening the disposable board normally confirmed schema 15 and zero sessions. |
| 21:48:18–21:50:40 | Owner created tasks A and B and assigned them separately. Both claimed by 21:48:49 and reported by 21:50:02. The owner reviewed and accepted both before creating C’s task. |
| 21:50:57–21:52:37 | C assigned, claimed at 21:51:13, reported at 21:52:13 and accepted at 21:52:37. From first task creation to final acceptance took 259 s. |
| Through 21:53:01 | Four launches, three Director assignment wake-ups and two owner review wake-ups. No retries, managed sends, unacknowledged messages or extra user relays. Three claims, reports and decisions. Integrity and foreign keys passed. The four chats finished. The checkout was clean. Removed the checkout, board, brief and wrapper. Elapsed time through cleanup was 382 s, including waits. Active operator time was unmeasured. |

The Director sent attempt numbers and review prompts. The Coordinator wrote the assignments, evaluated the evidence and decided what C should challenge. This research run used no managed workspaces. The [dispatcher](../../src/desktop-delivery.ts) skips such assignments. Its five manual wake-ups are a separate cost from the [9.9 implementation runs](stage-9-persistent-coordinator.md#phase-99-evidence), which used worktrees and a dispatcher. No capability comparison across models was performed.

### Director review

**A · Architecture.** [Codex assignment](../../src/store.ts) and [ACP launch](../../src/acp-runs.ts) already share `assignInTransaction`. The [race test](../../test/worker-choice.test.mjs) covers competing allocations. Keep separate send and provider checks. Combining previews for two disjoint files could save one call if both are currently previewed separately. The previous trials did not record that count. A preview reserves nothing. Keep both scoped assignments and their conflict checks.

**B · Operator experience.** Four of the [six setup groups](stage-8-system-review.md#external-objective-repeat) touch team coordination. This classification cannot rank time spent. B proposed a reusable client setup template. [Experiment 12](stage-9-persistent-coordinator.md#live-desktop-results) recorded a discovery mistake that required another pair of chats.

**C · Independent challenge.** The [existing instructions](../../README.md#run-one-project) already give the role commands and discovery spelling. A stale absolute database path can pass the [client check](../../scripts/call.mjs). The [dedicated catalog](../../src/server.ts) was available before assignment, so it could not establish the target or entitlement. A template still needs fresh paths, identities and approval checks.

**10.2 decision.** The user chose to investigate delivery instead of either proposed change. Keep the current selection checks and setup instructions. The Coordinator and Director found no demonstrated savings from either proposed change. If the user selects a template trial instead, compare matched ms runs in both orders. Require fewer active Director setup minutes in both comparisons, no increase in total manual work including template preparation, and all 10.3 checks. No product edits or implementation trials occurred.

### Five manual wake-ups · 21 December 2026

The Director initially attributed all five messages to missing workspaces. Only three were assignment deliveries. The other two were reviewer wake-ups because no [inbox dispatcher](../operator.md#delivery) was running. A reviewer can use the installed `dispatch REVIEWER_ID` loop on the explicit disposable board, with direct permission to queue reminders. No team dispatcher or workspace is needed for that loop.

**Scripted reproduction.** Three fresh boards, synthetic identities and the A/B then C sequence. The matching development build ran [pollDesktop](../../src/desktop-delivery.ts) with a recording sender. The installed `541de60a428d` CLI ran `dispatch REVIEWER_ID --once` at each checkpoint with a recording substitute for Codex. Repeat polls before acknowledgment and after final review produced no extra sends in these short runs. No Desktop chats or live board were used.

| Scenario | Worker prompts recorded | Reviewer reminders recorded | Reports acknowledged |
| --- | ---: | ---: | ---: |
| Standard delivery, review A and B together | 0 | 2 | 3 |
| [Research fixture](../../scripts/research-fixture.mjs) with exact grants, same review timing | 3 | 2 | 3 |
| Standard delivery, acknowledge A before B arrives | 0 | 3 | 3 |

Scripted Workers claimed manually when no prompt was sent. In the fixture, wrong attempt IDs produced no send and repeat polls did not resend. All eight [Desktop](../../test/desktop-delivery.test.mjs) and [research delivery](../../test/research-delivery.test.mjs) tests passed. [Experiment 10](development-pilot.md#experiment-10--live-research-delegation) previously demonstrated real delivery for one narrow catalog question. Neither result establishes automatic authorization for general research.

**Decision to consider.** Try the existing reviewer loop first. Measure Director interventions, actual reviewer turns and total setup through cleanup. A second report can arrive after a first review. A reminder covers the inbox, not a fixed batch. For assignments, missing workspace data can also mean a code checkout is still being prepared. Keep the default skip. Any later trial should bind explicit read-only intent to the board, reviewer, Worker, task and current attempt, preserve existing send receipts and hold uncertain sends. Count the cost of creating those grants. Three hand-entered grants could simply replace three manual prompts. A fixed reminder cannot enforce filesystem isolation.

### Automatic research delivery experiment · 21 December 2026

**Hypothesis.** The Coordinator can opt in during each assignment, so the Director can step away after setup. Use the same read-only objective, detached revision `47a0057`, installed MCP build `541de60a428d` and three local Workers as 10.1. Keep the existing delivery behavior for ordinary tasks. This experiment uses temporary scripts only.

**Reproduction.** In the disposable wrapper around [call.mjs](../../scripts/call.mjs), recognize `readOnlyResearch: true` only on an owner assignment to one of three named local Workers. Reject an explicit effort or workspace. Strip the flag before calling the installed MCP tool. After success, write a one-use grant for that Worker with the exact returned attempt, task, reviewer, board path and mode `read-only-research`. The flag is private to this experiment. The installed tool has no such argument.

Every two seconds one temporary foreground loop reads those grants, calls [poll](../../scripts/research-fixture.mjs) with the approved route and [queueDesktop](../../src/dispatcher.ts), then calls `pollInbox` for the owner. Each send contains a fixed prompt. Workers know how to find the disposable client from their initial instructions. No task text grants authority. A claim settles the send, and reviewer decisions acknowledge reports.

**Scripted gate.** With the installed assignment client and a recording sender, repeat each checkpoint in a new dispatcher process. An ordinary assignment with research language stayed silent. A grant with the wrong task stayed silent. The correct grants produced three assignment sends and two reminders with no duplicates and all three reports acknowledged. Eight tests passed via `node --test test/desktop-delivery.test.mjs test/research-delivery.test.mjs`, including incomplete workspace preparation, a lost queue reply and a replacement attempt.

### Live repeat and decision

**Delivery target met. Adoption withheld.** The four local Desktop chats used the same roles and baseline as 10.1. A traced selection policy, B measured operator handoffs and C challenged automatic research delivery. The owner accepted A and B at 22:05:14 and 22:05:15 UTC before creating C’s task at 22:05:23. The Director observed the run without sending any follow-ups.

| Observed on 21 December 2026 | 10.1 | 10.3 |
| --- | ---: | ---: |
| Initial local chats | 4 | 4 |
| Director assignment / review wake-ups | 3 / 2 | 0 / 0 |
| Automatic assignment / inbox prompts | 0 / 0 | 3 / 2 |
| Worker claims / accepted reports | 3 / 3 | 3 / 3 |
| Coordinator turns including initial setup | 3 | 3 |
| First task creation to final acceptance | 259 s | 210 s |
| First timed setup observation through cleanup | 382 s | 364 s |

The 10.3 clock ran from 22:01:15 to 22:07:19 UTC, including temporary adapter preparation, scripted checks and cleanup. A and B reported 12 seconds apart. One reminder covered both. C’s report triggered the second. Each Worker had one first-generation received receipt and one claim. No retries. All three reports were acknowledged. No open attempts, unacknowledged messages or workspaces remained. Integrity and foreign key checks passed. All chats finished, the dispatcher exited cleanly and the clean detached checkout and disposable data were removed.

**Cost.** The five baseline setup groups remained. The Director also configured the authorized team and started and stopped the foreground dispatcher. The owner added one flag to each of three existing assignments. The client wrote the three grant files automatically. No additional grant commands or Worker turns were needed. The extra client and loop code would need maintenance. Two single runs with different review content and no active-time measurements cannot establish a speed, billing or total effort saving.

**Independent counterexample.** C identified a race. The Coordinator checked the source. The Director reproduced it on a separate synthetic board using the real Store and a recording sender. No scope change occurred on the four-chat board.

1. Assign a task without a workspace. In a transaction call `reserveResearch` with a matching grant. It succeeds.
2. After commit, prepare an isolated directory for the same attempt using `workspaces.prepare`.
3. Call `deliverReserved` and claim that attempt in the simulated receiver. The prompt still says no edits, the claim returns a workspace and the receipt becomes `received`. No file was edited. Cancel and clean up the synthetic attempt.

The [pilot](../../scripts/research-fixture.mjs) checks scope at reservation. The [claim](../../src/store.ts) sees current workspace state. A committed assignment can also outlive its wrapper if the process stops before writing a grant. Inspect an assigned but silent attempt before intervening.

**Recommendation.** Keep automatic reviewer reminders available under the existing authorization rules. Keep research assignment delivery manual by default. If a follow-up is approved, test one invariant first. Once an attempt is explicitly assigned as read-only research, attaching a workspace must fail for the life of that attempt. Changing scope requires a new authorized attempt. Recheck at claim and preserve the existing handling of uncertain sends. A prompt alone cannot enforce read-only filesystem access. No product change, installation or publication was made.

### 10.4 · Immutable research scope

**21 December 2026.** The first two regression tests failed on the schema 15 build. The candidate `8818e04be1e6` records the [scope](../../src/store.ts) when it inserts the attempt. Existing attempts default to ordinary delivery. The [SQLite guards](../../src/database.ts) reject changing that flag or attaching a workspace. [Preparation](../../src/workspaces.ts) checks before provisioning. Claim rejects a conflicting workspace and returns the research flag. A scope change requires a new authorized attempt. Cloud approval excludes these attempts. This is a Trusted local contract. It cannot prevent shell writes.

The [operator](../operator.md#automatic-research-delivery) selects named Workers using `dispatch-team --research`. The owner independently sets `readOnlyResearch: true` on `assign_task`. There is no new tool, service, grant file or transport. The [dispatcher](../../src/desktop-delivery.ts) reuses the send ledger and inbox loop. Ordinary text tasks and unprepared implementation assignments are ineligible. A restart still requires checking the board, targets and receipts. Uncertain sends do not retry automatically.

**Verification.** The [delivery tests](../../test/desktop-delivery.test.mjs) inject a second connection between reservation and claim. A workspace fails both before and during delivery. The [MCP test](../../test/research-delivery.test.mjs) also rejects direct insertion, checks two competing senders and confirms the Worker sees the flag without a workspace. Both an installed schema 15 rehearsal copy and a recording CLI sender passed. The preview advertised the new assignment field. The first full run exposed two historical fixture expectations. After correcting them, `pnpm check` passed all 301 tests without skips. Biome reported an existing broken symlink in the ignored pnpm cache.

### Candidate acceptance

The Director prepared a detached copy of `47a0057` for the same research questions, an explicit temporary board and a wrapper selecting the candidate and restricting the trial’s tools. The wrapper passed assignments unchanged. One foreground `dispatch-team --research` invocation replaced the custom grant writer and loop. All four local Desktop chats checked their designated connections. The Director sent no follow-up prompts.

| Recorded | 10.1 manual | 10.3 fixture | 10.4 candidate |
| --- | ---: | ---: | ---: |
| Manual assignment / reviewer prompts | 3 / 2 | 0 / 0 | 0 / 0 |
| Automatic assignment / reviewer prompts | 0 / 0 | 3 / 2 | 3 / 4 |
| Coordinator turns including launch | 3 | 3 | 5 |
| Claims / accepted reports | 3 / 3 | 3 / 3 | 3 / 3 |
| First task to final acceptance | 259 s | 210 s | 574 s |

A and B claimed at 22:16:06 UTC. The Coordinator accepted B at 22:17:15 and A at 22:17:34 before assigning C at 22:17:40. C claimed at 22:17:56 and reported at 22:19:04. Final acceptance was at 22:25:17. The Director matched the three CLI assignment sends to first-generation received receipts and one assignment turn per Worker. All attempts had explicit scope. No workspaces, open attempts, unacknowledged items, integrity errors or foreign key violations remained.

**Trade-off.** A reminder for A queued while B’s review was settling. It opened an extra empty-inbox turn. C’s reminder at 22:19:05 remained outstanding through a gap in observed activity. The dispatcher retried at 22:24:34. Both C reminders became turns, with the last confirming an empty inbox. These were reviewer reminders, never additional assignment sends. Desktop still showed C’s turn in progress at cleanup despite its completed reporting command and accepted receipt. No second execution was requested. The source was clean, no processes held files in the trial directory, the preview and dispatcher stopped and the temporary checkout, scripts and boards were removed at 22:26:07. The trial chats remain in Desktop.

**Outcome.** Recommend the explicit option for trusted local research teams that want to avoid relaying prompts. Keep manual operation available. The operator still prepares the board, client and chats and starts and stops a dispatcher. The owner supplies the flag on each assignment. No additional manual grants were needed. The repeat saved five Director messages but consumed two more reviewer turns. It establishes no time or cost saving. Preserve the distinction between a board receipt and an idle Desktop chat. Check for pending turns before any future reuse.

**Release state.** Development candidate only. The project pin is still `541de60a428d` on schema 15. A future rollout requires a separate [backup and rehearsal](../operator.md#upgrade-an-existing-board). A schema 15 pin cannot reopen schema 16.
