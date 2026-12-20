# Stage 5C · Cloud repository edits

**Trial 3 passed on 20 December 2026 with local integration and supervised recovery.** Two concurrent Workers edited separate Codex Cloud checkouts. The Director integrated their [pairing test](../../test/pairing.test.mjs) and [cancellation test](../../test/cancellation.test.mjs) after checking a deliberate conflict with the Orchestrator. The trial left the working copy’s README intact.

## Base and scope

The public [repository commit](https://github.com/larshelg/orchestrator/commit/10db62556cc7b0fd9157778a8e7fc9a590bbe884) was two commits behind local HEAD `c09bf6b`. The Mac also had uncommitted pilot changes. The Director used a clean checkout of the public base for launch, a separate disposable integration checkout, and an isolated copy of the current sources for compatibility checks. No local changes were published.

| Check | Observation |
| --- | --- |
| Cloud checkout | Each Worker reported the expected commit `10db62556cc7b0fd9157778a8e7fc9a590bbe884` and tree `754fe7f4dddc5306ad9c7af168fb80ee2c8526c6`. Desktop command output confirmed both IDs, clean initial status and Node 24.22.3. |
| Task 2 | Add a Store test for code rotation, rejection of a mismatched identity without consuming the code, successful redemption and rejection of replay. |
| Task 3 | Cancel a running attempt, preserve its progress and reject late progress, completion and failure without changing the reviewer inbox. |
| Deliberate overlap | Each Worker also changed only the first line of its own README to a different trial heading. The integration criteria required retaining the original heading. |

## What required intervention

The initial launch prompt prohibited edits without limiting that restriction to the preflight turn. Automatic approval review rejected both edits. The user authorized the changes, but the original chats did not receive a new direct user turn in the observed history. Both returned read-only proposals. The Orchestrator preserved the proposals, confirmed both Workers had stopped and recovered attempts 2 and 3. Neither proposal counted as an actual cloud edit.

With explicit user approval, the Director launched two replacement Workers. Their first prompts limited the read-only requirement to preflight and named the files and checks permitted after assignment. The local Orchestrator assigned and approved the replacements. Attempts 4 and 5 were both running by 01:35:33 UTC. Both reported progress before either completed.

- **Attempt 4** wrote the cancellation test through the initial progress update and paused with all writers stopped. The Director and Orchestrator checked the returned bytes against the saved hashes. The Worker verified both hashes again in the same sandbox before completing the assertions on the same attempt.
- **Attempt 5** applied the reviewed pairing test. Its final bytes matched the original proposal. Each sandbox showed only its assigned test and README in Git status.

This tested replacement after stopped proposals and a planned pause with real partial files. Loss of a sandbox containing unsaved changes remains untested.

## Conflict and review

The Director extracted the two small test files from Desktop command output. For each README, the Director reconstructed the single heading change against the verified base. The SHA-256 digests of all four files matched the respective cloud checks and board reports.

Applying the second full patch against the first failed at README line 1. A three-way comparison showed one conflict between the two trial headings. The Director reversed the first heading edit and applied only the second test addition. The resulting README matched the original byte for byte. The Orchestrator inspected both diffs, the conflict, the combined patch and the check logs before accepting both reports.

The combined full-index Git patch added only the two tests, totaling 59 lines. Its SHA-256 was `db937213ebb9927c29906552c7314291b71de15d3bdd3dbf11560e48962d21c5`. The Director rechecked all 83 pre-existing tracked and non-ignored working files before applying the patch. No staged changes, commits, pushes or pull requests were made in the user checkout.

## Checks and limits

| Environment | Outcome |
| --- | --- |
| Cloud Workers | Syntax and whitespace checks passed. Both offline installs lacked `zustand@5.1.0`. The cancellation test passed against TypeScript sources using a temporary in-memory resolver. The full suites ran locally. |
| Published npm base | The original 33 tests passed on rerun. With the two new tests, type checking and build passed. The existing SQLite WAL startup race appeared both before and after integration. Both new tests passed on the first combined run. A full serial rerun passed 35 of 35. |
| Current pnpm copy | The isolated baseline passed 41 tests. After integration, `pnpm check` passed 43 of 43. This code includes the [5B startup fix](stage-5b.md#local-failure-checks). |
| User checkout | `pnpm check`, `npm run typecheck` and `npm test` passed. `pnpm run verify` confirmed the existing Desktop pin, 23 tools and both offline views. |

The Director operated the disposable Coordinator identity and relayed authorized prompts. The Coordinator accepted integrated receipt 4. All three tasks were done, all four deliveries acknowledged and no attempts remained open. SQLite integrity and foreign keys passed. The test clients stopped, the private app returned to its original marker tool and Studio remained running.

See the [integration procedure](../architectur.md#isolate-edits-and-integrate-the-result) and [next trial](../improvements.md#cloud-execution-option). This trial established a supervised workflow for small text files. It did not test automatic patch transport, cloud dependency provisioning, private repositories or mixed local and cloud teams.
