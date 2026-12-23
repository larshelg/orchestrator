---
id: "17"
title: Overnight cloud operation
status: proposed
owner: director
depends_on: ["16"]
current_phase: "17.1"
---

# Stage 17 · Overnight cloud operation

**Proposed · 22 December 2026.** [Stage 16](../reports/stage-16-event-driven-coordinator.md) is complete in development. The user requested a plan. No trial, chat, watch, credential use, hosting, spending, publication or rollout is authorized.

## Objective and scope

**Evening.** Discuss one objective in the Director chat. Approve the brief, limits and stopping conditions. The Director confirms that the cloud received the job before the user switches off the Mac.

**Overnight.** Buddy coordinates cloud Workers, checks evidence and requests a correction within the approved limits. The team must be able to finish or record a precise blocker without the Director, a local tunnel, a local Worker or any other process on the Mac.

**Morning.** Ask the Director what happened. The Director checks the outcome against the agreed revision and evidence, explains what still needs a decision and recommends the next step. The board owner retains final acceptance. Changes stay isolated for review.

Start with one trusted operator and one job. Keep [Desktop dispatch](../architectur.md#coordinator-delivery) available for local teams. Leave the production board, automatic merging, releases, recurring schedules, automatic Director wake-ups and remote ACP hosting outside this proposal.

## Acceptance criteria

1. Show a meaningful cloud action during an independently verified period when the Mac was off. Capture the handoff, offline interval and cloud timestamps. Count setup and morning review separately. A successful unattended run needs zero manual relays, approvals or other interventions between handoff and completion or cutoff.
2. One approved request creates one objective. A lost reply, duplicate wake or restart cannot repeat a launch, decision or final receipt. Recover known work or identify the exact uncertain step. Never relaunch on silence.
3. Enforce the job's scope, usage limits and cutoff. Verify the state of delegated tasks separately. Demonstrate a safe hold for a required human decision and a separate successful unattended run.
4. After execution expires, the authorized Director can retrieve a limited morning record without regaining execution rights. Match the record to Worker evidence and the owner's decision. Withhold unaccepted findings. Independently reproduce the research result and verify any proposed patch against the approved base.
5. Demonstrate cleanup and unchanged local operation with cloud access off. Compare native delegation and hosted coordination before recommending a permanent service.

## Findings and proposed design

### What is already possible?

| Evidence | Implication for Stage 17 |
| --- | --- |
| [OpenAI's dot guide](https://learn.chatgpt.com/docs/dots/tasks-and-memory) describes separate cloud tasks, follow-ups in their original environments and operation with the user's computer offline. [Approvals](https://learn.chatgpt.com/docs/dots/controls) can still interrupt work. | Test two visible tasks and one correction before provisioning anything. Supply the brief to each task. Verify the actual checkout in the [prepared environment](https://learn.chatgpt.com/docs/environments/cloud-environments). |
| [15B.6](../reports/stage-15b-dot-coordinator.md#22-december-2026--15b6-operating-comparison) measured five Director relays in the local control and zero on both hosted jobs. The Mac still handled recovery and the local Worker used scripted responses. | Reuse native callbacks for routine replies. Where the board needs to wake Buddy, use [MCP Events](https://developers.openai.com/plugins/build/mcp-events) and one recovery sender. Test an unanswered report. |
| [16.3](../reports/stage-16-event-driven-coordinator.md#163-offline-mixed-review) verified two jobs offline. The [receipt check](../../src/dot-requests.ts) expects one local ACP run and one cloud attempt. | Verify two distinct cloud assignments against their actual reports. Preserve the existing mixed checks. A cloud-only result must never need a fabricated local receipt. |
| The [current brief](../../src/dot-requests.ts) allows up to two Workers and one correction. [Cloud access](../../src/cloud-grants.ts) uses a five-minute challenge and a fifteen-minute grant. [Brief expiry also blocks status](#planning-evidence). | Start inside those limits. Allow a fresh, narrowly scoped grant only while authorized, or suspend. Keep the morning read independent of permission to work. |

### Two designs to compare

**Native trial.** Give Buddy the approved brief and let it supervise two Codex Cloud tasks directly. Its task histories supply the comparison. This tests supervision alone. It leaves durable board decisions, authenticated handoff and independent verification open.

**Hosted candidate.** If the comparison justifies it, move only the dependencies that must survive the Mac going offline. Start with one Node service, one persistent SQLite volume and a separate disposable verification environment. Keep execution and repository code away from service credentials. [Railway volumes](https://docs.railway.com/volumes), [restore to a separate service](https://docs.railway.com/volumes/backups) and [sleep settings](https://docs.railway.com/deployments/serverless) make Railway one candidate. Provider choice and recurring cost remain open.

```mermaid
flowchart TD
    U[User] <-->|Plan and review| D[Director on the Mac]
    D -->|Evening approved brief| S
    S -->|Morning status and authorized result| D
    subgraph Cloud[Available while the Mac is off]
        S[Coordinator MCP service] <--> B[(Persistent SQLite board)]
        S -.->|Signed wake when needed| C[Buddy]
        C -->|Scoped review and decisions| S
        C <-->|Delegate and follow up| W[Codex Cloud Workers]
        W -->|Reports and patches| S
        S -->|Approved base and candidate| V[Isolated verification]
        V -->|Test evidence| S
    end
```

### Example handoff

These limits illustrate a single night in Europe/Oslo. Record the actual dates, time zone and absolute deadlines in the approved brief.

| When | Agreement |
| --- | --- |
| 22:00 · Handoff | Pin a cloud-accessible commit, checkout path, allowed files, expected result and tests. Set time and spending limits, two Workers, one correction and an escalation rule. Confirm one durable request ID and an active reviewer before signing off. |
| During execution | Renew only current assignment or reviewer access within the brief. A refreshed watch cannot extend the job. Record a blocker if authority, usage or a previous action is uncertain. |
| 06:00 · Stop | End execution authority, stop further launches and corrections, and check outstanding work. [Pausing Buddy and stopping delegated tasks are distinct](https://learn.chatgpt.com/docs/dots). Report any unconfirmed stop. |
| 08:00 · Review | Within a separate, revocable read window, return the revision, state, decisions, verified tests, usage, unresolved steps and approved evidence references. Show pending owner review explicitly. Keep private notes and credentials out of the summary. |

## Decision history

| Date | Decision or proposal | Reason and effect | Authority |
| --- | --- | --- | --- |
| 22 December 2026 | Introduce Stage 17 after Stage 16 | Preserve the evening discussion and morning review in the Director chat while testing independence from the Mac. | User requested planning only. |
| 22 December 2026 | Start with native delegation and compare the smallest hosted candidate | Establish whether the team can work unattended before paying for hosting. Keep the initial limits of two Workers and one correction. | Director recommendation. Execution and provider choice remain open. |

## Development checklist

Follow the [experiment guidelines](../../.agents/skills/coordinator-director/references/experiment-guidelines.md). Obtain direct authorization for live chats and messages, the designated environment, data, connections, resources and costs before use. Use disposable boards and approved copies. Record interventions and cleanup beside each result.

### 17.1 · Test Buddy with the Mac off

- [ ] Confirm the [actual checkout path and revision](../findings.md#mcp-events-discovery). Give Buddy one synthetic read-only brief with an end time. Ask for two distinct visible cloud tasks. A investigates and B independently checks, initially omitting one required citation by design. Use no Coordinator service or tunnel.
- [ ] Verify Buddy notices the omission, asks B for the citation once in the original task and retains A's result. Compare cloud activity times with the Mac's shutdown and next boot. Check the answer independently. A manual relay, single combined response or correction outside the verified interval leaves the check open.

**Decision before hosting.** Identify what the native route still lacks for the user. If it suffices, recommend stopping here and agree any scope change. Keep later checks open until decided.

### 17.2 · Rehearse a disposable hosted board

- [ ] With a separately approved host, cost ceiling and teardown time, run a private disposable service on persistent storage. Start with synthetic data and no external Worker access. Verify a single [service owner](../future-work/persistent-coordinator-service.md#proposed-service-boundary) survives restart without overlapping senders.
- [ ] Restore a backup to an isolated instance with delivery disabled. Compare requests, decisions, receipts, SQLite integrity and foreign keys. Demonstrate that deadlines still run without Mac traffic.

### 17.3 · Authorize and stop overnight work

- [ ] Authenticate the requester, subscriber, reviewer and each Worker. Keep the [seven Worker tools](../../scripts/cloud-tools.json) separate from reviewer authority. Test stale revisions, a wrong account, cross-job access, revocation and restart. Renew only within a valid brief or stop for fresh authorization.
- [ ] Rehearse expiry, exhausted usage, a missing approval and cancellation. Check the original delegated tasks as well as the board. Distinguish enforceable limits from instructions to Buddy. If a required limit cannot be enforced, do not start unattended work.

### 17.4 · Hand off once and read the result in the morning

- [ ] Submit twice across a lost response and reopen the board. Verify one objective, two distinct cloud assignments and one decision per report. Bind any correction to a new attempt in its original task. Use [Stage 16 recovery](../reports/stage-16-event-driven-coordinator.md#164--recover-interrupted-work) for a lost callback and a service restart. Keep the Director outside the board.
- [ ] Simulate the 06:00 cutoff and 08:00 read. Cover an accepted result, pending owner review and an unresolved external action. Reject new work, another requester, expired read access and revoked access. A status read must leave decisions and reminders unchanged.

### 17.5 · Complete a real overnight research objective

- [ ] On an approved revision, give two cloud Workers a useful read-only question. Record cloud activity during the independently observed offline interval. Require a cited result, reconcile it with the board and reproduce the claims in the morning. Record owner acceptance separately from Buddy's review. Count every manual intervention.

### 17.6 · Verify an isolated implementation

- [ ] With separate edit permission, assign a small change to one cloud Worker and independent review to the other. Record the patch, base and test evidence. Replay it in a clean remote checkout without board credentials. Reject an out-of-scope change or a failing check.
- [ ] Reproduce the verified result independently in the morning. Keep the candidate available for the owner's decision. No push, pull request, merge, release or production change.

### 17.7 · Decide whether to adopt

- [ ] Compare 17.1, the [Mac-online design](../future-work/cloud-coordinator.md#what-has-to-stay-online) and the hosted runs. Report setup and review time, manual relays, usage, measured costs, recovery, unresolved approvals and evidence quality. Mark unavailable measurements explicitly.
- [ ] Revoke grants, end watches and delegated work, remove trial resources and verify local delivery with cloud off. Recommend native delegation, a bounded hosted service or deferral. Make production deployment a separate decision.

## Evidence

### Planning evidence

**22 December 2026 · Local `main` at `dc04280`, Node 26.7.0.** Both existing [request checks](../../test/dot-requests.test.mjs) for expiry and evidence filtering passed with `node --test --test-name-pattern 'challenge, reviewer and brief expiry|acceptance never releases' test/dot-requests.test.mjs`.

A separate disposable SQLite check used the same fixture and simulated clock. Submit a valid finding, have the owner accept it and read status one millisecond before expiry. Advance to expiry and read again. Reopen the board two simulated hours later. The Director saw the accepted result before expiry. At expiry and after reopening, access was denied. The owner's decision and evidence were still stored. [The request channel](../../src/dot-requests.ts) checks brief expiry for both submission and status. Keep that protection until a separate read policy is approved and tested.

This was a local baseline check. No Stage 17 phase has run. The [original hosting research](../future-work/cloud-coordinator.md#proposed-hosted-architecture) compares alternatives and records earlier trials.

## Outcome and lessons

Pending. The first decision after Stage 16 is whether to authorize the two-task native comparison in 17.1.
