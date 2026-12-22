# A local Coordinator driven through ACP

**Research complete · Autonomous ACP orchestration frozen** · 22 December 2026 · [Research index](README.md)

**User decision.** Keep work on a dedicated ACP Coordinator or Orchestrator paused. The [chosen direction](../architectur.md#coordinator-delivery) uses a hosted dot with MCP Events, avoiding a second reviewer runtime and its process supervisor. Existing ACP **Workers**, local Desktop reviewers and delivery remain supported.

**What survives the freeze.** The [live review](#delegated-arithmetic-review) showed that delegated reasoning can work. The [resource observation](#live-resource-observation) left an unexplained stall. The [three offline interruption cases](#combined-reviewer-restart) showed why a replacement must reconcile committed decisions and unresolved sends before claiming a reminder. Keep these findings for any reviewer host. Live unattended recovery remains unverified.

**Can our dispatcher start a local review turn through Agent Client Protocol (ACP)?** Yes. After a scripted delivery test, a live MiniMax Orchestrator [caught a bad report and requested a correction](#delegated-arithmetic-review). A Desktop Coordinator retained final acceptance. One live run timed out and one passed. [Stage 15.1](../plans/stage-15-local-mcp-events.md#151-host-subscription-test) remains blocked because Desktop must itself subscribe in that experiment.

## What we can reuse

The [Stage 6H trials](../reports/stage-6h-acp-adapters.md#harness-checks) used real OpenCode with scripted model responses. Our [ACP client](../../src/acp-stdio.ts) can send a prompt and observe a turn. Today the [Worker server](../../src/acp-worker.ts) scopes tools to one attempt. A Coordinator would need a separate reviewer identity and authorized inbox access. Keep the Worker grants unchanged.

The [runner](../../src/acp.ts) waits 500 ms between empty job checks. The [Desktop reminder loop](../../src/cli.ts) checks the reviewer inbox every two seconds. These loops serve different jobs. ACP gives us a way to start a turn once we know work is due. It leaves the [service](persistent-coordinator-service.md) responsible for detecting that work and recovering missed reviews. A local agent still needs the Mac online.

The [dispatcher](../../src/dispatcher.ts) already accepts a send function in `pollInbox`. The research fixture supplied an ACP prompt there instead of queuing a Desktop message. [ACP session setup](https://agentclientprotocol.com/protocol/v1/session-setup) lets the client supply the MCP server. [OpenCode](https://opencode.ai/docs/cli/acp/) runs one prompt at a time in a session. A new session can pick up outstanding mail from the board without replaying history.

## Read-only delivery trial

**22 December 2026 · Local development build at `ff3c2f4`.** Node 26.7.0, OpenCode 1.18.18, ACP v1 and MCP SDK 2.6.0. A temporary Node driver used the real Store and dispatcher with a controlled clock. Separate connections wrote synthetic reports and checked delivery on one disposable SQLite file. Each private OpenCode process connected to a temporary stdio MCP server offering only `get_inbox`. That server fixed the reviewer identity at launch and used `PRAGMA query_only=ON` for its Store connection. The tool returned only message IDs and synthetic bodies.

The driver sent the existing fixed reminder via `session/prompt`. A loopback provider used the [scripted response helper](../../scripts/acp-fixture.mjs) to request the tool, check which markers came back and end or interrupt the turn. No credentials, external model calls or Desktop chats. The driver supplied identities, polling times and all decisions. The installed Worker adapter and its provider relay remained unchanged.

| Step | Observed in each successful run |
| --- | --- |
| Only an unrelated report was pending | No prompt for the target reviewer. |
| Two reports arrived for the reviewer | One turn read both. The other marker was absent. Both reports remained pending review. |
| Advance the board clock to the first retry | No send at 119,999 ms. At 120,000 ms the same session read both reports again. The driver cancelled the turn after the read and treated cancellation as a failed send. |
| Close OpenCode and start a fresh profile | No send at 299,999 ms after cancellation. At 300,000 ms a new session read both reports without prior chat history. |
| Fixture accepted the reports, then advanced another 900,000 ms | No further prompt. The unrelated report remained pending. |

The first run used an unrelated board as the control. The repeat delegated one objective and used the same board owner's separate inbox as the control. The [Store](../../src/store.ts) rejected the initial delegated setup because its research assignment flag requires a direct Desktop Worker. The repeat used ordinary synthetic assignments and kept the reviewer tool read-only. Each successful run used seven explicit polls, three ACP turns, six scripted provider requests and two sequential OpenCode profiles. These were controlled retries. No continuous service, autonomous acceptance, abrupt crash or isolation from hostile code was tested.

## A long turn can outlast the send lease

**Separate timing test.** Hold the first send callback open on one SQLite connection. On a second connection, poll for the same reviewer after 29,999 ms and again at 30,000 ms of simulated time. The second poll at lease expiry admitted another send while the first was unresolved. Repeating with a simulated reviewer busy hint kept the count at one. Both cases left the report unacknowledged. This used two scripted senders. It establishes a risk when awaiting a full turn inside the callback. It did not reproduce duplicate model calls or a fault in normal Desktop delivery.

## Delegated arithmetic review

**22 December 2026 · Research on a disposable board at `ff3c2f4`.** Can one OpenCode Orchestrator independently detect bad work, request a correction and submit a verified result to a Desktop Coordinator? The Director used temporary copies of the [OpenCode adapter](../../src/opencode.ts), [ACP transport](../../src/acp-stdio.ts) and [relay](../../src/minimax-relay.ts) with a separate four-tool MCP server. The Orchestrator could assign a batch, read its own inbox, review a child result and submit its objective. The driver bound both Worker identities and the objective to the trial. There was one sender, a busy hint around each turn and a 180-second turn deadline. No production reviewer acquired new tools.

The two Workers were scripts. A reported 18 for 4, 6, 8. B first reported 34 for 3, 5, 7, 9, 11. Only a requeue followed by reassignment would produce B's corrected report. The expected combined sum is 53 over eight observations, giving a mean of 6.625. The model received the inputs and review criteria without the injected error or expected answer. The driver prompted once, ran the assigned Workers between turns and called the existing dispatcher for pending reviews.

**Scripted control.** Real OpenCode 1.18.18, simulated provider and board owner. Three turns and twelve scripted responses exercised two assignments, three reviews, a correction and final acceptance. The Store rejected early submission, review of a child by the owner and self-acceptance by the Orchestrator. This establishes that the path works when decisions are supplied.

**First live attempt.** One Desktop Coordinator delegated through the project MCP client. MiniMax M3.1 Flash at Medium used the approved OpenCode subscription with quota checks before each request. The trial cap was 16 requests over three turns. Both assignments succeeded. After the two scripted reports arrived, the dispatcher prompted the same ACP session. The third model response ended with a stream stop marker, but the session never called the inbox tool. The driver cancelled at 180 seconds. Three model requests completed. The board recorded one failed reminder, two pending deliveries and no decisions. The owner received no integrated report.

**Diagnosis.** The temporary session recorded both assignment calls and no review tool call. This resembles the [earlier harness delays](../findings.md#worker-completion-and-harness-shutdown). The first trial did not capture whether the provider emitted a tool request. In a separate scripted control, omitting the input JSON delta for a no-argument inbox read still succeeded. A second control requiring an explicit pending filter also passed. Neither result explains the live stall.

**Revised experiment.** The same Desktop Coordinator delegated on a fresh board to a new OpenCode session. The inbox tool now required `scope: "pending"`. The driver counted stream events without saving the provider's text or tool arguments. The first response started two tools with six input fragments. The next had no tool calls. After the first reminder, the third response started one tool with two input fragments and ended with a stream stop marker. The counts alone cannot identify the requested tool or show that OpenCode executed it.

**Fragment control.** The scripted provider repeated those tool-start and input-fragment counts for the first three responses, grouping both initial assignments into one response. The entire review passed with eleven scripted requests across three turns. This controlled counts only. It did not recreate the original stream bytes, timing or network conditions.

### Live result and limits

The revised Orchestrator reached its first inbox read about **153 seconds** after both reports arrived. It reviewed both, requested a new attempt and completed the turn in about 161 seconds. Both the 30-second delivery lease and the usual 120-second reminder interval were shorter than that turn. Only one driver was active. No competing delivery ran during this test.

| Receipt | Evidence | Decision |
| --- | --- | --- |
| 1 · A | 3 observations, sum 18 | MiniMax recomputed and accepted. |
| 2 · B | 5 observations, sum 34 | MiniMax identified a one-unit error, requeued B and explicitly reassigned it. |
| 3 · B retry | Same 5 observations, sum 35 | MiniMax verified the correction and accepted. |
| 4 · Objective | 8 observations, sum 53, mean 6.625 with the correction history | The Desktop Coordinator recomputed and accepted once. |

The revised run used three ACP turns, two dispatcher reminders and ten model requests. The Director sent one final review prompt to the Desktop Coordinator. No one supplied the Orchestrator's decisions. The Director reopened both SQLite files read-only. Integrity checks passed. The second board had three completed tasks, four acknowledged reports, one requeue and three acceptances. All 33 selected tests for ACP, provider controls, review isolation, replay and reminders passed.

The two live attempts used 13 model requests in total. Each had separate authorization and a fresh board. The revised trial changed the inbox schema, prompt, stream diagnostics and session together. The cause of the delay remains unknown. This proves a bounded correction loop with scripted Workers. It leaves independent Worker reasoning, autonomous team selection, reliable unattended operation and the installed product untested.

## Locating the delay

**22 December 2026 · Separate diagnostic at `ff3c2f4`.** The earlier 153-second gap spanned several processes. To separate them, use a temporary copy of the [adapter](../../src/opencode.ts) and [relay](../../src/minimax-relay.ts) with a private OpenCode 1.18.18 profile, a simulated owner, two scripted Workers and one disposable SQLite file. Restrict the Orchestrator to assignment, inbox and child review. Timestamp the quota check, outbound request, first bytes, tool and stop events, HTTP end, relay finish, ACP tool updates, MCP entry and return, and board writes. Keep credentials, response bodies and tool arguments out of the trace.

### Timing controls

Real OpenCode with the [scripted provider](../../scripts/acp-fixture.mjs). Each row used one fresh profile and two turns. Times are milliseconds from the second prompt, measured once per case.

| Injected wait | Provider stop marker | Relay finished writing | Inbox tool entered | Inbox tool returned |
| --- | ---: | ---: | ---: | ---: |
| None | 21 | 22 | 34 | 35 |
| 1.8 s before the tool block ended | 1,829 | 1,830 | 2,262 | 2,262 |
| 1.8 s after the provider stop marker, before HTTP end | 25 | 1,826 | 32 | 32 |
| 1.8 s inside the MCP handler | 18 | 19 | 32 | 1,834 |

All four cases accepted A and requeued B. The third case shows that an open HTTP response alone need not prevent tool execution. ACP status updates could arrive after MCP entry. Use the tool trace and board receipt to establish what actually ran.

### Live resource observation

One separately authorized MiniMax M3.1 Flash Medium subscription session used **two of eight allowed model requests** and three quota checks. Both assignments committed. The second request took 3.31 seconds through the relay, which recorded the stop marker, HTTP end and local response finish. The first ACP turn then remained open. No Worker reports or second prompt had started. The Node driver recorded at most 3 ms of extra delay on its 100 ms sampling timer.

On this 32 GiB Mac, the isolated OpenCode process used roughly one CPU core. Resident memory went from 5.7 GiB at 32 seconds to 8.3 GiB at 51 seconds. A one-second macOS sample reported a **9.8 GB physical footprint**, a separate metric. The Director stopped that process at 64 seconds, about 55 seconds after the relay finished. Two later scripted controls peaked at 0.96 and 0.92 GiB of sampled resident memory and completed in under three seconds each.

This stall occurred **before review dispatch**, after both model exchanges finished. The stack sample lacked enough symbols to identify the responsible operation. The live and scripted streams differed, and their durations differed. Neither a memory leak nor the cause of the original 153-second delay is established. Do not extend the timeout based on these observations.

## Recovery after interruption

**Assignment before turn completion.** On a copy of the interrupted live board, the two existing Worker attempts were still assigned. Neither was claimed and there was no reviewer mail. The fixture knew it had never delivered either assignment. Completing those same attempts with scripted Workers produced one grouped reminder without creating another assignment. In live work, reconcile any uncertain external send before continuing.

**Abrupt exit.** Kill a disposable Node reviewer process inside the [dispatcher](../../src/dispatcher.ts) callback at each point below. Reopen the file in another process. Repeat with and without a reviewer busy hint, using a controlled clock. Across 12 cases, pending mail became eligible at the 30-second lease expiry without the hint, or at the 600-second hint expiry with it. These are simulated eligibility times after abrupt exit. A callback returning failure normally schedules its first retry 120 seconds later.

| Where the reviewer stopped | Unread child reports | Next action established from the board |
| --- | ---: | --- |
| Send recorded, no decisions | 2 | Check both receipts and resolve any uncertain send. |
| A accepted | 1 | Review B only. |
| B requeued | 0 | Find the ready task and retry reason before assigning again. |
| B reassigned | 0 | Check the existing attempt and delivery before sending anything. |
| Both accepted | 0 | Verify the accepted evidence and submit the outstanding objective. |
| Objective submitted | 0 | Leave the decision to the owner. |

Six further repeats used fresh project MCP clients bound to the original synthetic reviewer and owner. The script derived the next action from `get_board`, `get_inbox` and `inspect_attempt`. Its first assertion expected `retryReason` for an ordinary requeue. That field requires an effort change. Reading the task's `requeue` event by attempt ID supplied the reason. All six then finished with three tasks done, four attempts, one requeue and three acceptances, with no duplicate decision. This used the project reviewer catalog. The experimental ACP tool set lacks that board view.

**Controlled process cutoff.** A temporary supervisor sampled the test child every 100 ms. After A's decision committed, it lowered the test threshold to force a stop before the MCP response returned. It revoked the fixture's tool access, cancelled ACP and terminated its own child. A remained acknowledged and B was pending. A fresh OpenCode profile on a database copy received no reminder one millisecond before the retry deadline. At the deadline it read only B and requeued it. The board contained exactly one acceptance and one requeue. Recovery used one new turn with three scripted model requests. No duplicate paid send was tested or authorized.

## Safeguard rehearsal

**22 December 2026 · Offline research at `ff3c2f4`.** A stopped process can leave both a valid report and an unresolved provider request. A replacement reviewer needs to know both facts before deciding whether to start more work.

### Resource protection

The rehearsal used the existing [Worker driver](../../src/acp-driver.ts), [run records](../../src/acp-runs.ts) and real OpenCode 1.18.18 with scripted responses. A temporary copy of the adapter exposed its child handle to the foreground Node runner. Each case used a disposable board and private profile. No subscription or live provider was involved.

The runner checked the child for exit, sampled resident memory with `ps` about every 100 ms and used a monotonic deadline. The test injected high readings or discarded samples while a request was open. A separate 2 GiB emergency cutoff never fired. These were test settings. The monitor covers one child while its parent is healthy. It cannot guarantee a memory ceiling, account for all descendants or act if the runner itself stalls.

| Condition | Observed outcome |
| --- | --- |
| Normal run or one brief alarm | Both finished with a report and two confirmed responses. |
| Three consecutive high readings, three missing readings or deadline expiry | Each stopped in about 0.1 s after the trigger. One request remained unconfirmed and no report existed. |
| Unexpected child exit during a request | The driver recorded `disconnected`. One request remained unconfirmed. |
| Suspended child at the deadline | The paused process exited on `SIGTERM` after about three seconds. The forced-kill fallback was not exercised. |
| Cutoff after the report committed, during the next request | The report survived. The second request remained unconfirmed. |

Across eight conditions on nine boards, including a repeated suspension, the test verified child exit and profile removal. On monitor-triggered stops the runner blocked sends, used the existing abort path and checked that the lease was revoked before cancellation. Late writes failed. Repeating the launch with the same request ID returned the original run and queued no work. All monitored cutoffs appeared as `runner_interrupted` in SQLite. Keep the specific trigger, elapsed time and peak resident memory in a bounded diagnostic if this moves into the runner.

### Reconcile before another turn

A temporary read-only stdio MCP tool read one SQLite snapshot for a fixed reviewer, objective and objective attempt. Fresh clients inspected all nine boards above. A separate fixture exercised 11 states. Repeated reads preserved the board, a different team's work stayed hidden, and the tool offered no review action. The Store rejected a second assignment based on a stale read.

| Board state | What a replacement can infer |
| --- | --- |
| Empty objective or queued children | Check the plan and outstanding assignments. An empty list alone proves nothing about completion. |
| Assigned or claimed | Check delivery of the existing attempt or observe work in progress. |
| Two reports pending or one already accepted | Verify only the remaining reports and retain earlier decisions. |
| Requeued or reassigned | Inspect the requeue event or check delivery of the new attempt, even with zero unread messages. |
| All accepted, submitted or superseded | Verify integration, defer to the owner or stop using the obsolete grant, respectively. |

**The first lookup missed a request.** Requeue cleared the child's current attempt ID. Following that ID alone showed no uncertainty while the ledger still held one unanswered send. Joining the task's full attempt history to `acp_runs`, `acp_turns` and `acp_sends` kept the warning visible after requeue and reassignment. A second copy followed the acceptance path. A separate owner-scoped query returned a single uncertainty flag through submission and final acceptance, without exposing the child request. Neither path sent another request.

Treat report verification and permission to spend separately. A missing response proves neither billing nor failure. Preserve committed effects, check external delivery and outstanding reservations, and hold automatic retries when the outcome is unclear. Read the current state again before acting. These experiments used scripted clients and Worker send records. A live ACP reviewer has yet to demonstrate this recovery with its own provider requests.

## Combined reviewer restart

**22 December 2026 · Offline at `ff3c2f4`, schema 16.** Could a replacement recover halfway through a review without duplicating an assignment, decision or uncertain request? All three cases passed. The most consequential choice was **when to check for an outstanding request**.

One script delegated a sum and supplied two correct Worker reports, A = 18 and B = 35. Real OpenCode, ACP, stdio MCP, the [dispatcher](../../src/dispatcher.ts) and the Store ran against a disposable board. Temporary adapter copies connected only to a scripted loopback provider. The fixture added reviewer leases and request reservations to that board. The owner, Workers, model responses and provider receipts were scripted. No Desktop chats or account access.

The monitor checked the child and its resident memory about every 100 ms. Three injected high readings at the chosen point revoked the fixture lease and triggered ACP cancellation and shutdown. The driver confirmed child exit and profile removal. A fresh Node process reopened the board with the original reviewer identity. Before calling `pollInbox`, it checked the objective, attempts, decisions, pending reports and unresolved sends in one snapshot. When eligible, a new OpenCode profile read the same state through a scoped MCP tool. The scripted provider checked that snapshot against the preflight and supplied the remaining reviews and submission.

| Interruption | What survived | What the replacement did | Scripted requests before + after |
| --- | --- | --- | --- |
| Inside A's review tool, before the decision | Both reports pending | Review A and B, then submit | 2 + 5 |
| After A committed, before the tool replied | A accepted, B pending | Review only B, then submit | 2 + 4 |
| After A committed, during the next provider request | A accepted, B pending, one send unresolved | Hold twice, then review B and submit after a matching synthetic receipt | 3 + 4 |

Each completed board recorded exactly three assignments, three claims and three acceptances across the objective and its two children. The owner received one submission totaling 53. A later check produced no further turn. The open-request case passed twice. On the repeat, the preflight held at the first retry deadline and 15 simulated minutes later. Neither check created a profile, reserved a request or advanced the reminder. The fixture then accounted for the interrupted request by its exact ID and ran a new turn. It never replayed the interrupted exchange.

**Why check before dispatch?** On a copy with the same open request, the driver instead refused the send inside the dispatch callback. The interruption had used the first delivery try. The next two refusals used tries two and three, moving B to `needs_attention` without making a provider call. A later poll did nothing. The dispatcher correctly counted failed sends. The runner can preserve the retry budget by checking eligibility before claiming a reminder, and checking authority again when reserving a send.

## When to revisit

Reopen this alternative if a dot cannot meet a demonstrated requirement, or if self-hosting, provider independence, lower measured review costs or several specialized Orchestrators become important. A new Worker harness alone does not require an ACP reviewer.

Keep the Desktop owner and dispatcher. A single foreground runner was enough for the rehearsal. The preflight and dispatch were separate operations with one sender. Concurrent runners, an abrupt parent crash, automatic reconciliation with a real provider and live model decisions remain untested. A real deployment would need a trustworthy way to resolve uncertain sends or leave them on hold for operator review. Choose memory limits only after representative measurements. No installed runner, delivery policy or production grant changed.
