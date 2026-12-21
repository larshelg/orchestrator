---
id: "11"
title: Simplify Coordinator itself
status: completed
owner: director
depends_on: ["10.5"]
current_phase: null
---

# Stage 11 · Simplify Coordinator itself

## Objective and scope

Reduce the decisions, steps and moving parts required to start, operate and maintain Coordinator. Use the [installed release](../reports/stage-10-5-reminders.md#project-rollout) to investigate its own complexity. Preserve capabilities, permissions, independent review and recovery. Keep the Director outside SQLite. Research first. Stop for a user decision before changing product behavior, instructions or skills.

## Acceptance criteria

Each candidate must name a responsibility or step we can remove, reproduce the cost, explain what the existing behavior protects and count any work shifted to others. Require a counterexample and a repeatable check. Prefer the smallest reversible change. No new infrastructure. Fewer lines alone cannot establish a benefit. Retaining the current design is a valid result.

## Findings and proposed design

[Stage 10](../reports/stage-10-simplification.md#director-review) found shared allocation logic and insufficient evidence for a setup template. The [research delivery findings](../findings.md) distinguish role discovery, assignment scope, queue receipts, claims and decisions. Keep these distinctions during review. Use one local Coordinator to review three independent investigations, then have a fourth Worker challenge the strongest proposals. The Director independently checks the resulting ranking.

## Decision history

| Date | Decision | Authority |
| --- | --- | --- |
| 21 December 2026 | Establish the baseline and run a read-only challenge. Preserve the decision before implementation. | User approved Stage 11 and five local Desktop chats with assignment prompts, reminders and any necessary follow-ups on a disposable board. |
| 21 December 2026 | Keep runtime behavior. Correct the research example, narrow the dedicated-client trial instructions and defer refactoring. | User approved 11.4 and the scoped verification before Stage 12. |

## Development checklist

- [x] 11.1 · Record the installed workflow, role surfaces, source inventory and one reproducible failure. [Baseline](#baseline)
- [x] 11.2 · Review architecture, operator experience and agent experience independently. Count the setup and interventions. [Live investigation](#live-investigation)
- [x] 11.3 · Challenge proposals after the three reviews. Verify the strongest claims, check for displaced effort and rank the findings. [Challenge and audit](#challenge-and-audit)
- [x] 11.4 · Agree with the user on a subtraction to test or a decision to leave the system unchanged. [Closeout](#closeout)
- [x] 11.5 · Implement only selected changes, one reversible change at a time. [Closeout](#closeout)
- [x] 11.6 · Repeat the same work against the baseline. Check outcomes, permission boundaries, recovery, setup and review effort. Keep only demonstrated improvements. [Closeout](#closeout)

## Evidence

### Baseline

21 December 2026. Revision `8da6c46`, installed build `ecfcc6074552`, schema 16. The [previous live repeat](../reports/stage-10-5-reminders.md#four-chat-repeat) needed no Director relays after setup. It still required preparing the source, board and client, identifying chats and starting a foreground dispatcher.

- Counting newlines in tracked files gives 11,205 across 51 TypeScript files under `src/` and 9,159 across 57 MJS files under `scripts/`, including nested experiments. The four Coordinator role skills total 254 lines. These counts describe scope, without estimating waste.
- The [tool union](../../scripts/tools.json) has 35 names. The installed general client exposed two tools before registration. The dedicated Worker client exposed 12 before assignment. Discovery alone proves no entitlement.
- With no `COORDINATOR_DB`, the installed [research receipt example](../operator.md#automatic-research-delivery) returned `OPERATION_FAILED` with generic installation advice. The [command](../../src/desktop-delivery.ts) requires an explicit absolute database path before opening a board. The example supplies the project root but depends on the caller to supply the database.

### Live investigation

On 21 December the Director exported revision `8da6c46` to a temporary directory, checked a file digest, set up a restricted wrapper around the [installed portable client](../../scripts/call.mjs) and verified the blank board. The wrapper supplied absolute board and checkout paths, required the approved pin and allowed only scoped research operations. This used trusted local Desktop chats sharing an OS account. Source access was read-only by instruction. The Director launched four waiting Workers, supplied their identities to one Coordinator and started the installed foreground research dispatcher for those five identities. No external harnesses or live data. The client wrapper and setup count toward overhead.

| UTC | Observation |
| --- | --- |
| 22:59:07–28 | The Coordinator assigned A, B and C. Each claimed a separate read-only attempt. |
| 23:00:20–58 | C reported first. A reminder queued at 23:00:21. B and A reported while review was underway. |
| 23:01:02–26 | The Coordinator accepted C, B and A in one turn, checking the inbox after each decision. |
| 23:01:46 | The Coordinator assigned D to disprove the strongest proposals and assess the third. |

### Independent checks

**A · Workspace assignment.** [Workspace preparation and attachment](../../src/workspaces.ts) both test reviewer, current attempt, assigned state and outcome. First separate preparation without restoration reads assignment context once before provisioning, twice under the write lock and once at inspection. [The transaction](../../src/database.ts) uses `BEGIN IMMEDIATE`. Only a [read of the cloud route](../../src/store.ts) separates the two locked checks. The early check prevents unwanted provisioning. A fresh locked check must still catch a claim, cancellation or replacement during filesystem work. Atomic allocation enters attachment directly and needs its own protection. There is no measured speed benefit from saving one read.

**B · Installed commands.** On the disposable board, empty and relative database settings returned exit 1 and generic advice. An absolute path returned exit 0. With the same absolute board, the pinned receipt command with and without the project root returned identical output. The existing [local launcher](../../scripts/local.mjs) also returned the same three receipts while reading the project pin. This only verifies the read command on a configured project. The launcher checks compatibility automatically only for status and can fall back to development files without a pin. These observations do not justify an implicit board or changing send and retry behavior.

**C · Worker startup.** The Director explicitly required a standalone catalog refresh after registration. [The portable client](../../scripts/call.mjs) starts a fresh process and lists the catalog before every dedicated Worker call, including claim. Its guard only checks for the presence of `claim_task` and absence of `get_board`. The [catalog tests](../../test/desktop-catalog.test.mjs) distinguish the fixed dedicated Worker list from ordinary role discovery. A cached two-tool general connection still needs a refresh. Preserve complete checks when the client, board or build changes or when proving the full catalog.

### Challenge and audit

D claimed at 23:02:09 UTC, reported at 23:03:33 and triggered the second reminder at 23:03:34. The Coordinator accepted D at 23:04:03. The Director verified four first-generation assignment receipts, one claim, report and acceptance per attempt, four research flags, zero workspaces and an empty inbox. Integrity and foreign-key checks passed. The dispatcher was stopped. No manual relays or follow-ups. The interval from first assignment to final acceptance was 296 seconds excluding setup and cleanup. Active operator time was not measured.

- **A.** A [cloud grant](../../src/cloud-grants.ts) followed by a remote claim can occur during filesystem provisioning. If the first locked check is deleted, the cloud route error can precede the lost-assignment error. Both deny publication. The order matters for recovery. Passing a previously checked context into attachment shifts freshness responsibility to both callers. Preferred atomic allocation and idempotent replay save zero context reads. This is a source-level counterexample. No cloud trial ran.
- **B.** Two fewer project-root prefixes would still leave two commands. The receipt comparison supports that narrower point only. Keep explicit board selection and release verification. Do not generalize to default paths or migrations.
- **C.** The four Worker command histories each show build check, catalog, registration, catalog and claim, followed by completion. The second standalone listing came from the Director’s trial prompt. The [product wake-up](../../src/desktop-delivery.ts) asks for no standalone listing. Omitting that instruction could reduce explicit invocations through claim from 20 to 16 for this team. It would also remove a visible opportunity to spot a missing completion tool that the two-name guard would miss. No change was tested. Preserve registration, claim validation, ordinary discovery and any requested catalog evidence.

The five chats finished. The final source digest matched the initial digest. The temporary archive, wrapper and board were removed. No live board, installed release or product changes. The five Desktop chats remain.

### Decision for 11.4

The Coordinator ranked retaining current behavior first, then workspace consolidation, operator example cleanup and the study-specific catalog change. The Director agrees with keeping runtime behavior. The recommended next action is a documentation-only correction of the demonstrated missing board input. Make the absolute board explicit in the installed research example, derive the release through the existing launcher only if pin and board checks match, and compare receipts on a disposable board. A simpler alternative is to keep the pinned command and show the required input. Reject any default to a live board. This is a proposal pending user choice.

Defer the workspace change unless separate preparation becomes a measured cost. To revisit, count context reads and interpose a claim, grant followed by claim, cancellation, replacement and conflicting reservation before taking the write lock. Require unchanged error order, cleanup, ownership, audit and restoration. Revisit the catalog step only in the specific prechecked research study, with a missing-tool counterexample. No new product exceptions.

### Closeout

21 December 2026. Chose the pinned CLI with explicit board input in the [operator example](../operator.md#automatic-research-delivery). The installed receipt command on a synthetic schema 16 board returned exit 0 and an empty list for its registered reviewer. Empty and relative paths returned exit 1. No assignment messages were queued. The operator must still confirm the absolute path belongs to the intended team.

The [Director experiment guide](../../.agents/skills/coordinator-director/references/experiment-guidelines.md#keep-the-trial-separate) now avoids a standalone refresh on an unchanged, prechecked dedicated research client. On one temporary board two synthetic identities used the installed Worker client with and without that display. Five explicit calls through claim became four. Both saw 12 initial tools, the expected identity, reviewer and research flag, no workspace, a rejected second claim, one claim event and one completed report accepted by a scripted reviewer. This verifies the changed procedure only. No live speed, catalog drift or interruption comparison. Keep full checks on reconnect or suspected drift. No runtime, deployment or architectural changes.
