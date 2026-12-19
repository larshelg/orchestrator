# Stage 3A · Scoped orchestration

**Coordinator 1.2.0 · Build `e746fb5960f1` · SQLite schema 3**

The Coordinator owns the board. Each delegated objective gets a dedicated Orchestrator session and an attempt reviewed by the Coordinator. Each child task records its objective and reviewer. A Worker keeps the same board owner and direct supervisor. The server checks the caller's identity and membership when assigning, reviewing, messaging and reading snapshots.

## Routing

| Action                                          | Recipient    | Effect                                                                                 |
| ----------------------------------------------- | ------------ | -------------------------------------------------------------------------------------- |
| Worker completes a child task                   | Orchestrator | Review evidence and accept, requeue or escalate                                        |
| Worker reports a blocker                        | Orchestrator | Acknowledge receipt and investigate                                                    |
| Orchestrator reports an objective blocker       | Coordinator  | Receive the combined status and decision needed. The objective remains blocked         |
| Orchestrator escalates a terminal worker report | Coordinator  | Receive an escalation automatically. The child fails and the objective becomes blocked |
| Orchestrator submits the integrated result      | Coordinator  | Review it against the original criteria                                                |
| Direct worker reports                           | Coordinator  | Retain the original review path                                                        |

The server rejects successful integration while a child is open, awaiting review or failed. At least one child must be accepted. An acknowledged blocker leaves the attempt open. The board owner sees every team, but only the recipient may acknowledge a message or retry its delivery.

## Verification

- Backed up schema 2 and rehearsed the migration on a separate copy before activation. Checked the original columns of all 44 records across six tables, including both existing boards. SQLite integrity and foreign key checks passed.
- The [stdio trial](../../test/stdio.test.mjs) uses four separate MCP connections. It checks both reminder destinations, review isolation, blocking and the eventual integration path with a synthetic approval in an isolated database.
- The [store tests](../../test/store.test.mjs) exercise two teams sharing one board, cross-team rejection, duplicate escalation handling, scoped snapshots and stop notices. The installer verified 19 tools and both offline views.
- Skybridge DevTools rendered a direct task alongside an objective and two child tasks using synthetic data. Filtering to closed work retained the parent objective. Expanding the greeting and refreshing preserved the reviewer, evidence and acknowledgment.

All 19 tests passed, including [migration of a pending direct assignment](../../test/migration.test.mjs), requeueing an objective with its original team and rolling back a failed delegation. Type checking, all three skill validators and the installation probe passed.

## Desktop trial · 19 December 2026

The [fresh Coordinator](codex://threads/01a29063-c589-7d32-8adc-07e5afc65011) verified the selected build, the delegation tool and an empty board. The trial deliberately withholds board approval. Each supervising chat needs direct user permission for its Desktop actions.

**Workflow passed. Release remains blocked.** The user separately authorized the Coordinator to create and message one [Orchestrator](codex://threads/01a29066-cfaf-7d31-b3dc-7a9fdb606b66) and that Orchestrator to create and message two Workers. The observer ran one authorized dispatcher pass per reviewer after each went idle. Neither reviewer needed a developer to forward the reports.

| Task and attempt     | Assigned chat                                                           | Reviewer     | Outcome                                      |
| -------------------- | ----------------------------------------------------------------------- | ------------ | -------------------------------------------- |
| #5 Release readiness | Orchestrator                                                            | Coordinator  | Blocked. Combined escalation #7 acknowledged |
| #6 Built greeting    | [Greeting Worker](codex://threads/01a29068-ef88-7400-86c0-dfd81d6545ed) | Orchestrator | Done. Report #6 accepted                     |
| #7 Approval check    | [Approval Worker](codex://threads/01a29068-f7c2-74a0-99cc-9e064787902a) | Orchestrator | Blocked. Blocker #5 acknowledged             |

- At 22:26:34 UTC one reminder covered both Worker messages in the Orchestrator inbox. The Coordinator had no pending delivery. The Orchestrator independently reran the greeting test and reviewed both messages.
- At 22:26:53 UTC the Orchestrator reported the combined evidence and outstanding approval on objective attempt #5. At 22:27:07 UTC the second dispatcher pass targeted the Coordinator with just that escalation.
- The Coordinator independently checked the greeting and acknowledged the escalation at 22:27:27 UTC. All three runs of `node --test test/greeting.test.mjs` recorded one pass and zero failures. The Coordinator confirmed one Orchestrator, two Workers, two blocked items and zero unread messages in the native panel.
- Each delivery was acknowledged on its first try. A final comparison confirmed the original 44 records were unchanged. No standing dispatcher was installed or left running by the trial.

The live trial exercised the blocked path. Only the isolated stdio fixture provided a synthetic approval to verify successful integration and final acceptance. No live approval was granted.
