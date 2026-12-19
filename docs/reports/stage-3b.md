# Stage 3B · Task readiness

**Coordinator 1.3.0 · Build `9e7c93912a73` · SQLite schema 4**

The [readiness rules](../architectur.md#task-readiness) passed the Stage 3B checks. The server enforces hard prerequisites in the assignment transaction. Reviewers choose work and send authorized Desktop prompts. The change does not launch workers automatically.

## Two branches and one integration task

In the [stdio test](../../test/stdio.test.mjs), an Orchestrator created two independent tasks and an integration task. Separate worker connections claimed both branches. The integration task retained its original prerequisite IDs throughout the retry.

| Client   | Server                        | Integration            |
| -------- | ----------------------------- | ---------------------- |
| Running  | Running                       | Waiting for both       |
| Accepted | Failed                        | Waiting for server     |
| Accepted | Requeued                      | Waiting for server     |
| Accepted | Replacement attempt in review | Waiting for acceptance |
| Accepted | Accepted                      | Ready                  |

Two independent Orchestrator connections then requested the same task for different workers. Exactly one assignment succeeded, with one attempt and one assignment event. The second request was rejected.

## Other checks

- [Store tests](../../test/dependencies.test.mjs) verified that missing inputs, self-links, cycles and out-of-scope references roll back cleanly. Acknowledging a blocker or cancelling an input leaves downstream work waiting. A SQLite trigger also rejects premature assignment by an older connection.
- [Migration tests](../../test/migration.test.mjs) covered upgrades from schemas 2 and 3 and persistence after reconnect. All 24 automated tests passed.
- Skybridge DevTools rendered seven synthetic tasks with two ready and three waiting. The filters retained the parent objective. Expanding the integration task showed queued and in-review prerequisites after refresh.
- The upgrade rehearsal and live upgrade preserved all 77 existing records across six tables. The new dependency table started empty. Integrity and foreign key checks passed.
- The installed release exposed 20 tools and both offline views. Fresh stdio connections using a disposable database verified that accepting a contract made both branches ready and accepting the last branch unlocked integration. No Desktop worker chats, reminders or live test tasks were needed.
