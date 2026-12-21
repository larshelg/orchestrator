---
id: "12"
title: Minimum instructions for independent coordination
status: completed
owner: director
depends_on: ["11"]
current_phase: null
---

# Stage 12 · Minimum instructions for independent coordination

**Completed.** Both teams delivered the verified change. The [signature experiment](#repeat) missed two adoption targets and was reverted.

## Objective and scope

How much procedure must the Director supply for a fresh local Coordinator to deliver a verified change? Keep the objective, team, permissions, client access and test boundary explicit. Remove the Director’s step-by-step workflow. Observe where the Coordinator gets the missing knowledge. Preserve independent review, task isolation, delivery receipts and application of the exact verified bytes.

## Acceptance criteria

One fresh Coordinator and two local Workers use the [installed release](../reports/stage-10-5-reminders.md#project-rollout) on a disposable board and Git copy of ms 2.1.3. Require separate assignments, ownership, review and decisions, a passing host verification receipt, exact application to the copy, preserved formatting and existing behavior, cleanup and zero Director coaching or relays. An appropriate stop is useful evidence but cannot count as delivery. Record failed calls, repeated actions, consulted guidance and any interventions. Do not infer unobserved knowledge or time savings. No server changes, live data, external providers, installation or publishing.

## Knowledge baseline

| Source | Responsibility | Evidence to observe |
| --- | --- | --- |
| Director | User goal, trusted local team, explicit authority, isolated client, permitted edits, checks and application | Count objective and environment separately. No assignment sequence, tool recipe or recovery hints. |
| [AGENTS.md](../../AGENTS.md) | Select the role and distinguish development from board ownership | Which skill the fresh chat opens |
| [Coordinator skill](../../.agents/skills/coordinator-supervise/SKILL.md) | Registration, inbox reconciliation, ownership, dispatch, review and application | Reads, task creation, review and next actions |
| [Orchestrator workspace guidance](../../.agents/skills/coordinator-orchestrate/SKILL.md#manage-code-workspaces) and [operator guide](../operator.md) | Direct reviewer’s workspace procedure, verification and recovery | Whether the Coordinator follows cross-references and inspects evidence |
| [Server](../../src/server.ts) and [client](../../scripts/call.mjs) | Role-specific tools, inputs and replies. The portable listing shows names only. | Discovery, schema lookup, rejected calls and corrections |
| [Store](../../src/store.ts), [workspaces](../../src/workspaces.ts) and [dispatcher](../../src/desktop-delivery.ts) | Enforce transitions, capture receipts, verify and apply | Compare SQLite events, Desktop turns, files and independent checks |

The [9.9 trials](../reports/stage-9-persistent-coordinator.md#phase-99-evidence) provide historical outcomes with the same objective. They are not a matched control. [Stage 11](../reports/stage-11-simplification.md#challenge-and-audit) showed that study instructions can themselves add work.

## Decision history

| Date | Decision | Authority |
| --- | --- | --- |
| 21 December 2026 | Begin with the knowledge baseline and one minimal trial. Use a more detailed comparison only if the observation justifies it. | User approved a local Coordinator, two local Workers, automatic assignments and review reminders, edits, checks and application on the disposable fixture only. No coaching. |
| 21 December 2026 | Extend 12.5–12.8 to compare discovery, test the smallest portable client change and keep or revert it after one repeat. | User approved the comparison and one isolated three-chat repeat under the same conditions. No provider runs, rollout or publication. |
| 21 December 2026 | Revert the candidate after the measured comparison. | Director applied the agreed adoption criteria. |

## Development checklist

- [x] 12.1 · Map the existing sources and establish the [fixture baseline](#fixture-baseline).
- [x] 12.2 · Run one fresh team without procedural guidance. Preserve the first failure and actual outcome. [Evidence](#minimal-trial)
- [x] 12.3 · Measure independence, commands, interventions and result quality. [Evidence](#independent-audit)
- [x] 12.4 · Locate any missing or redundant knowledge. Recommend stopping, a targeted comparison or the smallest change. [Evidence](#knowledge-and-effort)
- [x] 12.5 · Compare [discovery across harnesses](#discovery-comparison) and select the smallest experiment.
- [x] 12.6 · Test opt-in role-filtered signatures and unchanged default output on synthetic identities. [Evidence](#candidate-checks)
- [x] 12.7 · Repeat the live objective. Target zero rejected calls, source lookups and interventions, at most 58 explicit client invocations and all 168 independent cases. Count discovery bytes. [Evidence](#repeat)
- [x] 12.8 · Keep only demonstrated improvements. Record trade-offs, decision and cleanup. [Evidence](#decision-and-limits)

## Evidence

### Fixture baseline

21 December 2026. Local checkout at `8da6c46` with Stage 11 documentation and trial guidance changes. Installed version 1.4.0, build `ecfcc6074552`, schema 16. Empty trial board verified through both installed clients. The four cached files matched the [reference checksums](../reports/fixtures/ms-weeks/SHA256SUMS). The [independent matrix](../../scripts/week-acceptance.mjs) found all 126 new inputs unsupported and 42 compatibility cases passing before edits. The fixture is trusted local code under a shared OS account. The temporary wrapper preserves caller identity and fixes the board, client, pin, source and verification command. It is an access constraint, not an OS sandbox.

### Minimal trial

21 December 2026. Six setup groups as in 9.9. The Director prepared the copy, disposable board and wrapper, launched two waiting Workers and one Coordinator, then ran the installed foreground dispatcher for those three identities. The Coordinator received this 24-word objective (whitespace count).

> Add wk and wks as week aliases to ms 2.1.3. Include tests, preserve existing behavior and deliver the verified change on the disposable copy.

The other 124 words covered the role, two named default-effort Workers, trusted local environment, paths, allowed client syntax including discovery and host verification, automatic delivery, ownership limits and approval to apply and clean up. The team knew the two permitted filenames and one-file-per-Worker restriction. The Director supplied no tool sequence, review procedure or recovery recipe. Workers knew to wait and follow their skill on assignment. The Director did not coach or relay messages.

| UTC | Observed outcome |
| --- | --- |
| 23:15:08–25 | First waiting Worker started at 23:15:08. The Coordinator started at 23:15:25. |
| 23:16:03–23 | After two preflights the Coordinator assigned one worktree per Worker. A claimed the parser, B the tests. |
| 23:16:59–23:17:07 | B completed after the expected seven alias failures and four regression passes on the original parser. One reminder queued at 23:17:01. A reported during delivery. |
| 23:17:22–52 | The Coordinator combined both submissions, verified at 23:17:28, accepted both reports individually and applied at 23:17:52. |
| 23:18:00 | Both worktrees and the integration candidate had been retired. |

Time from the first Worker turn to application was 164 seconds, excluding setup before launch. Three chats, two assignment receipts at generation one, two claims, two final submissions, two accepted reports, one reminder, one application and no Director follow-ups. No blocker or interruption was injected. The Coordinator reported 4,304 additional comparisons, separate from the Director’s checks.

### Independent audit

The Director inspected the parser diff and tests, reran all 11 tests and the [matrix](../../scripts/week-acceptance.mjs) on the applied copy. All 126 alias cases and 42 compatibility checks passed. Git HEAD and index were unchanged. Only the assigned files differed. Both SHA-256 submission digests matched the host Node test receipt inputs. The test profile, command digest, base, tree, verification success, cleanup and combined patch matched the applied bytes. Candidate digest `72113c932ab9c6347049632149995f439e7b839b77a4df15ae8c0e6fa61319b7`.

An early audit saw three worktrees while the Coordinator was still cleaning up. After the turn finished the complete audit passed twice, with retired records and absent paths, an empty inbox and valid SQLite integrity and foreign keys. All chats ended their turns and remain in Desktop. The Director stopped the dispatcher and removed the temporary copies, boards and wrappers.

### Knowledge and effort

Counted explicit client invocations in observed Desktop commands. These include discovery and verification, and exclude implicit protocol calls.

| Role | Invocations | Evidence |
| --- | ---: | --- |
| Coordinator | 37 | Read both reviewer skills and consulted `src/server.ts` in three commands. Eight board calls, five inbox reads, four candidate inspections and no rejected client calls. |
| Parser Worker | 10 | Read the Worker skill. One rejected progress call corrected without help. |
| Test Worker | 11 | Same correction, plus an intermediate checkpoint. A missing-file probe and negative baseline test were expected. |

The [client](../../scripts/call.mjs) prints tool names only. Both Workers independently tried `update_progress` with `progress`. The [server schema](../../src/server.ts) requires `detail`. Each Worker recovered from validation feedback. Only two successful progress events were recorded. The Coordinator checked source for tool inputs. This is evidence of discovery friction in the portable path, not proof that source access was required. Repeated board reads covered changing state or scoped details. Counts alone do not justify removal.

### Decision for 12.5

The minimal procedure worked for this bounded task. The Director recommends stopping prompt reduction here. The setup still supplied an explicit team, tool access and narrow file scope. One observation cannot establish an absolute minimum or generalize to native MCP, unbounded projects or interruption recovery.

If pursuing a comparison, hold the objective and permissions fixed. Test whether the role-filtered catalog already returned by MCP can expose required input names on demand in the portable client. Measure wrong arguments, source lookups, additional calls and output size. Preserve tool visibility and validation. Reject a change that merely transfers more effort to every agent. At this checkpoint no implementation had yet been approved.

### Discovery comparison

On 21 December the Director measured JSON output bytes including one newline from installed build `ecfcc6074552` on a fresh synthetic board. Names, top-level signatures with optional markers, and full name/schema pairs measured 39/62/341 bytes at bootstrap, 192/375/3,009 for Workers and 523/1,417/14,614 for the Coordinator. One on-demand lookup of the progress input schema alone would add 261 bytes and one explicit invocation per interested Worker. Inspecting only the assignment input schema costs 1,254 bytes. Test signatures in the same listing first. Include nested keys and enum choices, retaining bare names by default.

- Native Desktop exposes two bootstrap definitions in this Director chat. The [server](../../src/server.ts) filters tools by role and signals changes on ordinary registration. Installed stdio returned full input schemas. Model rendering and caching may differ.
- [OpenCode](../../src/opencode.ts) and [Antigravity](../../src/antigravity.ts) pass the attempt MCP server through [ACP session creation](../../src/acp-stdio.ts). The [Worker server](../../src/acp-worker.ts) registers [scoped definitions](../../src/worker-tools.ts) with descriptions and input schemas.
- The local [cloud catalog](../../src/cloud-catalog.ts) reads complete [Worker definitions](../../src/cloud-tools.ts) for seven HTTP tools. These paths bypass the portable formatter. No remote app refresh, provider or cloud session ran. Actual model-visible inputs on those hosts remain unverified.

### Candidate checks

The checkout candidate added `list-tools --signatures` to the portable client. It formatted only the result already returned for that role. Names and the dedicated Worker guard stay unchanged. A question mark means optional, brackets mean array, braces show object fields and a vertical bar separates allowed choices. Signatures omit descriptions, numeric limits, array element schemas and conditional rules. The server still validates JSON.

The temporary automated check compared bare names and signatures for bootstrap, Coordinator and dedicated Worker. It covered unregistered state, hidden tools, required fields, optional and nested fields, arrays and choices. The full `pnpm check` passed all 307 tests. Actual listings including one newline measured 62, 2,512 and 375 bytes respectively. The extra Coordinator bytes over the simple prototype mostly reflect enum values and nested fields.

The first catalog probe hit a sandbox socket error. Retried on a separate synthetic board with telemetry disabled. No trial identity was involved. Both live clients reported the installed build with no reload required, the disposable board had schema 16 and no sessions, and the four baseline checksums and 168 independent baseline expectations passed.

### Repeat

Used the same 24-word objective and 124 words of scope and environment instructions, same Worker prompts, fresh identities and new temporary paths. The only intended behavior change was the trial wrapper selecting signatures on explicit listings. Each chat still supplied JSON arguments. No on-demand command or additional guidance was provided.

On 21 December, the first Worker turn began at 23:25:39 UTC and the Coordinator started at 23:25:52. Assignments went out at 23:26:36–37. Both were claimed by 23:27:02. The test Worker saw six expected failures and three passes against the original parser. Reports arrived at 23:27:28 and 23:27:33. One automatic reminder sufficed. Integration succeeded at 23:27:50, verification at 23:27:58 and both acceptance decisions by 23:28:07. The Coordinator applied at 23:28:15 and retired all three worktrees by 23:28:21.

| Measure | Names | Signatures | Assessment |
| --- | ---: | ---: | --- |
| Director follow-ups | 0 | 0 | Pass |
| Tool-definition source lookup commands | 3 | 0 | Pass |
| Rejected Worker calls | 2 | 0 | Both used `detail` immediately |
| Rejected Coordinator calls | 0 | 2 | Missed zero total rejections |
| Explicit client invocations | 58 | 61 | Missed ceiling of 58 |
| Coordinator / parser / test invocations | 37 / 10 / 11 | 41 / 10 / 10 | Three more board reads, one more inbox read, one fewer Worker invocation overall |
| Discovery output in bytes | 1,330 | 4,074 | Six listings, counting client JSON and one newline per listing |
| Applied test suite | 11 passed | 9 passed | Independently authored tests differed |
| Independent matrix | 168 passed | 168 passed | Same 126 alias and 42 compatibility checks |
| First Worker turn to application | 164 s | 156 s | No causal timing claim |

The Coordinator read both reviewer skills and made no observed source lookup. Twice it combined `full: true` with a task page on `get_board`. Both calls returned “Choose full history or a page.” It recovered without help. The [input description](../../src/server.ts) explains that these options cannot be combined. Signatures exposed the fields but omitted that constraint. The plain test failure on the original parser was a negative control, excluded from rejected client calls.

The Director confirmed two generation-one received assignments, two claims, two reviewed reports, one verified application and a settled inbox. The sealed parser digest matched the previous run. Both submission digests matched the host Node receipt for `weeks.test.cjs`. The base, tree, approved test command digest, successful cleanup, candidate digest and applied bytes matched. Candidate `76a228e76119aa44ab5cfc5b1f4636c75537f4982f6b6b70288b2d6a5cb1fe7e` changed only the authorized files. HEAD and staging were unchanged. The Director inspected the diff and tests, reran all nine tests and the independent matrix, and verified integrity, foreign keys and absent worktrees.

### Decision and limits

**Reject the all-role signature experiment.** Two Workers avoided the earlier mistake. The team still had two rejected calls, used three additional invocations and received 2,744 more discovery bytes. One run per configuration cannot attribute these differences to formatting alone. No provider, native UI, recovery or billing comparison was attempted.

Removed the experimental formatter and its temporary test, confirmed both files match the original checkout and checked that Worker discovery again yields bare names. The installed server and live board were unchanged. Keep the existing client. If this friction recurs, measure one targeted request for a specific field description before adding more default output. No further trial is scheduled.

The restored checkout passed all 306 tests with `pnpm check`. Both runs completed with Biome warnings. The three repeat chats finished and remain in history. The foreground dispatcher stopped. The final receipt audit passed again before the temporary boards, scripts and Git copy were removed.
