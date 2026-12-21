# Development pilot · Experiments 1–11

**Research report · 21 December 2026** · [Stage 9 plan](../reports/stage-9-persistent-coordinator.md) · [Development instance](../future-work/development-instance.md)

**What worked.** A Director retrieved a reviewed research answer without joining the board. A separate Coordinator and Worker verified and applied a synthetic code change. Both live trials finished without a manual relay after setup. The second trial still needed the objective in the Coordinator's initial prompt. [Experiment 12](../reports/stage-9-persistent-coordinator.md#91--experiment-12--implementation-requests) would connect those paths.

| Evidence | What a future Director can rely on |
| --- | --- |
| [1](#experiment-1--scripted-research-handoff), [2](#experiment-2--automatic-delivery-without-a-workspace), [3](#experiment-3--director-requests-without-a-board-role) | A bounded question can be submitted and reviewed without giving the requester a board role. Text-only delivery needs explicit authorization. |
| [4](#experiment-4--recovering-an-assignment-after-restart), [5](#experiment-5--evidence-before-retrying-delivery), [6](#experiment-6--evidence-from-the-local-codex-harness) | Reconstruct the assignment from durable records. Treat an uncertain send as unresolved. The real harness offers weaker evidence than the simulated queue. |
| [7](#experiment-7--duplicate-worker-wake-ups), [8](#experiment-8--who-may-write-after-a-claim), [9](#experiment-9--matching-mcp-calls-to-turns) | A claim can select one winner. Enforcing who may write afterward needs a trusted runner. Matching turn IDs helps investigation. |
| [10](#experiment-10--live-research-delegation), [11](#experiment-11--live-implementation-and-verification) | Real Desktop pairs exercised two separate workflows on temporary boards. Neither exercised automatic service recovery. |

## Reproducing the scripted checks

Pilot commit `861706d` was merged with local Stage 8.9G in `b16bdc9`. From a checkout with dependencies installed, run `pnpm check` to build and test, then `node --test test/director-handoff.test.mjs test/research-*.test.mjs` to isolate the 40 checks. They cover the test adapters, including simulated delivery and interrupted local processes. The diagnostic harness and live Desktop sessions used temporary setup outside this suite. Their observations below are historical. Repeating them requires separate authorization.

The [component review](../reports/stage-9-persistent-coordinator.md#component-review) records what to keep, adapt or replace. Earlier next steps below describe the decision at each experiment.

## Experiments

### Experiment 1 · Scripted research handoff

**21 December 2026 · First small experiment.** Can a Worker receive a research assignment without a managed workspace? On branch `codex/development-pilot` at `fc9a298`, used the verified Stage 8 development build `af73b82cd2e1` (schema 15). The [portable MCP client](../../scripts/call.mjs) opened fresh stdio connections for two scripted identities on one temporary SQLite board. The Director stayed outside the board. Both send callbacks were simulated. No Desktop chat, provider request, live data or service change.

1. The Coordinator assigned a default-effort task with no workspace. The question was whether the Worker tool list included `claim_task` and `review_result`. The [managed delivery check](../../src/desktop-delivery.ts) produced zero prompts and zero send receipts. The task remained assigned. Registration and `get_inbox` returned no Worker messages.
2. The script supplied the attempt number once. The Worker claimed the correct task and returned the tool list as evidence. Its 12 tools included `claim_task` and omitted `review_result`. The Coordinator's 29 tools included `review_result`.
3. Repeating the identical report after reconnect returned the same receipt. The [reviewer dispatcher](../../src/dispatcher.ts) invoked one simulated reminder. The Coordinator found one report, accepted it once and finished with an empty inbox. Integrity and foreign keys passed. The script removed the temporary board. Elapsed time was 4.65 seconds including client startup.

**Decision.** For a text-only investigation, plan an explicit authorized delivery of the attempt number. [Managed Desktop delivery](../operator.md#managed-desktop-delivery) currently requires an eligible workspace. The scripted handoff tested routing and receipts. It did not test independent reasoning, live chat delivery or the value of delegation compared with direct research.

### Experiment 2 · Automatic delivery without a workspace

**21 December 2026 · Scripted prototype only.** Repeat the same question about the Worker catalog. The pass condition is one fixed prompt from two polling connections, zero manual transfers of the attempt number and one reviewed result. Ordinary text assignments must stay silent. Use the [delivery test](../../test/research-delivery.test.mjs) on the pilot branch with `pnpm check`, then `node --test test/research-delivery.test.mjs` for a focused repeat.

The scripted operator explicitly selects read-only research for a particular board, reviewer, Worker and task before assignment. The Coordinator binds that choice to the exact attempt returned by `assign_task`. Only the fixture knows this approval. The production [Desktop dispatcher](../../src/desktop-delivery.ts) still skips this case. A test-only poll checks current ownership and eligibility in a transaction, reserves the existing send receipt and releases the lock before invoking a simulated transport.

| Check | Observation |
| --- | --- |
| Unmarked task titled “Read-only research”, wrong recipient or mismatched scope | No prompt or send receipt. Text alone cannot opt in. |
| Two connections check the approved assignment | One prompt containing a fixed read-only instruction and the attempt number. No assignment contents or pairing data. |
| Real stdio Worker receives the number through the simulated prompt | Claim returned the expected criteria and settled the send. Collecting file changes failed. No managed workspace or submission was created. |
| Duplicate report and review | The same receipt came back twice. One simulated reviewer reminder, one accepted result and an empty inbox. |
| Lost transport response | The receipt remained uncertain across reconnect. No automatic resend. The old approval did not follow the Worker to a new task. |

**Correction.** The first run rejected valid approvals because the temporary directory and SQLite named the same macOS path differently. Resolving the temporary directory before binding the board fixed the positive case. The wrong-board control still failed closed.

**Verification.** Both new tests passed. In the first full run an existing cancellation test returned `cleanup` instead of `cancelled`. All 13 focused verification and research tests then passed, and a repeat of `pnpm check` passed all 198 tests without changing the cancellation check. The intermittent cause is unresolved. The pilot leaves the application bundle unchanged.

**Limits and next decision.** The two identities, approval and transport were scripted. The MCP processes, claim, report, review and temporary SQLite boards were real. No Desktop chat, provider request, installation or persistent service was involved. The test demonstrates delivery and the absence of managed file submission. A prompt cannot prevent a same-account process from editing local files. Before any live use, decide how to bind the research scope through claim, prevent a late workspace attachment, handle revocation and reconcile uncertain sends. Keep explicit delivery for today's text-only tasks.

### Experiment 3 · Director requests without a board role

**21 December 2026 · Scripted prototype.** Can a Director ask a research question, disconnect and retrieve the reviewed answer without joining the development board? The [handoff test](../../test/director-handoff.test.mjs) gives the Director two operations, `submit` and `status`. The fixture binds the requester and Coordinator to the connection. The Director chooses which tool names to check from a short list. The Coordinator decides whether to delegate, selects the Worker and retains review authority.

```mermaid
sequenceDiagram
    participant D as Director
    participant Q as Request channel
    participant C as Coordinator
    participant W as Worker
    D->>Q: Submit question with request ID
    Note over D,Q: Director disconnects before the reply
    D->>Q: Resubmit the same question and ID
    Q-->>D: Submitted once
    C->>Q: Reserve the pending request
    C->>W: Assign one read-only investigation
    W-->>C: Report the Worker tool catalog
    D->>Q: Check status
    Q-->>D: Awaiting review
    C->>C: Check catalog and accept the report on the board
    D->>Q: Reconnect and check status
    Q-->>D: Return only the requested visibility checks
```

**Result.** The real Worker MCP catalog exposed `claim_task` and omitted `review_result` and `apply_integration`. The scripted Coordinator compared the whole catalog with the expected Worker allowlist before accepting. The Director received those three answers only after acceptance. The board recorded two sessions, one task, one attempt, one assignment prompt receipt, one reviewed report and zero workspaces. Only the Coordinator received a simulated reminder.

| Interruption or invalid request | Observed behavior |
| --- | --- |
| Director lost the submission reply or repeated a completed request | The same identity, ID and question returned the existing state. Changing the question under that ID failed. |
| Another requester knew the ID, or a caller supplied routing fields, requested the board or tried to review | The channel returned `unavailable`. No private report, notes or routing details crossed the channel. |
| Coordinator requeued the report | The Director saw `needs_attention` with no stale evidence. |
| Coordinator lost the reply after `assign_task` succeeded | Reconnecting left one assigned attempt, zero sends and `needs_attention`. Retrying created no duplicate. |

**Recovery gap.** The original Experiment 3 fixture reserved the request before creating a task but saved both IDs only after assignment returned. A lost reply leaves the board ahead of the request record. Experiment 4 below tests how to close that gap. The original replay check still demonstrates what happens without a recovery scan.

**Limits.** This is a trusted in-process channel with a test-only table on a disposable SQLite board. It uses the [shared delivery fixture](../../scripts/research-fixture.mjs) from Experiment 2. Identity, judgment and Desktop delivery were scripted. The experiment adds no installed endpoint, authentication or filesystem isolation. It tests one structured question. Free-form research and the value of a live team remain open. After building, repeat both experiments with `node --test test/research-delivery.test.mjs test/director-handoff.test.mjs`.

### Experiment 4 · Recovering an assignment after restart

**Scripted pilot on 21 December 2026.** The Coordinator can resume the original investigation after losing a successful `assign_task` reply. The Director stays outside the board. Recovery needs two separate decisions. Can the board prove which attempt belongs to this request? Is there evidence that delivery has already started?

The [handoff test](../../test/director-handoff.test.mjs) now saves the task ID, intended Worker and read-only scope before assignment. It discards the successful MCP reply and closes the original reviewer connection. Each [restart process](../../scripts/research-restart.mjs) gets the disposable board location and reviewer identity. It discovers the pending request itself. The normal path and recovery path now use the same transaction to bind the attempt and reserve delivery. Sending happens after commit.

```mermaid
flowchart TD
    A[Reopen the development board] --> B{Can we prove the original assignment?}
    B -->|No| C[Flag for inspection]
    B -->|Yes| D{Existing delivery receipt?}
    D -->|Sending or uncertain| C
    D -->|Queued or received| E[Observe the existing attempt]
    D -->|None| F[Recheck scope and reserve under one write lock]
    F -->|Reservation won| G[Send one fixed prompt]
    F -->|Another process won| E
    G --> E
    E --> H[Coordinator reviews the report]
    H --> I[Director retrieves the accepted answer]
```

**What happened.** Two independent processes each saw the same pending request before either could reserve it. Both then tried to resume it. The board ended with one task, one attempt, one delivery receipt and one reviewed report. A separate file recorded one simulated prompt to the intended Worker. The Director received only the accepted catalog answer. Three additional isolated race repeats produced the same outcome.

| Interruption or changed condition | Observed result after restart |
| --- | --- |
| Task creation reply lost, or task saved before assignment | One queued task. No new task, attempt or send. Inspection required. |
| Assignment committed, reply lost | Recovered the sole matching attempt. No second assignment or manual transfer of its ID. |
| Binding failed after reserving delivery inside the transaction | Both writes rolled back. A fresh process sent once. |
| Scope revoked, criteria changed, intended Worker mismatched or same Worker reassigned to the task | No prompt. The replacement had a different attempt even though the Worker matched. |
| Sender killed immediately before the simulated send | Zero external prompts. The board retained generation 1 in `sending`. |
| Sender killed immediately after the simulated send | One external prompt. The board retained the same state. A later Worker claim confirmed receipt. |

**Why automatic recovery stops here.** The last two cases were indistinguishable on the board. Aging the reservation by 61 seconds and restarting two more processes caused zero repeat sends in either case. A timeout cannot prove that the prompt was lost. Wait for a claim or inspect external delivery evidence before considering an explicitly authorized retry. The fixture's effects file is an independent test observation. Recovery never reads it.

**Evidence and limits.** After the build, run `node --test test/director-handoff.test.mjs test/research-delivery.test.mjs`. The first run of the new cases failed because the readiness assertion compared the full Node IPC argument list with a single count. Checking the count fixed the test harness. All 11 focused checks and all 207 tests in `pnpm check` passed on build `af73b82cd2e1` (schema 15). A second disposable checkout combined the four pilot scripts and tests with Stage 8.9G at `488b991`. All 216 tests passed there on build `541de60a428d`. SQLite, the MCP processes, the competing restart processes and the sender terminations were real. The lost assignment reply was injected at the client. Reviewer judgment, identity and delivery were scripted. No live chats, installed recovery service, production schema change or general guarantee of exactly-once delivery.

**Next question.** Can a reviewer resolve an uncertain delivery with evidence, authorize a single retry only when non-delivery is confirmed, and prevent a late claim or a second reviewer from authorizing another send?

### Experiment 5 · Evidence before retrying delivery

**Scripted pilot on 21 December 2026.** Two processes acting for the same authorized Coordinator inspected the same rejected delivery before either acted. One reserved the retry and made one transport call. In a separate run the Worker claimed the task between inspection and authorization. Both reviewers then stopped. Three additional repeats of both races gave the same counts.

**What counts as evidence?** The [simulated queue](../../scripts/research-reconcile.mjs) uses a separate disposable SQLite file. Its key binds the board, request, Coordinator, Worker, task, attempt, purpose, generation and exact prompt. The queue can accept that key or permanently close it without acceptance. Only the first operation can succeed. Closing a key prevents a delayed sender from enqueueing it later. A missing entry alone says nothing about a send still in flight.

```mermaid
flowchart TD
    A[Unconfirmed assignment] --> B{Worker claimed it?}
    B -->|Yes| C[Received. Do not retry]
    B -->|No| D{Queue evidence for this exact send}
    D -->|Accepted| E[Record queued and wait for claim]
    D -->|Missing or inconsistent| F[Keep for inspection]
    D -->|Permanently closed without acceptance| G{Reviewer approved this first delivery key?}
    G -->|No| F
    G -->|Yes| H[Recheck eligibility and receipt under the board lock]
    H -->|Changed or guard active| I[Stop and read current state]
    H -->|Still eligible| J[Record decision and reserve generation 2 together]
    J --> K[Send once after commit]
    K -->|Reply lost| L[Reconcile the second key. No third send]
```

| Test | Observed outcome |
| --- | --- |
| Queue accepted the original prompt but the reply was lost | Recovered `queued` with zero retries. The Worker claim advanced it to `received`. |
| Missing evidence, fabricated outcome, wrong approval, revoked scope or active 60-second guard | Zero retries. Waiting longer never established absence. |
| Reviewer decision write failed | SQLite rolled back the reservation. Nothing was sent. |
| Two reviewers competed after confirmed non-delivery | One retry, one accepted prompt and one reviewed result on the original attempt. The original delayed send was rejected. The Director retrieved the answer without joining the board. |
| Worker claimed before authorization or during the retry | An earlier claim prevented the retry. A claim during the send survived a late transport error. |
| Retry reply lost | A positive second receipt restored `queued`. A second rejection left the case for inspection. Neither allowed a third send. |

**Verification.** The [handoff tests](../../test/director-handoff.test.mjs) count calls before queue deduplication. Repeat with `node --test test/director-handoff.test.mjs test/research-delivery.test.mjs` after building. All 20 focused checks and 216 tests on the pilot branch passed. A disposable checkout of `main` at `c49c324` with the five pilot files added passed all 225 tests on build `541de60a428d`.

**Live boundary.** The queue's permanent rejection is an experimental assumption. The installed `codex-cli 0.177.4` help for `codex queue` lists no option to look up or close a delivery key. The tests used real SQLite transactions, independent processes and MCP task operations with scripted decisions and delivery. They establish no guarantee about Desktop or a claim arriving between the last board check and a real external send. Follow the [operator procedure](../operator.md#managed-desktop-delivery) for live work. Keep an uncertain send on hold until the sender has stopped, absence is verified and a retry is authorized.

**Next question.** What can a live reviewer establish using only existing board and Desktop evidence? Test a conservative workflow without the simulated queue's permanent rejection. Count which cases resolve through a claim and which still require human inspection.

### Experiment 6 · Evidence from the local Codex harness

**21 December 2026 · Two authorized disposable threads.** The installed harness can help locate a prompt across restarts. It accepted duplicate sends under the same client message ID. Keep automatic resends disabled when delivery is uncertain.

**Setup.** Used `codex-cli 0.177.4`, an isolated home, a private working directory, a local scripted Responses provider, two paginated threads and one temporary Coordinator board. A Unix socket proxy timed out during initialization before any thread was created. The stdio app-server worked. The queue, turn history, CLI and SQLite operations were real. The provider returned fixed acknowledgments. Scripted MCP clients performed the Worker claims. The installed Desktop UI, other chats, account credentials, paid models and live board were outside the trial.

```mermaid
flowchart TD
    A[Lost sender response] --> B{Current Worker claimed the attempt?}
    B -->|Yes| C[Board receipt is received]
    B -->|No| D[Inspect the authorized thread queue and turn history]
    D --> E{One exact client ID and prompt match?}
    E -->|Pending| F[Observe queued work]
    E -->|In history| G[Inspect the turn and wait for a claim]
    E -->|No or ambiguous| H[Hold for review]
    F --> I[Recheck the board before acting]
    G --> I
    H --> I
```

| Observation | Result on this installation |
| --- | --- |
| CLI receipt | `codex queue` printed the queue entry ID. The [current sender](../../src/dispatcher.ts) discards stdout. The printed ID was absent from the persisted turns inspected. |
| Queue to history | For all three CLI submissions on the second thread, `QueuedSubmission.clientUserMessageId` matched the persisted user message's `clientId` after restart. An unloaded thread retained pending entries across server restarts. Resuming drained them. |
| Duplicate IDs | On a loaded thread two identical submissions and a third with changed text under one client ID produced three completed turns. On an unloaded thread two identical pending submissions had distinct queue entry IDs. |
| Deletion | After both pending duplicates were removed, the queue and history had no matching observation. A delayed submission with the same client ID was accepted again. Deletion does not implement Experiment 5's permanent rejection. |
| Board versus harness | Dropped a successful response for each of two research assignments. The built CLI sender left only a text match. A client ID saved before experimental submission located the other prompt in the queue and later in history. Both turns completed. Both generation 1 board receipts stayed `uncertain` through Worker registration. Each changed to `received` on its own `claim_task`. No retry was needed. |

**Decision.** Use a recorded client ID to investigate delivery. A match does not prevent duplicates or prove execution. A queue entry can move into history between reads. Missing data, repeated IDs and text-only matches cannot authorize a resend. Recheck the exact attempt on the board and follow the [uncertain delivery procedure](../operator.md#managed-desktop-delivery). No production transport or policy changed.

**Repeatable checks.** The [read-only observer](../../scripts/research-evidence.mjs) takes a caller-supplied reader for one authorized thread. It requests `thread/queue/list` and `thread/turns/list` with full turn items and bounded pagination. It returns a classification without changing receipts, sending messages or exposing thread contents. [Regression tests](../../test/research-evidence.test.mjs) use synthetic pages. Run `node --test test/research-evidence.test.mjs` to repeat them. All 23 focused experiments and regression checks passed. The full suite passed 219 tests on the pilot branch and 228 in a disposable copy of `main` at `c49c324` with the seven pilot files added.

**Rechecking another harness version.** Compare local schemas generated by `codex app-server generate-json-schema --out <dir>` with a separate export using `--experimental`. Queue methods appeared only in the experimental export here. With fresh chat authorization, isolate the home and provider again. Record the client ID before `thread/queue/add`, inspect an unloaded thread, restart, resume, then compare the exact user item and the board claim. Use one-item pages to exercise cursor handling. Check duplicate submissions only on synthetic work. Remove the temporary home and receipts afterward. No thread IDs, transcripts or credentials are needed in this report.

**Next question.** If a duplicate wake-up reaches a Worker, can we show that only the first turn acquires the assignment and performs work? Test simultaneous claims, a duplicate after completion and an interrupted first claimant before considering a change to delivery policy.

### Experiment 7 · Duplicate Worker wake-ups

**21 December 2026 · Pilot result.** The board accepted one claim when two connections raced. One synthetic action ran when both followed the [scripted Worker rule](../../scripts/research-wakeup.mjs). A second connection using the same Worker identity could still update progress and submit a report after losing the claim. A unique claim alone cannot guarantee one execution.

**One isolated Codex thread.** On `codex-cli 0.177.4`, submitted the same prompt and client message ID three times. Held the first turn after its claim and queued a second. After 600 ms the second entry was pending and only one provider request was active. Released the first turn, accepted its report after the second turn finished, then submitted the third copy. The harness emitted three alternating start and completion pairs. All three turns reached the scripted loopback provider. The provider invoked the Worker rule on a fresh MCP connection per turn. The first performed the action. The other two observed the report and stopped. The board ended with one claim, one terminal report and an accepted task. The isolated action log had one line.

```mermaid
flowchart TD
    A[Assignment wake-up] --> B{Inspect the exact attempt}
    B -->|Stale or already reported| C[Stop]
    B -->|Running or blocked| D[Reconcile with reviewer]
    B -->|Assigned| E{Fresh claim confirmed?}
    E -->|Denied or reply lost| F[Stop and inspect]
    E -->|Yes| G[Check reviewer and scope]
    G -->|Match| H[Perform the action and submit evidence]
    G -->|Mismatch| C
    H -->|Interrupted| D
    D -->|Verified stopped and no effects| I[Reviewer can assign a new attempt]
    D -->|Effects uncertain| J[Hold for an owner decision]
```

**Independent MCP tests.** Each action appends a line to a temporary file with no duplicate suppression. Count lines independently of board events. The [crash actor](../../scripts/research-interrupt.mjs) runs in a separate process. The test verifies termination and closes the connection before reviewer recovery.

| Case | Observed outcome |
| --- | --- |
| Two Worker servers both inspected the assigned state before either claimed | One claim succeeded, one was denied, one action and one report. Three additional race repeats agreed. |
| Duplicate during review and after acceptance | Same receipt and one action throughout. |
| Committed claim with lost reply | The next connection saw a running attempt. Zero actions. No automatic takeover. |
| Worker killed after claim, before action | The duplicate waited. After verifying exit and zero effects, the reviewer requeued the task. A fresh Worker completed a new attempt. The old attempt rejected late progress. |
| Worker killed after action, before reporting | Same running state and received delivery as the prior crash. One action already existed. The reviewer marked effects uncertain, which blocked reassignment and escalated for inspection. |
| Control deliberately ignored the stop rule | The losing connection submitted progress and a completion with zero actions. The original connection's conflicting report was rejected. The control report remained unaccepted. |

**Boundary.** The control used the same trusted Worker identity on two connections. The [store](../../src/store.ts) checks the Worker and current attempt. It does not distinguish two turns using that identity. No cross-Worker access was tested here. The Codex queue was real. Decisions and MCP calls were scripted. The observed serialization applies to the tested thread and build. Keep uncertain sends on hold and verify effects independently.

**Repeat.** After building, run `node --test test/research-wakeup.test.mjs` for the [six checks](../../test/research-wakeup.test.mjs). These create no Codex chats. Repeating the harness portion requires fresh chat authorization and an isolated provider as in Experiment 6. All 29 pilot checks passed. The complete suite passed 225 tests on the pilot branch and 234 in a disposable copy of `main` at `c49c324` with the ten pilot files added.

**Next question.** Can the board require proof of the successful claim on subsequent writes while preserving legitimate follow-ups, reviewer-approved recovery and read-only inspection? Test the losing connection, stale proof after replacement and a legitimate reconnect. External effects would still need their own protection.

### Experiment 8 · Who may write after a claim?

**21 December 2026 · Scripted pilot.** A claim token alone was insufficient. A second execution under the same Worker identity could use a copy to submit a report. Adding a private execution handle let the trusted runner distinguish the two executions, reject the copy and transfer the assignment on a legitimate reconnect.

The [pilot adapter](../../scripts/research-claims.mjs) uses the existing Store on disposable SQLite boards. It generates a random token when acquiring an attempt and stores only hashes of the token and the runner's execution secret. The runner keeps the originals outside the Worker prompt and tool results. The board grants permission inside the transaction that changes the attempt or saves a submission. Test-only SQLite triggers also check the unmodified write path. An unmodified Worker MCP client could still inspect its attempt.

```mermaid
flowchart TD
    A[Trusted runner starts an execution] --> B{Fresh claim committed?}
    B -->|No| C[Stop and inspect]
    B -->|Yes| D[Runner retains token and private execution handle]
    D --> E{Current attempt and both proofs match?}
    E -->|No| C
    E -->|Yes| F[Commit the authorized write]
    F --> G{What happens next?}
    G -->|Continue| E
    G -->|Authorized reconnect| H[Replace token and execution handle together]
    H --> E
    G -->|Finish, cancel or abandon| I[Retire both proofs]
```

| Case | Observed outcome |
| --- | --- |
| Two independent processes saw the same assigned attempt | One winner, one denial, one progress event and one report. Three additional races agreed. |
| Copy of a bearer token | The control accepted the second execution's progress and report. The bound version rejected the same operations. |
| Missing or wrong proof and ordinary MCP writes | No unauthorized progress, blocker, failure or completion was committed in the tested cases. Read-only inspection remained available. |
| Blocker, reviewer reply and reconnect | The trusted runner transferred the claim to a fresh handle and replaced its token atomically. The old connection could not continue, even with a copy of the new token. The new connection resumed without a second claim. |
| Lost claim response | Inspection could not recover the private token. After verifying stoppage, a reviewer requeued the work. The same Worker needed a fresh attempt and a new claim. |
| Failure during claim or progress | The claim, delivery state and temporary write permission rolled back together. Cancellation and terminal outcomes invalidated old credentials. |
| Workspace submission | A local process could still change the disposable file. Unauthorized checkpoint and final submissions failed. The authorized execution could save both. |

**Correction during the trial.** The first submission check also rejected a reviewer's legitimate checkpoint restore. The replacement had no claim yet. The corrected fixture allows the initial, nonfinal copy of the exact saved checkpoint from the abandoned attempt on the same task. The existing workspace checks still validate reviewer, base and paths. New submissions require the replacement's own claim. The source file stayed unchanged.

**Limits.** This tests selected board writes with trusted local processes. The execution handle is an in-memory fixture assumption. The [current Desktop server](../../src/server.ts) identifies a thread. This experiment did not establish an independent, trusted identity for each turn, recover a lost runner secret or authenticate a real reconnect. Someone with both proofs or direct database access is outside this model. Message handling, arbitrary file writes, external calls and exactly-once execution are outside the guarantee. Keep the existing live recovery procedure.

**Verification.** Build first, then run `node --test test/research-claims.test.mjs` for the [nine cases](../../test/research-claims.test.mjs). All 38 pilot checks passed. The full suite passed 234 tests on the pilot branch and 243 in a disposable checkout of `main` at `c49c324` with the twelve pilot files added. No Codex chats, paid providers, migrations of existing boards or release changes.

**Next question.** Can a trusted runner keep the claim private and grant a follow-up only to the intended execution when two turns share a Desktop thread? Test which identity the transport supplies independently of prompt text. If that identity is unavailable, keep continuation under explicit reviewer control.

### Experiment 9 · Matching MCP calls to turns

**21 December 2026 · Local harness and scripted replay.** Can a runner distinguish two turns on one Worker thread? On `codex-cli 0.177.4`, yes. Does that prove who may continue the assignment? That remains open.

One disposable app-server thread used a scripted loopback provider and a recording MCP tool. A calibration call exposed a gap in our first measurement. Looking only at top-level fields missed the turn ID. With the nested object included, six calls across three measured turns matched the saved history from `thread/turns/list`. We repeated the prompt and client message ID, then resumed the thread for a separate follow-up after a restart.

| Observation | Use in the pilot |
| --- | --- |
| The thread and session IDs stayed constant across all six calls. | Check the Worker identity against the selected thread. |
| Each pair shared one `_meta["x-codex-turn-metadata"].turn_id`. The three turn IDs differed. | Compare the call with a turn selected independently by the controller. |
| Each top-level `callId` differed. | Detect repeats within one active selection. |

The [test adapter](../../scripts/research-claims.mjs) matched all six projected calls and rejected three cross-turn comparisons. [Scripted checks](../../test/research-claims.test.mjs) covered missing or inconsistent metadata, repeat calls, closure and explicit transfer. Even a correctly matched follow-up lacked permission to write until the controller rotated both proofs from Experiment 8. The old proof then failed.

**Limit.** This is correlation on one CLI version. A caller able to supply matching fields could reproduce them. We did not establish an authenticated source for the fields, durable replay detection, automatic recovery or equivalent metadata on the portable Desktop client. The diagnostic tool and temporary home were removed. No paid account was needed.

### Experiment 10 · Live research delegation

**21 December 2026 · Two local Desktop chats.** The Director submitted a four-item visibility question through the [research channel](../../scripts/research-channel.mjs). A real Coordinator selected the pending request. A waiting Worker received it without a workspace and queried the actual Worker tool catalog. The Coordinator compared all 12 sorted names against the [role rules](../../src/desktop-catalog.ts) and the [tool list](../../scripts/tools.json) before accepting.

```mermaid
sequenceDiagram
    participant D as Director
    participant Q as Research channel
    participant C as Coordinator
    participant W as Worker
    D->>Q: Submit four tool names
    C->>Q: Read the pending request and delegate
    C->>W: Dispatcher queues the assignment
    W->>C: Claim and report the discovered catalog
    Note over C: Dispatcher queues one inbox reminder
    C->>Q: Review the full list and accept on the board
    D->>Q: Read status for the original request
    Q-->>D: Accepted with four visibility answers
```

The Director observed `submitted`, `in_progress`, `awaiting_review` and `accepted`. Only the reviewed projection returned through the channel. The Worker saw `claim_task` and `complete_task` and could see neither `review_result` nor `apply_integration`. The result matched the Director's independent reading. The board contained two sessions, one request, one attempt and zero workspaces. No Director registration or pairing was needed.

**Judgment.** A direct lookup would have answered this small question. Delegation added a runtime observation and a separately reviewed record. The experiment gives no evidence of a speed or cost advantage.

### Experiment 11 · Live implementation and verification

**21 December 2026 · Two fresh local Desktop chats.** The Director gave the Coordinator a bounded objective in its initial prompt. The research channel only accepts catalog questions. Implementation intake still required a separate prompt.

A disposable Git project parsed seconds and minutes. Two baseline tests passed and the new whole-hours test failed. The Coordinator checked the base and assigned only `duration.mjs` in a managed worktree. The Worker added canonical integer hours, ran `node --test duration.test.mjs`, sealed the file and reported that all writers had stopped.

The Coordinator inspected the change, built a separate candidate and ran the approved host check. The receipt recorded exit code zero, confirmed cleanup and the same digest for the submitted input and candidate (`254dd452d4bd…`). The Coordinator then accepted, applied to the disposable source and retired both workspaces. The Director confirmed the applied file hash, unchanged test file and removal of both linked worktrees.

**Independent verification.** All three tests passed on the applied copy. A separate check passed 390 cases. For each of seconds, minutes and hours it checked integers 0 through 119 and four values around or above the safe integer boundary using an integer arithmetic reference. It also rejected 18 malformed or non-string inputs.

| Board measurement | Research | Implementation |
| --- | ---: | ---: |
| Assignment to claim | 20 s | 17 s |
| Assignment to acceptance | 37 s | 67 s |
| Assignment to application | No files | 71 s |
| Queued assignments / reviewer reminders | 1 / 1 | 1 / 1 |
| Manual relays, retries or corrections after setup | 0 | 0 |

**Scope of the two live trials.** The Director prepared fresh boards, launched and instructed four chats, selected the waiting Workers, configured temporary portable MCP wrappers and started a bounded dispatcher for each pair. Both used the Trusted pilot build on the same Mac. The dispatcher queued an assignment and a reviewer reminder, then exited. Each assignment had one receipt and each reminder was acknowledged. The times exclude setup and independent checks. Eight Desktop turns completed. Billing was not measured. The chats remain. The temporary boards passed integrity and foreign-key checks and were removed with the fixtures.

The live trials used thread identity. They did not enforce the experimental turn guard, test concurrent Directors, establish service recovery or run against a production board. The test-only channel and dispatch setup require a trusted local operator. The installed release was unchanged.

**Regression checks.** After building, run `node --test test/director-handoff.test.mjs test/research-*.test.mjs` for the 40 scripted checks. The full `pnpm check` passed 236 tests on the pilot base `fc9a298` and 245 in a disposable copy of `main` at `c49c324` with the 13 pilot scripts and tests. These commands create no Desktop chats. Repeating the live trials requires separate authorization.
