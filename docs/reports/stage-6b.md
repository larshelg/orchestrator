# Stage 6B · Worker reasoning and reviewed retries

**20 December 2026 · Local effort verified · Cloud effort unverified**

The [reviewer workflow](../../README.md#worker-reasoning) changed the reasoning setting on an existing local Worker. A fresh attempt supplied the missing analysis while the original evidence stayed available. The same requests reached a cloud Worker, but the harness returned no reasoning level.

## Controlled exercise

With the user's permission, the Director created one local Desktop chat and one repository-free cloud chat. Both were text-only Workers. The Director used a disposable SQLite board and the candidate stdio tools to simulate the Coordinator, relay assignments and record the Workers' responses under their assigned IDs. The Workers did not operate the board, edit files or use a tunnel. No live Orchestrator was involved.

Both tasks required an explanation of normal delivery and a race where dispatcher A queues a reminder and crashes, B retries after lease expiry, the reviewer accepts, and B returns late. Each first prompt deliberately requested only the normal case. The reviewer requeued the incomplete response with the missing race as the reason and selected High. The second prompt made the missing case explicit and supplied the lease and acknowledgment rules.

| Worker | Attempt | Requested | Desktop reported | Decision |
| --- | ---: | --- | --- | --- |
| Local | 1 | Medium | Medium | Requeue at High |
| Local | 3 | High | High | Accept |
| Cloud | 2 | Medium | Unknown | Requeue at High |
| Cloud | 4 | High | Unknown | Accept the reasoning exercise only |

Both retries correctly described a single acceptance, an acknowledged delivery, a late write rejected by the lease guard and no further retry. Each review was replayed with identical inputs. The board ended with two tasks, four attempts, two requeues and two acceptances. This tests reviewer control and evidence retention. The planned omission and extra information on retry prevent drawing conclusions about answer quality or cost from the effort change.

## What the harness exposed

- **Local Desktop.** The initial waiting turn used Medium. For each assignment the Director applied the returned thread ID and `thinking` to `send_message_to_thread`, then checked the sent turn ID against `read_thread` before the next turn. The same thread reported `gpt-6.3-astra` with Medium and then High. Settings are a snapshot of thread metadata at inspection time.
- **Codex Cloud.** CLI 0.177.4 rejected the local `model_reasoning_effort` override with `--cloud` before creating a session. The Director launched one waiting thread without the override from an empty directory. Desktop accepted both assignment turns on host `durable`. The model was `gpt-6.3-astra`, and `reasoningEffort` was null on both reads. The reviewer recorded each model and turn ID with a null observed level. A successful send cannot prove that the cloud runtime applied the requested level.
- **Limits.** Local CLI arguments were checked in tests. The live setting change used Desktop. Other model and level combinations, verified cloud enforcement, autonomous reviewer selection and switching to a replacement chat in a live trial remain untested.

## Verification and deployment

The cloud result prompted a change during the trial so the reviewer could record a known model with unknown effort. The final working build `bb66a531225e` reopened the trial board and preserved all four observations. [Store tests](../../test/reasoning.test.mjs) check delegated limits, authority, missing evidence, conflicting replays, replacement attempts and the upper bound. [Independent stdio clients](../../test/stdio.test.mjs) exercised reconnection and review replay. [Migration tests](../../test/migration.test.mjs) upgraded a populated schema 7 fixture with pending evidence and preserved the board. The first full run exposed a change to the legacy receipt shape. The retry reason now appears separately for authorized reviewers.

`pnpm check` passed lint, formatting, TypeScript, build and 78 tests. The Skybridge preview used an in-memory board with four synthetic assignments. The Active filter, expanded tasks and refresh showed the delegated range, matching settings, a mismatch and an unverified level. The browser reported no console errors. The preview was closed and stopped.

During the trial the candidate had 31 tools and schema 8. The installed release remained on `ebde56282630` with 30 tools and schema 7 until the separate upgrade below. The two authorized trial chats remain.

## Installation and live board verification

The authorized upgrade reproduced build `bb66a531225e` with 78 tests passing. No dispatcher was running. A private SQLite backup captured committed changes including the write-ahead log. The backup and previous project configuration were made read-only. The staged release first upgraded a separate copy. The live database still matched the backup immediately before activation.

The project pin now selects `bb66a531225e` with project-only workspace access preserved. On both the rehearsal copy and the upgraded live database, all original columns matched by primary key across ten tables. All seven new reasoning fields started null. SQLite integrity and foreign key checks passed. Snapshots opened for all three Coordinators and the Orchestrator. Four blocked attempts stayed open and three tasks stayed done.

| Sessions | Tasks | Attempts | Messages | Deliveries | Events | Total |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 10 | 7 | 7 | 7 | 7 | 39 | 77 |

The dependency, workspace, submission and integration tables remained empty. A fresh `pnpm run verify` checked all 31 tools and both offline views. A separate synthetic board exercised the installed Medium to High retry and replayed both decisions, yielding two attempts and one acceptance. No synthetic work was submitted to the live board.

At activation the Director chat still loaded `ebde56282630`. After the [Desktop restart](../../README.md#install-and-reload), native `get_server_info` reported `bb66a531225e` for the loaded, on-disk and configured builds with `reloadRequired` false. The chat exposed all 31 tools, including `record_worker_settings`, the `effort` option on `assign_task` and `nextEffort` on `review_result`.

## Completed checklist

Keep the Director on Astra High. Let the Coordinator choose reasoning effort for each Worker assignment. For delegated work, the Coordinator sets the permitted range and the Orchestrator selects a level within it as the assigned reviewer. Leave the current default in place when no level is specified.

- [x] **At assignment**, pass the selected effort to the Worker launch or resume command. Record the model, requested level and level confirmed by the harness on each attempt. Check local and cloud support separately. Surface unsupported or unverified settings to the reviewer.
- [x] **At review**, compare the result with the acceptance criteria. If deeper reasoning could resolve a specific gap, explain the gap and select a higher supported level. For example, a Worker at Medium might verify normal delivery but miss a race between lease expiry and acknowledgment. The reviewer could request a High retry targeting that race. Missing permissions or inputs still require a blocker.
- [x] **On retry**, use `review_result` with `requeue`, then `assign_task` for a fresh attempt on the same task. Preserve the original evidence, reviewer, scope and criteria. Reuse the Worker chat when it supports the change, or use an authorized replacement. Require a new review before any further increase. At the highest permitted level, report the unresolved gap.
