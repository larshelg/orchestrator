---
id: "15B"
title: A dot as Coordinator through MCP Events
status: completed
owner: director
depends_on: []
current_phase: null
---

# Stage 15B · A dot as Coordinator through MCP Events

**Research complete · 22 December 2026.** [One watch served two mixed jobs](#22-december-2026--15b6-operating-comparison) with zero Director relays. The local comparison required five. Keep the [hosted route experimental](#outcome-and-lessons) and the local dispatcher available. [Stage 15.1](../plans/stage-15-local-mcp-events.md#151-host-subscription-test) remains blocked for local Desktop subscriptions.

## Objective and scope

The user approves an objective in the Director chat and returns there to inspect a verified result. After one-time setup, a dot picks up approved work, delegates to local and cloud Workers, handles corrections and returns evidence through one board. The user can talk to the dot directly but should never have to carry a prompt between chats.

Keep the Mac online for the board, private connection and local execution. Use disposable data and synthetic assignments. Preserve ordinary Desktop coordination, its dispatcher, ACP Worker execution and the seven existing [cloud Worker tools](../../scripts/cloud-tools.json). Keep [autonomous ACP review frozen](../future-work/acp-coordinator.md). Mac-off hosting, a second task database, general computer access, new UI, production migration and rollout are outside this pilot.

## Acceptance criteria

1. The intended idle dot wakes for a committed, matching item. A webhook receipt, an open chat or a visible plugin alone cannot pass. No user nudge, timer prompt or simultaneous Desktop reminder may explain the turn.
2. One approved brief leads to one objective. The dot manages one local ACP Worker and one Codex Cloud Worker, obtains a correction and returns verified evidence. No manual relay, repeated setup or extra approval for already authorized actions. Stop and surface any decision outside scope.
3. Interrupted delivery and review recover with one recorded decision per report and no duplicate launch, submission or automatic retry of an uncertain provider request. Expired or revoked grants stop further access.
4. A repeat with the same setup removes at least one recurring operator action or background delivery process relative to the measured baseline. Count new plugin, tunnel, renewal and recovery work. Keep the existing path if the proposed route only moves the poll or increases routine intervention.

## Findings and proposed design

**Documented externally.** [Dots can manage separate tasks](https://learn.chatgpt.com/docs/dots/tasks-and-memory) and use [eligible plugins](https://learn.chatgpt.com/docs/dots/computers-and-apps). [OpenAI's MCP Events profile](https://developers.openai.com/plugins/build/mcp-events) supports verified HTTPS webhooks on Streamable HTTP or MCP 2.0 HTTP (`2026-07-28`). The trials below test eligibility and unattended turns for one account and private plugin.

**Observed elsewhere.** [Sofia](../future-work/mcp-events.md#what-sofia-demonstrated) woke a Cloud Work conversation twice and recovered a pending assignment after listener restart. Its delivery loop ran every second. [Stage 6E](stage-6e-cloud-workers.md#installed-release-and-cloud-check) verified a cloud Worker with a local reviewer and Director relays. Neither trial established a dot's reviewer authority.

**Proposed pilot.** Use one private reviewer connection and one filtered event, `coordinator.attention_required`. A new objective, a report ready for review, an actionable failure, a question or an approval request can justify a wake. Routine progress stays on the board. Carry an opaque reference only. Use a fixed subscription instruction to read the authorized inbox, reconcile all outstanding work and continue within the approved scope.

```mermaid
flowchart TD
    U[User] <-->|Approve scope and inspect result| D[Director chat]
    D -->|Approved brief| M[Coordinator MCP on Mac]
    M <--> B[(SQLite board)]
    M -.->|Signed webhook after commit| H[ChatGPT event host]
    H -->|Wake subscribed dot| C[Dot as Coordinator]
    C -->|Scoped reviewer tools via tunnel| M
    M -->|Existing ACP runner| L[Local OpenCode Worker]
    C -->|Native delegation| W[Codex Cloud Worker]
    L -->|Scoped report| M
    W -->|Worker gateway| M
    M -->|Authorized evidence on request| D
```

The Director submits through a bounded intake action and reads authorized evidence. Preserve [observer restrictions](../operator.md#director-observation). The dot gets a separate reviewer identity scoped to the objective. Workers get only their assigned attempt. A tunnel, event, thread ID or tool listing grants no authority. Use one launch route per assignment. Keep native follow-ups where they suffice and measure overlap with board events. Automatic wake-up of the Director chat and interactive views inside a dot are separate questions.

## Decision history

| Date | Decision or proposal | Reason and effect | Source |
| --- | --- | --- | --- |
| 22 December 2026 | Freeze dedicated ACP reviewer work and prefer a dot with MCP Events | Retain ACP Workers and avoid another reviewer runtime if the host can do the work. | User decision recorded in [research](../future-work/cloud-coordinator.md) |
| 22 December 2026 | Propose six phases under 15B | Test the hosted event path before implementing reviewer access. Local 15.1 and on-demand gateway automation in 6F are independent. | User requested a staged plan. Scope and execution pending approval. |
| 22 December 2026 | Reuse Coordinator Probe Cloud and its dedicated tunnel for 15B.1 only | Temporarily refresh the existing marker app, reference Studio's runtime key file for this test, restore the marker and stop the test client. The user sends the setup message to their dot. | User authorized one synthetic trial. No Studio changes or board access. |
| 22 December 2026 | Close 15B.1 and return the remaining plan to proposed | The live marker matched, the watch ended and cleanup passed. The next experiment would grant scoped board access. | Director verified the approved trial. No authority carries forward. |
| 22 December 2026 | Start 15B.6 with the independent local measurements | Preserve all comparison criteria. Resume 15B.6 from in progress once 15B.2–5 pass and the live comparison is authorized. | User requested 15B.6 only. No new chat, credential or hosted trial authorized. |
| 22 December 2026 | Proceed with 15B.2 and test private pairing for this objective only | Require operator confirmation of Buddy's challenge, a matching host session and a short-lived proof. Stop on missing credentials. Keep account authentication for shared or hosted use open. | User approved the temporary app refresh, dedicated tunnel and Studio key file reference for one trial. The user messages Buddy. Restore the marker and stop the client. |
| 22 December 2026 | Close 15B.2 within the approved private experiment | Both decisions matched the independently recomputed sums and the user confirmed Buddy's response. Revoke the grant and return the remaining plan to proposed. | Director verified receipts and cleanup. No watch, key access or launch permission carries forward. |
| 22 December 2026 | Start 15B.3 with one fixed, scripted local assignment | The Director operates the UI to send one setup message, confirm Buddy's challenge and observe both event turns. No user relay, live board, real model account or cloud Worker. | User explicitly authorized one private watch, temporary app refresh and Studio key file reference through the separate tunnel. Restore the marker and stop afterward. |
| 22 December 2026 | Stop the stalled trial and permit one fresh attempt after rehearsal | Keep the same gap between turns by delaying acquisition. Cap the active replay and retain the failed observation. | User approved one cleanup message, fresh setup and watch, same tunnel and key file reference and restoration. |
| 22 December 2026 | Close 15B.3 on the scoped repeat | Keep the first stall open as a reliability finding. The repeat passed one real harness run with a scripted provider. No claims about unattended recovery or live model performance. | Director verified the UI, board and cleanup. All permissions for this trial ended. |
| 22 December 2026 | Start 15B.4 with a native, read-only task in Coordinator Development | Ask Buddy to obtain the checkout commit and then request the missing tree ID from the same visible task. Verify both against Git before testing assignment access. | User authorized one native check and, only after success, one private watch, up to one additional cloud task and one scripted local Worker. The Director operates Buddy's UI, refreshes the private app, references Studio's key file for the dedicated tunnel, restores the marker and stops the test. |
| 22 December 2026 | Allow shared discovery only on the disposable 15B.4 probe | The 15B.2 stop rule protected the seven-tool Worker catalog. One refreshed app can list those same definitions and the trial reviewer names together. Enforce separate access on every call. Stop on any wider Worker authority. | User approved the visibility exception for this test only. Keep installed catalogs unchanged. |
| 22 December 2026 | Repeat 15B.4 after an incomplete checkout instruction | Name the repository directory from the native check. Reuse the cloud task and unchanged app catalog. Replace the board and watch. | The user approved a fresh setup, watch and key file reference for this repeat. No new cloud chat. |
| 22 December 2026 | Close 15B.4 on the repeat and return 15B.5 to proposed | Preserve the same native task for corrections. Require fresh board authorization after requeue. The successful run still needed explicit setup and a connected Mac. | Director verified the final receipt, native turns and cleanup. No live authority carries forward. |
| 22 December 2026 | Start 15B.5 with the existing delivery records and one event sender | Reuse inbox leases and retry deadlines. Keep the Desktop sender off for this reviewer. Rehearse process loss and expired authority before testing the hosted route. | The user approved one Buddy watch with up to three wakes, synthetic reports, a temporary private app refresh and the Studio key file by reference. Disconnect only the trial tunnel client. Restore the marker and stop afterward. |
| 22 December 2026 | Close 15B.5 for the isolated review path | One watch recovered both pauses. Keep the existing dispatcher until a comparison accounts for the Mac listener, subscription and renewal work. | Director checked the hosted turns, SQLite receipts and teardown. The 15B.5 permissions ended. The 15B.6 live comparison awaits approval. |
| 22 December 2026 | Resume 15B.6 with three isolated jobs | Use the same sums, scripted OpenCode responses, read-only cloud checkout and correction on separate boards. Pause the local review and the hosted repeat after the corrected report. Count controls, relays and extra turns. | User authorized one local Desktop reviewer, up to three new read-only cloud Workers, reminders and relays, one Buddy setup and pairing for two jobs, one temporary shared catalog and the dedicated tunnel with Studio's key file by reference. Restore the marker and verify local operation with cloud off. |
| 22 December 2026 | Close 15B as an isolated study | The repeat removed five Director relays in the tested workflow. Keep Desktop dispatch and the current release. | Director verified the three receipts, teardown and return to local review. Trial permissions ended. |
| 22 December 2026 | Select [a hosted dot with MCP Events](../architectur.md#coordinator-delivery) as the target after 15B | Guide future work toward this route and retain the existing dispatcher for local teams. | User decision after the comparison. No change to the installed release. |

## Development checklist

Use the [experiment guidelines](../../.agents/skills/coordinator-director/references/experiment-guidelines.md). Each phase builds on the previous pass. A failed gate leaves the dependent work pending. Record the last observed step before proposing a change. Obtain explicit authorization for the relevant chats, messaging, watches, account changes, credentials and provider use. Planning grants none of these.

### 15B.1 Can one event wake the right dot?

- [x] Establish an offline control with a synthetic queue and read-only marker. Verify filtering, callback challenge, signature and expiry. Use no Coordinator board or Worker. Record the host, plugin configuration and observation windows before the live check. [In-memory control and windows](#22-december-2026--15b1-event-probe)
- [x] Connect the existing private probe app to one eligible dot. Confirm event discovery, subscription and scope. Let the setup turn end. Send a nonmatch, then a match. Observe no action for the nonmatch and trace the matching event ID through webhook acceptance, a fresh dot turn and the correct marker read. No manual follow-up. [Live test](#22-december-2026--15b1-event-probe)
- [x] Unsubscribe, verify subsequent silence, stop the listener and restore temporary registrations. If discovery, subscription, identity or idle wake-up fails, stop here. Keep Sofia and the live project disconnected. [Cleanup](#22-december-2026--15b1-event-probe)

### 15B.2 Can the Director hand off one approved objective?

- [x] On a disposable board, bind one authenticated dot reviewer to an approved brief, limits, deadline and escalation rule. Keep Director submission separate from observation. Deny a second identity, another queue, a stale grant and a Worker attempting review. [Private pairing and negative controls](#22-december-2026--15b2-private-handoff)
- [x] Submit the brief twice with the same request ID and observe one objective. Roll back another submission and observe no event. From a separate writer, commit two synthetic reports and verify that one reconciliation finds both. Trace how the publisher detects cross-process commits and count idle reads. [Controlled writer](#22-december-2026--15b2-private-handoff)
- [x] Confirm the dot can read the pending work and record a scoped decision. Inspect it from the Director chat without becoming a board participant. Stop if a generic reviewer credential or broader Worker catalog is required. [Live decisions](#22-december-2026--15b2-private-handoff)

### 15B.3 Can the dot supervise one local Worker?

- [x] Reuse the [OpenCode replay](../../scripts/acp-replay.mjs) with real ACP and scripted model responses. The dot requests one bounded text assignment through the service. Verify one launch, one claim, one terminal report and a fresh review after the dot ends its turn. [Live repeat](#22-december-2026--15b3-local-supervision)
- [x] Observe the report commit and harness exit separately. Revoke or stop the attempt and verify late writes fail. Hold uncertain sends before dispatch. Record whether any person had to operate the runner after setup. A live MiniMax account is unnecessary for the scripted check. [Controls and intervention](#22-december-2026--15b3-local-supervision)

### 15B.4 Can the dot coordinate a mixed team?

- [x] First verify native Codex Cloud delegation in an approved disposable environment. Record the checkout revision. Have the dot revisit the same visible task for a missing item without a Director relay. Stop if it cannot address the original task or establish its scoped Worker grant. [Native check and first claim](#22-december-2026--15b4-mixed-team)
- [x] Give one local ACP Worker and one cloud Codex Worker independent synthetic subtotals with known inputs. Arrange one wrong result. Require the dot to verify evidence, retain the correct result, requeue the other with a reason and obtain a corrected report under a fresh attempt. A follow-up alone cannot authorize a retry. [Live correction](#22-december-2026--15b4-mixed-team)
- [x] Independently recompute the combined answer and check the Director can retrieve one final result with both accepted reports. Count native and event-triggered turns separately. A human relaying a result, running gateway commands mid-job or resolving the injected error fails the autonomy check. [Receipt and intervention count](#22-december-2026--15b4-mixed-team)

### 15B.5 Can the team recover without repeating work?

- [x] Replay duplicate and out-of-order events. Restart the publisher with an unsent item, then interrupt it after webhook acceptance. Reconcile pending board state on reconnect. Confirm no duplicate assignment or decision. [Publisher restart and replay](#22-december-2026--15b5-recovery)
- [x] Stop the reviewer before and after the first decision. Leave another report pending with no new work event. Demonstrate [bounded recovery on one route](#22-december-2026--15b5-recovery). Check [busy turns and leases](../findings.md#long-review-turns-and-delivery-leases) and [uncertain reservations](../findings.md#interrupted-reviewer-recovery) before retrying.
- [x] Disconnect the Mac's trial tunnel client, expire the subscription and revoke access in separate cases. Verify safe suspension, no unauthorized read or launch, and recovery only with current authority. Confirm cancellation, unsubscribe and cleanup leave no active trial process, pending spend or hidden work. [Hosted disconnect and offline controls](#22-december-2026--15b5-recovery)

### 15B.6 Is it easier to operate?

- [x] Establish a scripted local reference for idle delivery, correction, interrupted review and a cloud-off run through the installed MCP release. [Local baseline](#22-december-2026--15b6-local-baseline)
- [x] Run the same bounded objective with the current local reviewer and the dot on separate disposable boards. Repeat the dot route without reconfiguration. Compare with [Stage 10.5](stage-10-5-reminders.md#four-chat-repeat) for interrupted review. Record one-time setup separately from recurring work. [Live comparison](#22-december-2026--15b6-operating-comparison)
- [x] Measure manual relays, approval prompts, background processes, idle reads, wake latency, extra turns, model usage and recovery time. Include tunnel upkeep and any polling behind webhook delivery. Verify ordinary local work still runs with cloud access off. [Measurements and return to local review](#22-december-2026--15b6-operating-comparison)
- [x] Recommend adopting, narrowing or shelving the approach against the four criteria above. Identify exactly which operator step or reminder process could be retired. Demonstrate return to the local path with no overlapping subscriptions. Leave release activation and any permanent connection for a separate decision. [Recommendation](#outcome-and-lessons)

## Evidence

### 22 December 2026 · 15B.6 operating comparison

**Protocol.** Give both reviewers the [mixed trial](../../scripts/dot-mixed.mjs) on fresh boards. Keep the same task, review checks, seven Worker tools and single correction. Use the [6E relay path](stage-6e-cloud-workers.md#three-chat-trial) for the local reviewer. Buddy uses native task callbacks. Count each Director-carried prompt or result after cloud task creation, including registrations and approvals. Count delivery to the reviewer separately. Give Buddy a single watch for two sequential objectives and require a distinct reference and Worker for each. Check the board and thread evidence independently. Finish by disabling the hosted path and rechecking the installed local release.

**Prediction.** The hosted route can remove the Director's relay of the cloud correction. Keep the local route if the second job needs another watch, a gateway intervention or more recurring operator work. Record the steps needed for the experiment separately from what each route does while a job runs.

**Controls.** The [local baseline](#22-december-2026--15b6-local-baseline) reproduced 900 reviewer reads and 1,800 Worker checks in 15 simulated minutes. Three installed stdio clients repeated the correction with the cloud disconnected. The isolated listener rehearsal then used three real OpenCode processes with scripted responses, an in-memory webhook receiver and simulated cloud calls. It returned 53 three times. It rejected the previous session, stale proof and reference on a new board, an early repeat and a third hosted launch. The mixed fixture now accepts an optional Desktop reviewer ID. The [reviewer isolation test](../../test/dot-mixed.test.mjs) confirmed that only the selected local thread received a reminder. The installed server and dispatcher code stayed unchanged. `pnpm check` passed all 337 tests. The 16 focused dot tests also passed with loopback access for the simulated receiver.

**Local setup.** A projectless Desktop chat received the instructions and answered ready. The temporary reviewer client matched the thread and used the installed `get_server_info` and `get_inbox` on the disposable board. Approval, decisions and finish used the same trial operations as the hosted jobs. The initial client check hit a sandbox socket denial and succeeded on retry. The installed foreground dispatcher started at 16:01:00.316 UTC. This was a controlled comparison of reviewer delivery and cloud handoffs. The private reviewer client and signed event listener were temporary.

**Local result.** From the objective at 16:01:00.198 to the integrated receipt at 16:06:48.123 took 347.925 seconds. The Director launched one cloud task, then carried five messages. Two delivered the initial public challenge and the approved attempt. Three requested fresh registration for the correction, returned its public challenge and delivered the second approved attempt. The Director carried no report body or review decision. The local reviewer independently verified both sums, kept 18, requeued 34 and accepted 35.

The first reminder covered both reports even though the second arrived 1.4 seconds after it was queued. The correction reminder at 16:04:22.919 reached a reviewer that read the report and ended its turn. The retry arrived at 16:06:23.211, 120.292 seconds later. The reviewer accepted the correction at 16:06:41.734. This reproduced [Stage 10.5](stage-10-5-reminders.md#four-chat-repeat) without a Director wake-up. Six local turns comprised setup, two approvals and three inbox turns. The dispatcher stopped at 16:06:58.499 and the first board was removed before Buddy subscribed.

**Hosted setup.** A single detailed prompt authorized two jobs. The listener verified the watch at 16:07:57.037. The Director matched the public challenge once. The external pairing kept the same session, proof and queue for the two jobs. The listener limited each board to its own 15-minute grant and bound every operation to that board's reference. One temporary catalog refresh and one connection served the whole comparison. The private trial catalog listed five reviewer operations alongside the seven unmodified Worker tools. The listener checked the two roles separately.

**First hosted job.** The launch webhook was accepted at 16:08:12.964. Buddy created a new task. Its first Worker turn began at 16:08:33. Buddy received four native callbacks and used the same task for the correction. Two fresh registrations and approvals led to one intentional error and its correction. Buddy read both reports at 16:10:00.942, then only B was pending at 16:11:21.057. It submitted 53 at 16:11:27.987. Its reply named the same task and accepted IDs as the board. The watch stayed enabled. No Director relay or recovery webhook.

**Repeat.** During the 25-second pause between jobs, the listener recorded zero SELECTs on its board connection. The fixture then checked and closed the first objective, created a fresh grant for the same paired reviewer and submitted the second preapproved brief on a new board. ChatGPT accepted the next event on the same subscription at 16:11:53.511. Buddy created a distinct cloud task and completed four more Worker turns. The listener recorded the corrected report at 16:15:09.629. Buddy read it at 16:15:24.138, explicitly paused and ended its turn. No new report arrived. The listener sent the recovery event at 16:17:09.686, 120.057 seconds after the correction. Buddy read B again at 16:17:20.650, accepted it once and finished at 16:17:27.955. The listener confirmed unsubscribe at 16:17:33.968.

**Measurements.** Times run from the board commit to the first authorized read or recorded decision. Total elapsed time runs from approved objective submission to the integrated receipt. It includes cloud task creation. The initial setup, time between jobs and teardown are separate.

| Measure | Local with pause | Buddy first | Buddy repeat with pause |
| --- | ---: | ---: | ---: |
| Director relays after task creation | 5 | 0 | 0 |
| New user approvals during work | 0 | 0 | 0 |
| Reviewer turns after setup | 5 | 5 | 6 |
| Cloud Worker turns | 4 | 4 | 4 |
| OpenCode turns with scripted responses | 1 | 1 | 1 |
| Desktop inbox reminders | 3 | 0 | 0 |
| MCP launch events | 0 | 1 | 1 |
| MCP recovery events | 0 | 0 | 1 |
| Objective to first cloud turn, approx. | 18 s | 20 s | 22 s |
| A to first read | 19.1 s | 21.6 s | 18.6 s |
| Incorrect B to first read | 16.8 s | 19.3 s | 15.7 s |
| Corrected B to first read | 12.5 s | 19.3 s | 14.5 s |
| Corrected B to acceptance | 140.7 s | 22.2 s | 134.6 s |
| Objective to final receipt | 347.9 s | 195.5 s | 334.9 s |
| Final total | 53 | 53 | 53 |

**What the counts mean.** The Director set up one local reviewer and launched its cloud task separately. One hosted setup turn, one challenge confirmation and one watch served both subsequent jobs. After submission, the Director observed both hosted jobs without sending a command to advance them. The dot created both cloud tasks. Each job still required two Worker registrations, two programmatic approvals, two claims and two completions. All three tasks ran GPT-6.3 Astra on public revision `7133eb2` in Coordinator Development. Each task ran `git -C /workspace/orchestrator rev-parse HEAD` twice and made six successful Worker calls. The Desktop reviewer used High. Each OpenCode run made two scripted requests. Buddy reported four native callbacks per job. The live tasks used Codex allowance. We could not measure the dot model, tokens or internal host activity. OpenCode used no paid model account. The comparison capped the two-job pairing at 30 minutes. No subscription renewal occurred.

**Operating cost.** Both routes needed a Mac listener and dedicated tunnel client. The local run added the installed foreground dispatcher. The hosted run reused the private listener and its delivery logic without a second sender. For Buddy the listener handled the launch, then armed one recovery deadline after each cloud report. Emptying the review inbox cleared the deadline. Only the repeat needed an extra reminder. Native callbacks carried ordinary follow-ups. The measured idle gap covers the listener connection alone. Other writers, tunnel traffic, platform activity and longer renewal windows were outside that measurement.

The comparison used the local workflow where the Director operates the cloud task. A separately authorized local reviewer with direct task delivery might need fewer relays. The local control used a shell helper and Buddy used native app calls. One run per condition cannot establish general speed or cost differences. The two paused runs finished 13.0 seconds apart. The first hosted job omitted the deliberate pause.

**Return to local review.** All three boards retained two accepted subtotals, one reasoned requeue and a final receipt linked to the accepted reports. Each had one local run, two distinct cloud attempts on one task, two grant revocations, zero uncertain provider sends and healthy SQLite integrity and foreign keys. The scripted board owner checked each final receipt. No unacknowledged messages or unfinished tasks remained before board removal. After revocation, the local tool listing contained only the marker. ChatGPT confirmed the catalog refresh and a native marker read reached the Mac at 16:18:31.708. The test client and listener stopped by 16:18:37.676.

With the trial offline, three new stdio clients repeated the [cloud-off control](#22-december-2026--15b6-local-baseline) on installed build `12f8e8f77329`. A recording transport counted three assignment prompts and two reminders. All three assignments had receipts. The board had 18 and 35 accepted, zero pending items, zero cloud routes and clean integrity and foreign keys. `pnpm run verify` passed. The local reviewer, three read-only cloud tasks and Buddy's messages remain in chat history. The temporary comparison scripts, sockets and logs were removed. The comparison changed no installed configuration, Studio service or live board.

### 22 December 2026 · 15B.5 recovery

**Question.** Can the same route wake a reviewer after it stops, without a new report, second reminder service or instruction from the Director? Use the two scripted reports from 15B.2. Keep all Worker launches off for the hosted test. Verify delivery attempts separately from reads, decisions and outstanding work. After the test, cancel any unassigned correction and the disposable objective.

**Control.** The original fixture issued one reference and returned no second signal with two reports still unresolved. In a separate control the existing [inbox dispatcher](../../src/dispatcher.ts) with an injected sender found both reports due again after 120 seconds. Accepting A left only B eligible at the next 300-second deadline.

**One route.** The [recovery fixture](../../scripts/dot-recovery.mjs) reuses the SQLite delivery lease, retry count and acknowledgment. The temporary listener calls it after reconnect and arms one timer for the next due item. It sends an opaque reference through the verified webhook. The reviewer reads the current undecided reports with its own session and proof. No Desktop sender, recurring inbox scan or second queue runs for this reviewer.

**Publisher restart and replay.** In the [offline tests](../../test/dot-recovery.test.mjs), separate Node publishers reopened the same disposable SQLite board. The first died with unsent work. The next died after a loopback receiver returned HTTP 202, before recording delivery. The replacement waited for the 30-second lease, then retried the same event ID. A subsequent reminder after a committed receipt got a new ID. Replaying the captured events out of order and twice after accepting A returned only B. Repeating the acceptance had no additional effect. A conflicting decision failed. The board retained one delegation, two Worker attempts and exactly two decisions.

**Limits and access.** Three failed sends moved both deliveries to `needs_attention`. A busy reviewer deferred a reminder beyond the send lease. An unconfirmed ACP request held delivery at zero tries and prevented another launch until the receipt was known. Disconnection, watch expiry, unsubscribe, revoked pairing and the reviewer deadline each stopped reads, decisions and delivery on a controlled clock. Restoring connectivity or replacing the expired watch only worked with a current grant. The scripted launch checks used no external provider. A separate in-memory receiver verified signatures and the three-round exchange. The private socket refused requests missing its temporary link header.

**Silent reviewer control.** With three accepted webhooks and no decisions, both reports were still `awaiting_ack` after 22 simulated minutes. The 15-minute grant had expired before the final 15-minute grace period ended. No fourth send or automatic escalation occurred. An operator checking only `needs_attention` would miss both. Include undecided reports when inspecting an expired job. This control used a watch that outlived the grant.

**Late receipt.** Three additional scripted runs delayed confirmation of delivery until after an acceptance, a revocation or a disconnect. The late receipt preserved A's decision. In the other two runs it restored no access. Only the disconnected route could resume after reconnection. All three boards had zero outstanding delivery leases and zero ACP sends.

The pairing, watch and review reference live in one gateway process. Only the publisher restarted in the crash test. The ID uses the reviewer and last committed delivery receipt on an isolated board with a single sender. These results do not establish durable subscriptions across a gateway restart, general event ordering or host deduplication.

**Live interruption.** The Director refreshed Coordinator Probe Cloud with just pairing, reading and deciding plus the filtered event. One setup message asked Buddy to end the first event turn before deciding anything and the second after handling only A. The Mac verified the watch at 15:38:52.903 UTC and matched the public challenge. It stopped only the dedicated tunnel client at 15:39:09.774. A separate writer committed both scripted reports by 15:39:09.873 with zero delivery attempts. The same listener and watch survived. The client was ready again at 15:39:13.391.

| Wake | Webhook accepted UTC | Authorized read UTC | Pending | Result |
| --- | --- | --- | --- | --- |
| On reconnect | 15:39:13.909 | 15:39:29.660 | A and B | Buddy ended the turn with no decision. |
| After 120 seconds | 15:41:14.733 | 15:41:41.704 | A and B | Buddy checked 4 + 6 + 8 = 18 and accepted A at 15:41:45.855. It ended the turn with B pending. |
| After 300 more seconds | 15:46:15.265 | 15:46:26.524 | B | Buddy checked 3 + 5 + 7 + 9 + 11 = 35, requeued the reported 34 at 15:46:31.377 and unsubscribed at 15:46:37.461. |

**Result.** Three distinct webhook IDs, three reads, two decisions and one unsubscribe. The reads followed acceptance by 15.751, 26.971 and 11.259 seconds. The final decision came 7 minutes 17.468 seconds after the first webhook was accepted. The Director independently checked the sums, the two acknowledgments and the delivery counts of two for A and three for B. No new report, manual relay, extra approval, Worker launch or competing reminder explained either recovery. Buddy used a detailed setup prompt with an explicit round number in the read result. The Mac scheduled the retries. An expired grant, a lost native task callback, an unplanned host crash and a powered-off Mac were outside this live run.

**Cleanup.** Requeue left one unassigned correction and the parent objective. The fixture cancelled both. At 15:47:03.046 UTC there were zero open attempts, queued jobs or ACP sends. SQLite integrity and foreign keys were clean. ChatGPT confirmed the marker-only refresh. A native marker call reached the Mac at 15:47:20.992. The listener and dedicated client stopped and the disposable board was removed by 15:47:30.375. The socket was gone. No changes to the Mac network, Studio, installed catalogs, release or live board. `pnpm check` passed all 336 tests, including six [recovery tests](../../test/dot-recovery.test.mjs).

### 22 December 2026 · 15B.4 mixed team

**Native delegation.** One setup message asked Buddy to request just the checkout commit, then obtain the missing tree ID in the original task. In Coordinator Development the first turn returned [`7133eb2981bb77253167b668a20852d6d4943622`](https://github.com/larshelg/orchestrator/commit/7133eb2981bb77253167b668a20852d6d4943622). The second returned the same commit and tree `66c424532a953dd26aaab34fdac514c37826e7e4`. Both match local Git at `origin/main`. The Mac was one commit ahead at `ff3c2f4`. The task found the marker tool by name. The tunnel was off.

The Director matched the link in Buddy's reply to one visible task on the durable host. Its two completed turns ran Git in `/workspace/orchestrator` at 14:59:47–15:00:18 and 15:00:37–49 UTC. Each started with a native message. Buddy received both completions and sent the follow-up itself. Zero MCP events, file edits or Director relays. This check establishes native addressing and discovery only.

**Mixed trial design.** One launch event carries an opaque reference. Buddy uses native task callbacks for registration and reporting, including correction. The [fixture](../../scripts/dot-mixed.mjs) accepts the public challenge only from the paired reviewer with the approved revision and visible thread ID. It uses the [private Worker server](../../src/cloud-tools.ts) and [installed grant checks](../../src/cloud-grants.ts) on a temporary table, with the disposable connection treated as current. Its process never selects an installed release. A grant authorizes only the current attempt. The first cloud claim starts the [scripted OpenCode replay](../../scripts/dot-worker.mjs). Wait for its committed receipt and exit before returning both reports on the native callback. This bounded join assumes that the cloud task returns to Buddy. No separate wake for local completion.

**Offline checks.** The [mixed tests](../../test/dot-mixed.test.mjs) exercised the seven unchanged private tool definitions over in-memory MCP. They rejected swapped roles and proofs, a different checkout or retry thread, premature review, stale grants, an expired challenge and an incorrect combined total. The failed approval rolled back the assignment. A scripted correction retained one local acceptance. The separate temporary Skybridge listener rehearsal used a simulated signed webhook receiver, a real OpenCode process with scripted responses and real clocks. It recorded one event, two grant revocations, one integrated receipt with the two accepted IDs, no foreign key errors and a successful integrity check. The private socket denied a request without the ephemeral tunnel header. These controls do not establish autonomous review.

**First mixed run.** The Director omitted the verified checkout path from the brief. The launch webhook was accepted at 15:12:09.188 UTC. Buddy created one visible cloud task at 15:12:31. Its first command ran `git rev-parse HEAD` in `/workspace` and exited 128. This only established that the parent directory was outside Git. Buddy received one native callback and stopped. The listener recorded unsubscribe at 15:13:57.744, zero Worker calls, grants or decisions and no local launch. The board was removed at 15:14:34.912. This was a failed setup. The repeat below used a separate board.

**Repeat on a fresh board.** The listener pinned the existing task's UUID, the revision from preflight and one objective. The corrected setup supplied `git -C /workspace/orchestrator rev-parse HEAD` for both registrations. The Worker retained each private proof and returned its public challenge to Buddy. The Director confirmed only Buddy's public challenge during setup.

| UTC | Listener and task evidence |
| --- | --- |
| 15:15:38.551 | Watch verified. Buddy confirmed and ended its setup turn. |
| 15:15:54.344–55.034 | Duplicate brief submission returned one objective. ChatGPT accepted one launch webhook. |
| 15:16:38–50 | Buddy resumed the existing task. The Git command exited 0, the Worker registered and reported the expected commit. |
| 15:17:45.977–59.368 | Buddy authorized cloud attempt 2. The native Worker claimed it and triggered local execution. |
| 15:18:01.362–04.667 | Local claim, committed report, OpenCode exit and denied late write, followed by the first cloud report. |
| 15:18:21.781–28.979 | Buddy read the reports, accepted message 1 and requeued message 2. The old grant closed in the same transaction as the decision. |
| 15:18:46.770–15:19:14.305 | The same native Worker registered again with the same checkout. Buddy approved a new challenge for attempt 4. |
| 15:19:24.391–29.899 | Cloud B claimed attempt 4 and reported 35. No second local launch. |
| 15:19:47.150–54.182 | Buddy read the evidence, accepted message 3 and submitted the integrated result. |
| 15:20:01.202 | The listener confirmed unsubscribe. |

**Independent receipt.** After unsubscribe, the Director retrieved one final message, number 4, linked to accepted reports 1 and 3. Local attempt 3 returned `4 + 6 + 8 = 18`. Cloud attempt 2 deliberately reported 34. Buddy recorded that `3 + 5 + 7 + 9 + 11 = 35` and requeued it. Attempt 4 supplied the correction. Recomputing from the original inputs gave **18 + 35 = 53**. The board retained all three reports, two acceptances, one requeue, two cloud approvals and two revocations. Integrity and foreign keys passed.

**Turn and intervention count.** The native check used two cloud turns and two callbacks. The stopped setup used one launch event, one cloud turn and one callback. The successful repeat used one event-triggered Buddy turn, four cloud turns and four native completion callbacks. The four turns covered registration and reporting twice. OpenCode ran one ACP turn with two scripted responses. From launch webhook acceptance to the integrated report took 239.148 seconds. The Director sent no follow-ups, relayed no results and issued no gateway commands between launch and completion. Buddy reported no timers or polling. Host scheduling and token consumption were not measured.

**Limits and cleanup.** The trial used one known checkout, a deliberately injected error, a detailed setup prompt, a private tunnel and a connected Mac. The successful repeat needed a fresh watch and board after a failed setup. It establishes one autonomous correction within that scope. The two Codex tasks used account allowance. No generic reviewer credential, production rollout, MiniMax account or live board. At 15:20:40 UTC the reviewer grant was revoked and the marker catalog restored. ChatGPT confirmed refresh, the native marker read succeeded at 15:21:07 and the test client exited at 15:21:14. Both boards and the socket were removed. The two visible cloud tasks remain in history.

**Verification in this checkout.** Node 26.7.0, OpenCode 1.18.18 and the temporary Skybridge 2.1.2 listener. The installed application remained unchanged. After the live run the Director updated the receipt reader to return the accepted IDs directly and validated the scripted request shape. The offline listener rehearsal and local replay passed again. `pnpm check` passed all 330 tests. Biome flagged a pre-existing dangling pnpm store link and suggested template syntax in an unrelated test. The five dot fixture and test files passed targeted lint. After building, run `node --test test/dot-handoff.test.mjs test/dot-mixed.test.mjs` for the board and MCP controls. Those tests simulate the dot and local execution. They require no tunnel or cloud session.

### 22 December 2026 · 15B.1 event probe

**Setup.** At `ff3c2f4`, use a synthetic queue and a random marker held only by the temporary listener. Reuse the private tunnel registration and replace its marker-only catalog temporarily. No live assignments, board database or model provider credentials. The user supplies the setup prompt in the dot and confirms that turn has ended.

**Observation windows.** Check for 60 seconds after a nonmatching queue item. Then send one signed matching event and allow five minutes for the event-specific marker read. Record subscription, delivery, exact reference read and unsubscribe separately. Confirm a further 60 seconds of silence after unsubscribe. A plain connectivity read cannot count as an event response. The listener expires after 30 minutes.

**Offline control.** Node 26.7.0 and Skybridge 2.1.2 used the same registration code as the temporary listener. The sandbox denied a loopback listener and automatic review timed out twice, so the control used the MCP HTTP handler in memory with a simulated receiver. It rejected the wrong queue, callback and challenge. An independent Standard Webhooks verifier checked the signed event. One matching reference returned a marker. Wrong and expired references failed. Repeat delivery and delivery after unsubscribe produced no event. Restoring the original catalog removed the Events capability and the ordinary marker still worked. This check exercised no real network.

**Live discovery and subscription (UTC).** The dedicated tunnel client 0.0.23 reported ready at 13:34:36. A plain marker read from the Director chat reached the Mac at 13:38:53. After two automatic browser approval timeouts the user handled the refresh. ChatGPT requested discovery, tools and events at 13:39:34–35. The user reported that Buddy confirmed the watch and ended its setup turn. The Mac received `events/subscribe` at 13:40:26 and verified the callback for the exact queue. The listener represents one private synthetic audience. This establishes event registration only and gives no reviewer authority.

**Live wake-up.** After automatic approval retries delayed the operator's release command, the user explicitly authorized it. No further prompt went to Buddy. One signed event carried one random reference. The event-specific read required that reference and returned a separate random marker.

| UTC | Mac observation |
| --- | --- |
| 13:49:09.280 | The publisher filtered the other queue locally. No webhook or tool call during the next 60 seconds. |
| 13:50:09.284 | Sent the matching `coordinator.attention_required` event. |
| 13:50:10.263 | ChatGPT accepted the signed webhook. |
| 13:51:32.770 | One call to `read_coordinator_marker` supplied the exact reference, 82.507 seconds after acceptance. |
| 13:51:42.971 | Unsubscribe completed 10.201 seconds after the read. |

**Independent check.** The marker relayed by the user from Buddy matched the digest recorded on the Mac. Buddy reported disabling the subscription after one tool call without a timer or polling. The server trace independently confirms one event-specific read and one unsubscribe. It cannot observe host scheduling internals. The earlier Director connectivity check did not carry the reference. The observed delay describes a single wake-up.

**Cleanup.** The listener recorded no further activity for the full 60 seconds after unsubscribe. At 13:54:23 UTC the original marker-only catalog was restored locally. The user confirmed a successful refresh. The Mac logged discovery and tool listing at 13:55:09–10, then a successful plain marker read from the Director at 13:55:22. The dedicated client stopped, the listener closed at 13:55:29 with exit code zero and its socket was gone. Studio remained separate. No board, Worker assignment or installed release changed.

**Temporary files.** Automatic approval review timed out twice on removal of the private temporary folder. Four inactive scripts and a trace containing timestamps and truncated digests remained on the Mac. The runtime key was referenced by path and never copied into the fixture.

### 22 December 2026 · 15B.2 private handoff

**Boundary.** The [disposable fixture](../../scripts/dot-handoff.mjs) creates a private temporary SQLite board with a synthetic owner and uses the existing Orchestrator role for the dot. Intake accepts one locally bound request ID for a fixed arithmetic brief. The Director receives only a projection of its two reports and decisions. Neither action enrolls a Director. No change to the installed catalogs, gateway or schema.

**Pairing.** [Dots can use connected account permissions](https://learn.chatgpt.com/docs/dots/computers-and-apps). The [private 6E approach](stage-6e-cloud-workers.md#private-mode-verification) requires a separate local confirmation of the public challenge within five minutes. The trial matches the host session and a private proof on every read and decision, checks the exact queue and event reference and restricts review to the original two attempts for 15 minutes. This trusts the single operator and private connection. A copied session and proof could be replayed. It cannot establish an independently authenticated account or prove the platform's dot identity.

**Offline checks.** The [regression tests](../../test/dot-handoff.test.mjs) exercised duplicate submission in the same service lifetime and an abort during the second child allocation. The abort left zero tasks, unchanged board events and no wake. A separate Node process committed both reports to the same board. The publisher waited for successful child exit and reconciled once. Its connection prepared zero SQL statements over 10.002 idle seconds and three across writer preflight and reconciliation. This relies on a cooperating writer. Independent writers, missed signals and restart recovery need separate verification.

**Scope.** The first fixture mistakenly requested Desktop-only research delivery under a delegated objective. The Store refused it. The corrected fixture uses ordinary synthetic text assignments. Tests denied the wrong session, proof, queue, reference, expired or revoked authority, Worker review, a later unrelated child and conflicting decisions. One in-memory Skybridge MCP replay verified the callback and signed single-reference event, read both reports, accepted 18 and requeued 34, then unsubscribed and restored the marker. The temporary reviewer catalog offers only pairing, reading and deciding. A requeue launches nothing.

**Verification.** Run `node --test test/dot-handoff.test.mjs` with a current build. All four cases passed. The initial sandboxed `pnpm check` denied Unix socket creation in eight lifecycle tests. The full rerun with socket access passed all 325 tests on Node 26.7.0. Build ID stayed `12f8e8f77329`.

**Live protocol.** Pair first and wait for the user to verify Buddy's public challenge and end of the setup turn. Require a verified callback for that challenge and queue. Submit the same bound request twice, wait for both reports and emit one opaque reference. If Buddy loses its proof or session, stop. Compare the local receipts against A = 18 and B = 35, where B deliberately reports 34. Require unsubscribe, revocation and catalog restoration. No Worker launches, reminders or operator coaching.

**Live trial, 22 December 2026 UTC.** The temporary Skybridge listener exposed `pair_trial_reviewer`, `read_trial_reports` and `review_trial_report` through Coordinator Probe Cloud. The event filter used the queue and public challenge. The proof stayed out of the filter, event, board and trace. The user sent Buddy the setup prompt and returned the public challenge. The Director confirmed it through the local control channel. No follow-up prompt from the Director went to Buddy.

| UTC | Observation |
| --- | --- |
| 14:33:17.928–26.453 | Pairing succeeded and the subscription callback was verified. |
| 14:34:21.560–21.684 | Two submissions returned the same objective ID. The writer committed both reports. One event left the Mac. |
| 14:34:22.168 | ChatGPT accepted the webhook. |
| 14:34:38.172 | The same session with its original proof fetched both reports in one call, 16.004 seconds after acceptance. |
| 14:34:42.494–45.943 | Two decisions committed. The second completed 23.775 seconds after acceptance. |
| 14:34:51.120 | The subscription ended 28.952 seconds after acceptance. |

**Independent check.** The local receipt showed A accepted for 4 + 6 + 8 = 18 and B requeued for reporting 34 when 3 + 5 + 7 + 9 + 11 = 35. The user's copy of Buddy's response agreed. The synthetic writer supplied both reports. No real Worker ran or corrected B. The server recorded one read and two decisions. Buddy reported no polling or timers. Internal host scheduling remains unobserved.

**Cleanup.** At 14:35:02.950 the grant was revoked and the local marker-only catalog restored. ChatGPT confirmed the refresh and a native marker call succeeded at 14:35:28.020. The dedicated tunnel client stopped, the listener exited cleanly at 14:35:34.455, the socket disappeared and the fixture removed its board. No live board, installed release or Studio configuration changed.

### 22 December 2026 · 15B.3 local supervision

**Question.** Can a paired dot request a single approved text assignment, end its turn and later review the result through the same watch without anyone running a command between those steps?

**Controls.** The existing [ACP replay](../../scripts/acp-replay.mjs) passed reconnect, cancellation and interruption. The [pilot](../../scripts/dot-handoff.mjs) binds the queue and request to one child task. A launch accepts only the paired session, proof, queue and launch reference. The Mac supplies all execution parameters. The [local runner](../../scripts/dot-worker.mjs) uses the real OpenCode ACP process and scoped Worker MCP with two scripted model exchanges. No MiniMax lookup or remote model call. Its second response requires a committed receipt while the harness is busy. Only after the ACP client observes process closure and the runner confirms the receipt and send count does the service issue a new review reference.

**Offline evidence.** A Skybridge MCP rehearsal simulated Buddy and verified the two signed events with a local receiver. Repeating the launch call produced one run, one claim and one completed report. The first event reference could not read the result. A late completion failed. The [regression tests](../../test/dot-handoff.test.mjs) also stopped a second send before transport with one reservation still unconfirmed and allowance remaining. Revoking that active run blocked a late report. This guard belongs only to the pilot.

**Initial live protocol.** Subscribe once to both phases. End the setup turn before local challenge approval. Allow the launch turn to finish while the scripted first response waits 35 seconds. This delay simulates work. Only the confirmed result and exit trigger the second event. Record the visible turn boundary, any prompts or approvals, decision, unsubscribe and cleanup. Stop on uncertain delivery. No restart or second launch.

**First live run, UTC.** Buddy paired and subscribed. The Director read its public challenge in the UI. ChatGPT accepted the launch event at 14:45:00.066. Buddy called the launch tool at 14:45:18.072 and ended the turn. OpenCode 1.18.18 claimed the attempt. At 14:45:55.196 the local relay recorded the end of the first scripted response including the stream stop marker. The board remained busy with no Worker tool call or report. A process sample showed 4,285,504 KiB resident and 99.3% CPU. The Director verified the child and parent, requested termination, then forced that child to stop after it ignored the first signal.

The harness exited at 14:47:08.578. The service withheld the review event. The Director sent an authorized cleanup message. Buddy unsubscribed at 14:47:57.134. The listener stopped and removed the board. This failed run required operator intervention. The behavior resembles the [earlier stall](../future-work/acp-coordinator.md#live-resource-observation) with a real provider. The scripted run establishes that a live provider is unnecessary to see this symptom. The cause remains unknown.

**Revised control.** Move the 35-second wait before runner acquisition, keep the model replies immediate and cap the active run at 12 seconds through the existing abort path. The delay gives Buddy time to finish the launch turn. It cannot publish a review event by itself.

The first delayed offline replay used a frozen fixture clock. After 35 seconds, the separate MCP process using wall time saw an already stale 15-second lease. The control failed before a report. The same rehearsal with wall time on both sides passed, including two signed events, duplicate launch delivery and refusal of the stale launch reference for review. The first live trial used wall time throughout, so the clock discrepancy applies only to the offline control.

**Repeat offline.** With the current build and local OpenCode installed, run `node scripts/dot-worker.mjs` from the project root. This short control scripts both reviewer and provider, exercises the real Worker, verifies one report after exit and accepts it on a fresh board. It omits the queue delay, private listener and hosted events. Run `node --test test/dot-handoff.test.mjs` for refusal cases. The full `pnpm check` passed all 327 tests after the cutoff change.

**Fresh live repeat, UTC.** A new board, pairing and subscription used the same temporary catalog. The Director sent one new setup message with an old queue in the filter by mistake. Buddy stopped to ask about the mismatch. The Director corrected the filter before pairing. No user relay, approval prompt for a tool, manual runner action or additional message was needed once the challenge was approved.

| UTC | Observation |
| --- | --- |
| 14:51:07.252 | The callback was verified. The Director matched Buddy's public challenge in the UI and approved one objective locally. |
| 14:51:25.208 | ChatGPT accepted the first webhook with the launch reference. |
| 14:51:41.087 | Buddy called the fixed launch tool. By 14:51:47 its separate “Launch requested” response was visible and the turn was idle. |
| 14:52:18.112 | After the deliberate queue delay, OpenCode had claimed the task and made the first scripted request. |
| 14:52:18.282 | The second scripted request showed the committed report while the harness was still busy. |
| 14:52:18.476–18.478 | The child exited. One run, claim and report were verified. A late write failed. The service sent a separate review reference. |
| 14:52:19.239 | ChatGPT accepted the second webhook on the same watch. |
| 14:52:36.563–40.771 | Buddy read the report once and accepted it 21.532 seconds after webhook acceptance. |
| 14:52:46.582 | Buddy unsubscribed. The Director's local receipt and Buddy's separate final reply agreed on 4 + 6 + 8 = 18. |

**Cleanup and limits.** The grant was revoked and the local marker restored at 14:52:59.265. ChatGPT confirmed the catalog refresh. A native marker read succeeded at 14:53:22.073. The dedicated client and listener stopped and the board was removed at 14:53:28.139. The socket was gone. The first run needed manual termination and cleanup. The repeat tested one fixed assignment through a temporary four-tool reviewer connection. The Mac supplied the scripted answer. No provider account, live board, cloud Worker, installation or Studio change. No automatic recovery from the original stall was demonstrated.

### 22 December 2026 · 15B.6 local baseline

**Question.** Which recurring job could disappear if the dot handles review? Compare the standalone [reviewer watcher](../../src/cli.ts) with [team dispatch](../../src/desktop-delivery.ts), which also delivers assignments and blocker replies. Reminders are optional. Count a saving only on a route that uses them today.

**Idle replay.** At `ff3c2f4`, Node 26.7.0 ran 450 iterations per empty in-memory board at two-second intervals on a controlled clock. Register one reviewer, use two unassigned Worker targets for the team cases and substitute a recording sender. Count SQL statements prepared by the polling functions, excluding setup and the SQLite change counter. All three cases recorded zero changed rows and zero sends.

| Checks per iteration | SELECTs in 15 simulated minutes | What could disappear |
| --- | ---: | --- |
| Reviewer alone, via [pollInbox](../../src/dispatcher.ts) | 900 | One dedicated watcher if the hosted route also handles retries |
| Two Desktop Worker targets and the reviewer | 2,700 | Only the reviewer checks while Worker delivery still runs |
| Same two targets, omitting the reviewer check in the fixture | 1,800 | The team process still has both targets to check |

The difference is 900 queries per window, one identity check and one due-item lookup per tick. These are logical reads. Disk traffic, CPU and host scheduling were unmeasured. A publisher scanning SQLite every two seconds could consume the saving. The Desktop team is a control for shared delivery costs. The proposed ACP and cloud team needs its own process count.

**Correction and interruption.** On fresh in-memory boards, script two Workers and a reviewer using the real Store and reminder logic. A reports 18 for `4 + 6 + 8` at 0.5 s. B reports 34 for `3 + 5 + 7 + 9 + 11` at 1.5 s. One reminder at 2 s covers both. Recompute each sum, accept A, requeue B with a reason and assign a fresh attempt. B returns 35 at 3 s. Its reminder arrives at 4 s. Times refer to simulated sender calls.

| Reviewer behavior | Result |
| --- | --- |
| Decide immediately | Two reminders. Final sum 53. |
| Pause after the second reminder with no new report | One additional send at 124 s, exactly 120 s after the pause. Final sum 53. |
| Pause and suppress all subsequent checks | One pending report after another 15 simulated minutes. This control exercises no dot. |

Both completed runs had three attempts, two acceptances, one requeue, an empty inbox, clean SQLite integrity and foreign keys, and no further send in 450 ticks. The [live 10.5 pause](stage-10-5-reminders.md#four-chat-repeat) also recovered on a 120-second retry with zero manual relays. The dot must demonstrate progress even when the last event was delivered successfully and the reviewer stopped before deciding.

**Cloud-off check.** Three local stdio clients used the pinned `12f8e8f77329` MCP server on one temporary file-backed board. Scripted actors repeated the same correction using read-only assignments. The recording transport captured three Worker prompts and two reviewer reminders. All three claims had delivery receipts. Two tasks finished with accepted values 18 and 35, no pending inbox item, zero cloud routes and clean integrity and foreign keys. The fixture closed the clients and removed the board. `pnpm run verify` passed, as did 22 reminder and delivery tests. This exercised no actual Desktop turn, provider, tunnel or live board.

**How to compare the live runs.** Use the sums above on separate boards with the same Worker mix for each reviewer. Repeat the dot run without setup. Stop one review after receipt and before decision. Measure from report commit to first authorized read and then to decision. Count initial setup, each job and recovery separately.

| Cost | Evidence so far | What to count on each route |
| --- | --- | --- |
| Operator work | [6E](stage-6e-cloud-workers.md#installed-release-and-cloud-check) needed Director relays and gateway controls. 15B.1 needed a watch prompt, two temporary catalog refreshes including restoration and a manual event release. | Relays, approvals, gateway operations, renewals and any repeated setup. Keep trial cleanup separate. |
| Delivery | 15B.1 ran a listener and tunnel client. It never detected a board commit. | Processes and idle reads across the whole route, including publisher, tunnel, gateway and runner. |
| Turns and recovery | Buddy read one marker 82.507 s after webhook acceptance. That interval starts after publication. | Native and event turns, duplicate wakes, model usage where available, recovery time, committed decisions and any intervention. Record unknowns explicitly. |

**Before the live comparison.** Keep the dispatcher. The strongest candidate for removal is a Director relaying the cloud Worker's correction, followed by a standalone reviewer watcher where one is running. The frozen ACP reviewer was experimental, so avoiding it saves future development only. The [live comparison](#22-december-2026--15b6-operating-comparison) tested the repeat and the switch back to local review without overlapping reminders.

## Outcome and lessons

**Recommendation · Narrow the approach to repeated mixed-team experiments.** In this workflow the Director can stay in the original chat once the two jobs are approved and paired. Buddy handled the cloud task launch, the exchange of challenges and the correction. Keep local Desktop delivery available. The installed server has no general dot reviewer connection.

| Criterion | Evidence and limit |
| --- | --- |
| Wake the intended dot | [15B.1](#22-december-2026--15b1-event-probe) traced a matching event to one marker read after an idle turn. The nonmatching control stayed silent. |
| Complete mixed work | [15B.4](#22-december-2026--15b4-mixed-team) established the correction path. [15B.6](#22-december-2026--15b6-operating-comparison) repeated it twice on one watch. Each job returned 53 from reports 1 and 3. The local harness used scripted responses. |
| Recover without repeating work | [15B.5](#22-december-2026--15b5-recovery) tested replay, revoked access and uncertain sends offline, then tunnel interruption and two pauses live. The mixed repeat also recovered one undecided report with a single additional event. |
| Remove recurring work | The [local control](#22-december-2026--15b6-operating-comparison) needed five Director relays after cloud task creation. Both hosted jobs needed zero. The Mac still handled recovery deadlines. Desktop teams still need their own delivery path. |

**Limits.** The operator approved a fixed batch on a private connection. The board, listener, tunnel client and local execution all required an online Mac. The grant depends on a trusted operator, host session and private proof. The [earlier OpenCode stall](#22-december-2026--15b3-local-supervision), loss of a native callback before any board report, full gateway restart and long-running renewal remain unresolved. The trial showed no general reduction in model cost or elapsed time.

**Release.** Stage 14 remains installed and cloud access is off. The Director can inspect the trial evidence here. No general intake, deployment, permanent pairing or next stage was approved. Reconsider a further pilot when a real project needs repeated handoffs between local and cloud Workers.
