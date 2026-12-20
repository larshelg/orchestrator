# Stage 5A · One cloud Worker

**Trial 1 passed on 20 December 2026 with a reviewer intervention.** A CLI-started Codex Cloud Worker claimed a task, reported a genuine blocker, resumed the same attempt and submitted evidence through native MCP calls. The local reviewer accepted the report. The user did not have to relay prompts or results.

The Director operated a disposable reviewer identity through the pinned local Coordinator MCP tools. One independent Worker ran in the cloud. This trial did not exercise an autonomous Coordinator chat, an Orchestrator, wake-up reminders or repository edits.

## Test conditions

- Local Coordinator 1.4.0, Desktop pin `bf537b2cf946`, SQLite schema 5. The [pilot initializer](../../src/cloud-pilot.ts) created a temporary database with one additional grant table. The working copy’s [Worker server](../../src/cloud.ts) and the reviewer used that same file.
- Codex CLI 0.177.4 launched one chat from an empty directory with a saved private environment and no attached repositories. Desktop resolved the returned thread on host `durable`. The Director used that thread ID for the assignment and all three follow-ups.
- One private custom MCP app reached the adapter through a Secure MCP Tunnel. The tunnel client used an approved existing runtime key by file reference. The disposable app used challenge approval and an expiring proof at the Worker interface. Account OAuth remained outside the trial.

## Tool coverage

| Worker action | Native cloud result |
| --- | --- |
| `register_session` | The Worker returned a public challenge from the assigned chat. The reviewer approved it locally for attempt 1. |
| `claim_task` | The Worker retrieved the research task and verified the reviewer. |
| `report_blocker` | Web search was unavailable. The reviewer received blocker 1 and acknowledged it. |
| `update_progress` | After receiving the missing material, the Worker resumed attempt 1. |
| `complete_task` | The reviewer received report 2 with a summary, source sections and limitations. |
| `fail_task` | Discovered in the cloud and exercised in the [local stdio tests](../../test/cloud.test.mjs) only. |

## Evidence and review

The task asked how Coordinator should handle MCP session IDs and access tokens. The Worker stopped when it could not browse. The reviewer verified the [MCP session hijacking mitigations](https://modelcontextprotocol.io/docs/2025-11-25/tutorials/security/security_best_practices) and [authorization specification](https://modelcontextprotocol.io/specification/2025-11-25/basic/authorization), supplied the relevant material and authorized analysis from those sources. The Worker explicitly disclosed that it had relied on the reviewer’s source packet.

The reviewer checked both recommendations. Each protected action needs verification independent of its session ID. A future HTTP service must verify that a token is intended for that service on each authorized request. A shared stdio tunnel credential cannot identify an individual Worker.

The reviewer matched the report to the assigned thread and attempt, checked its receipt and accepted it. SQLite recorded one attempt and the following events in order.

```text
created → assigned → claimed → blocked → ack → progress → completed → accept
```

The task ended in `done`. Both deliveries were acknowledged, the inbox was empty, SQLite integrity passed and there were no foreign key violations. The Worker returned to idle.

## Verification and cleanup

`pnpm check` passed all 37 tests. The cloud tests cover rejected sessions and proofs, approval expiry and replay, recovery and reassignment, all six actions, and duplicate or conflicting terminal reports. `pnpm run verify` confirmed the original 23 Desktop tools and two offline views. The development preview exposed the same 23 tools.

The Director stopped the Worker adapter, restored the private app’s original marker-only catalog, then stopped the probe client and verified its listener and child had exited. The existing Studio service remained running. No production board, project pin or account-wide permissions changed.

Use the [repeat procedure](../../README.md#disposable-cloud-worker-pilot) with a new database. The [next trial](../improvements.md#cloud-execution-option) should verify concurrent cloud Workers and recovery. Production use still requires account authentication and a credential path that keeps durable secrets out of model-visible tool traffic.
