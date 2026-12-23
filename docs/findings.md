# Engineering findings

Use these lessons when a similar decision comes up in another stage. Check the linked evidence and limits before applying a finding to a different environment.

| Situation | Decision |
| --- | --- |
| Estimating SQLite contention from team size | [Count idle write transactions and measure lock waits](#sqlite-writes-during-idle-polling) |
| A supervisor died during assignment or delivery | [Inspect the checkout and the send independently](#operational-ownership-and-interrupted-assignment) |
| A local listener disappeared during shutdown | [Hold ownership until admitted work finishes](#foreground-ownership-during-drain) |
| An apply process died before returning | [Compare destination bytes and the application receipt](#interrupted-file-publication) |
| A reviewer sees only recent tasks | [Check attention independently of activity](#board-pages-and-outstanding-decisions) |
| Adding or renaming a Skybridge view | [Test a previously built checkout](#skybridge-view-upgrades) |
| A Worker has a prepared checkout but has not claimed it | [Check assignment delivery separately from reminders](#assignment-delivery-and-review-reminders) |
| A reminder sender waits for an entire review turn | [Test a competing send at lease expiry](#long-review-turns-and-delivery-leases) |
| A reviewer stops with an empty inbox | [Reconcile the objective and child attempts](#interrupted-reviewer-recovery) |
| A Worker appears available after a long absence | [Check reachability separately](#worker-availability-and-reachability) |
| A replacement claims an interrupted task | [Check which context the claim actually returns](#replacement-worker-context) |
| A replacement needs a specific next step | [Send a scoped reviewer note](#reviewer-notes-for-replacements) |
| An MCP Events client reports no support | [Check protocol negotiation and server capabilities](#mcp-events-discovery) |
| An event reappears after resubscription | [Check when the consumer saved its cursor](#mcp-events-replay) |
| A second turn wakes on the same Worker thread | [Reconcile claims and distinguish turn identity from write authority](#worker-turns-and-director-requests) |
| Running checks on bracketed file names | [Test literal selection with a failing neighbor](#literal-paths-in-git-and-node) |
| Preparing an offline pnpm check | [Include registry metadata and test a clean guest](#offline-pnpm-checks) |
| A scripted replay prints success | [Require the final state before reporting success](#replay-completion) |
| A VM command timed out | [Enforce the deadline on the host and retire the guest](#microsandbox-timeouts) |
| Evaluating a restricted Worker connection | [Test MCP permissions and host isolation separately](#worker-connections-and-host-isolation) |
| Adding or changing an ACP adapter | [Exercise teardown with a live tool connection](#adapter-teardown-and-delivery-authority) |
| A new ACP harness discovers the assigned MCP server | [Check actual tool authority and subscription settings](#antigravity-session-checks) |
| A Worker reports but the harness stays busy, or a turn ends without a report | [Check the receipt before retrying or stopping work](#worker-completion-and-harness-shutdown) |
| A local Worker prompt can trigger several provider requests | [Reserve each send at the relay](#provider-request-accounting) |
| A fresh connection passes but a Desktop chat still has old tools | [Verify the build loaded in the target chat](#pinned-releases-and-desktop-reloads) |
| A local cloud catalog matches the build | [Check remote discovery separately](#cloud-tool-discovery-after-an-upgrade) |
| A release rollback could reopen an upgraded board | [Check schema compatibility before selecting an older build](#what-survives-rollback) |
| A second chat needs access to a board | [Check which permissions and reminder destination pairing affects](#accessing-an-existing-board-from-another-chat) |

## SQLite writes during idle polling

**21 December 2026 · Code inspection at `241fff3`.** The installed-mode [ACP loop](../src/acp.ts) can renew a lease from the timer, loop condition and [job acquisition](../src/acp-runs.ts), even with no queued job. [Team dispatch](../src/desktop-delivery.ts) requests a write transaction for each target before it knows whether a send is due. An empty reservation can take a lock without changing rows.

Measure idle and active traffic separately before sizing a writer queue. Distinguish lock requests, wait time, time holding the lock and committed changes. Recheck when polling, lease policy or database ownership changes. The [service proposal](future-work/persistent-coordinator-service.md#where-to-measure-first) records the estimates and untested performance questions.

**21 December 2026 · [Measured idle replay](reports/stage-8-9-concurrency.md#phase-c-evidence).** Count implicit updates as well as BEGIN calls. One 25-target sweep across four teams and two runner ticks requested 35 writes. Read-only hints and the retained timer reduced this to two. Bind the target before skipping an incomplete checkout and revalidate every positive hint inside the reservation. Repeat [replacement and stale-claim checks](../test/desktop-delivery.test.mjs) and [lease fencing](../test/runner.test.mjs) after any polling change. Idle savings do not predict burst capacity.

**Burst traffic.** [Matched and clean trials](reports/stage-8-9-concurrency.md#clean-repeat-and-audit) showed overlapping direct pass and fail results at 25 simultaneous completions. Judge repeated latency distributions including IPC and queue time, and retain synchronized and staggered inputs. The shared writer benefit in the synchronized case needs rechecking on different hosts, transports and longer workloads.

**21 December 2026 · [Independent review corrections](reports/stage-8-9-concurrency.md#phase-g-evidence).** Model dispatcher groups per reviewer before assigning client processes. The original 100-Worker idle simulation exceeded 16 targets per dispatcher. An 800 ms publication delay also exposed a missing report dependency. Bind dependencies before scheduling, retain original arrival times and count missed deadlines separately from missing replies. Check aggregate percentiles against operation counts and maxima before trusting any pass flag. Repeat [the negative tests](../test/concurrency.test.mjs) when changing the schedule or evidence format.

**22 December 2026 · [Reviewer and team polling](reports/stage-15b-dot-coordinator.md#22-december-2026--15b6-local-baseline).** Count reads and processes separately. Over 450 simulated idle ticks, omitting the reviewer check removed 900 of 2,700 queries for two unassigned Desktop targets. The team loop still had Worker delivery to handle. Count a retired process only when its last responsibility disappears, including retry after an interrupted review. Include any replacement publisher's idle work.

## Foreground ownership during drain

**21 December 2026 · [9.2 lifecycle experiment](reports/stage-9-persistent-coordinator.md#lifecycle-results).** On macOS with Node 26.7.0, closing a Unix listener removed its pathname while a connected peer remained active. A second listener successfully bound that name. Keep an independent reservation through drain. Canonicalize the board first and reject hard-link ambiguity before opening SQLite. Repeat the [simultaneous alias starts and mid-drain contender](../test/lifecycle.test.mjs) when changing the transport or filesystem.

Killing the process during the submission update and after commit produced the same unavailable response. Only the latter stored the ID. An unreachable endpoint cannot authorize takeover or replay. Verify the old process has stopped and compare durable effects before clearing a reservation. The tested grant has a single database effect. [File publication](#interrupted-file-publication) needs separate evidence.

## Operational ownership and interrupted assignment

**21 December 2026 · [9.3 process trials](reports/stage-9-persistent-coordinator.md#phase-93-evidence).** In the trusted local fixture a separate SQLite lock serialized supervisors without blocking direct MCP clients. A second dispatcher could still reserve a send through its own connection. Check every entry point that can cause the effect. The pilot guards the reservation itself and leaves the Worker's claim available after an owner crash. Repeat the [alias race and direct dispatcher control](../test/supervisor.test.mjs) if the launcher, database connections or reservation SQL change.

Git can create a checkout before the assignment transaction commits. A hard kill left zero attempts and one worktree. The old manual path could create another. Commit intent before provisioning, hold an unmatched intent and inspect the actual worktrees and stopped writers before any repair. Separately, a durable send in `sending` can mean either side of the transport call. Check the exact generation and claim. The simulated receiver can permanently close a ticket. A missing [Desktop queue entry](#worker-turns-and-director-requests) does not provide that evidence. Reacquiring the lock alone never authorizes a retry.

## Interrupted file publication

**21 December 2026 · [9.7 two-file recovery](reports/stage-9-persistent-coordinator.md#phase-97-evidence).** A killed publisher left one reviewed file and one baseline file. A second board targeting the same checkout could not see the first board’s SQLite intent. A checkout hold kept that second board from publishing even after the test restored the baseline. Inspect each destination hash alongside the application receipt. A leftover hold can also follow a successful commit. Verify the writer has stopped and reconcile the owning board before deciding whether to clear it.

**21 December 2026 · [8.9 crash rehearsal](reports/stage-8-9-concurrency.md#phase-e-evidence).** A killed writer left the reviewed file on disk while the board showed no application. The restart rejected a second apply. A caught error can run the undo handler, a killed process cannot. Stop and reconcile the writer, application event, current verification, baseline and every destination hash before any retry. Preserve unrelated edits and require an owner decision for discrepancies. The rehearsal restored a known disposable file and verified again. It grants no authority to overwrite a real destination.

Repeat [hard termination](../scripts/concurrency/recovery.mjs) and [caught rollback](../test/workspaces.test.mjs) when changing publication, process ownership or filesystem. A one-file kill cannot establish recovery for a partial multi-file edit or power loss.

**21 December 2026 · [Implementation request replay](reports/stage-9-persistent-coordinator.md#scripted-results).** Persist intent separately before publication. A kill before commit and a kill after commit both left the expected file. Only the second had a matching event. Check the current verification even when projecting pending status. A stale receipt initially advertised readiness although application itself refused it. Repeat both kills and the superseded verification case when changing the transaction or reconnect path. A pending intent is a reason to inspect, even after someone restores the old bytes.

## Skybridge view upgrades

Run `pnpm check` in a previously built checkout as well as a clean copy. [Stage 13](reports/stage-13-mission-control.md#upgrade-findings) compiled in isolation while the existing checkout still had the previous view names in `.skybridge/views.d.ts`. Let Skybridge regenerate this file before standalone type checking. When the packaged resource list changes, test the digest of the previous release and a new release with a missing asset.

## Board pages and outstanding decisions

A busy event stream can push a stalled attempt off every recent preview. For each open attempt, check its own latest task event and update time. Count inspections and pending mail across the reviewer's scope before selecting a page. A cursor continues one list. It cannot establish that other queues are empty.

For [Mission Control](reports/stage-13-mission-control.md#independent-checks), use `counts.attention` and `tasks/attention` for the reviewer's distinct tasks. The older `attentionTaskIds` preview belongs to `tasks/inspect` and covers only recovery signals. Check exhausted reminders separately.

In the [8.6 replay](reports/stage-8-system-review.md#board-read-and-panel-results) the oldest stalled attempt was absent from the latest events and reachable on the second inspection page. Keep that case when changing how [operational state](reports/stage-8-system-review.md#87--separate-operational-state-and-make-upgrades-explicit) is stored. A bounded response alone says little about database work. Check query costs separately, especially correlated scans of historical sessions.

## Worker availability and reachability

**22 December 2026 · [Simulated inactivity](future-work/concord-comparison.md#availability-and-reachability).** Treat `availableWorkerIds` as assignment eligibility. The Worker remained listed 24 simulated hours after cancellation. Check an authorized delivery receipt and the current claim before concluding that a Worker received work. Recheck when the roster or receiving harness changes. This test measured no live session.

## Replacement Worker context

**22 December 2026 · [In-memory recovery](future-work/concord-comparison.md#replacement-handoff).** Check the replacement's claim and inbox before assuming it knows what the previous Worker learned. The reviewer retained recovery evidence, the replacement got the original criteria and its access to the old attempt was denied. Repeat the [Store example](../.agents/skills/coordinator-director/references/experiment-guidelines.md#run-an-in-memory-store-experiment) when recovery, scope or claim contents change.

## Reviewer notes for replacements

**22 December 2026 · [Scripted message](future-work/concord-comparison.md#replacement-handoff).** A supervisor's explicit next step appeared in the new Worker's inbox. For a Worker with inbox access, try a brief, authorized note before extending evidence access. Confirm receipt separately. Recheck on the target harness, especially where the [cloud tool list](../scripts/cloud-tools.json) omits inbox reads. No live wake or time savings were measured.

## MCP Events discovery

**22 December 2026 · [Verify the cloud checkout before the mixed trial](reports/stage-16-event-driven-coordinator.md#166-live-opencode-2-trials).** A saved environment listed as ready and runnable did not yield a verified checkout in a new task. The same task later ran the Git command successfully with the watch and tunnel off. Check the actual output and revision in the selected task before committing further resources. A Worker also attributed a stop to a script error while the native history showed only a successful file read. Ask for the command, exit status and observed result. Leave the cause open when the records cannot establish it. On [reuse of the checked task](reports/stage-16-event-driven-coordinator.md#166-verified-mixed-project), a fresh Git check and six numbered reads matched all 1,498 published lines. Still require a committed report before review.

**22 December 2026 · [Discovery before pairing](reports/stage-16-event-driven-coordinator.md#166-live-project).** Exercise `tools/list` before the first assignment. In the private rehearsal Skybridge added a compatibility copy of the security schemes to the advertised Worker definitions. Returning the original objects changed the later catalog comparison. Return a copy for discovery and compare the unmodified seven definitions with the approved catalog. The [project test](../test/dot-project.test.mjs) follows that order.

**22 December 2026 · [A brief can exceed one Worker's assignment](reports/stage-16-event-driven-coordinator.md#166-live-project).** Buddy forwarded the whole comparison to the cloud task. The Worker stopped because its claim excluded the operator guide. Give the reviewer a short division of responsibilities and return the exact Worker criteria with the approved attempt. The reviewer can forward those criteria directly. Preserve the narrower claim when a prompt disagrees.

**22 December 2026 · [Review listener replay](reports/stage-16-event-driven-coordinator.md#161-offline-replay).** Skybridge 2.1.3 verifies a callback before it runs `onSubscribe`. Check the intended subscriber, filter and destination before that outbound request. Recheck authorization when verification returns. A delayed response restored a cancelled watch in the first [timing test](../test/dot-events.test.mjs). Invalidating pending verifications on unsubscribe kept the next report silent. Repeat this test when changing Skybridge or the request transport.

**22 December 2026 · [Dot wake-up through a private plugin](reports/stage-15b-dot-coordinator.md#22-december-2026--15b1-event-probe).** Refresh the plugin catalog with the test listener running. Distinguish discovery, callback verification, webhook acceptance and action in the subscribed dot. Use a random event reference to fetch a separate marker. In 15B.1 the correct read arrived 82.507 seconds after webhook acceptance, followed by unsubscribe. A one-minute timeout would have missed it. One successful read establishes neither reviewer identity nor a delivery guarantee.

**22 December 2026 · [Scoped dot review](reports/stage-15b-dot-coordinator.md#22-december-2026--15b2-private-handoff).** Separate the public pairing challenge, the private proof and the wake reference. The same host session and proof survived the event turn in one test. Require an exact match again on each decision. One callback can cover multiple committed reports. Waiting for a known writer to exit avoided idle SQL in this fixture. A missed signal or independent writer needs its own recovery check.

**22 December 2026 · [Two event turns on one watch](reports/stage-15b-dot-coordinator.md#22-december-2026--15b3-local-supervision).** Give launch and review distinct references. Build the queue filter from one value. Buddy caught a stale queue in the second setup and needed an extra message. For a real ACP process, keep the board and Worker clocks aligned. A 35-second wait against a frozen board clock exceeded the 15-second lease seen by the Worker. A separate live run stalled after a scripted reply, so keep the exit check and a bounded stop even without an external provider.

**22 December 2026 · [Native cloud handoff](reports/stage-15b-dot-coordinator.md#22-december-2026--15b4-mixed-team).** Include the verified checkout directory as well as the revision in the delegated brief. A fresh cloud task started in `/workspace` while the prepared repository was in `/workspace/orchestrator`. A plain `git rev-parse HEAD` in the parent failed. Use `git -C <verified-directory> rev-parse HEAD` and check again when changing environments. Keep the native task ID separate from the MCP session and the current assignment. Only the matching grant authorizes a claim.

**22 December 2026 · [One event, four native callbacks](reports/stage-15b-dot-coordinator.md#22-december-2026--15b4-mixed-team).** Where the host already returns a task completion to the reviewer, check that path before adding another notification. Buddy used it to review both reports and repeat only the failed calculation. A new challenge and assignment kept the old proof from carrying over. The local Worker had exited before the first review. Recheck the timing if a local Worker can finish later or the reviewer can stop before recording a decision.

**22 December 2026 · [SDK experiment](future-work/mcp-events.md#sdk-experiment).** Check negotiated protocol and advertised capabilities before diagnosing a missing event. With TypeScript SDK 2.6.0, automatic negotiation exposed the synthetic server's extension where the default client did not. The installed Coordinator still advertised no Events capability. Repeat after client or server upgrades and verify native host behavior separately.

**22 December 2026 · [Desktop subscription test](plans/stage-15-local-mcp-events.md#151-host-subscription-test).** Before creating a reviewer chat, check whether the bundled app-server accepts `mcpServer/event/stream/start` for the intended server. Runtime `0.179.0-alpha.5.1` discovered Events over local stdio even with default features, then rejected subscription with `-32600` because only hosted apps were eligible. Check the error message and server trace. Repeat on a change to host eligibility. A successful subscription would still need an idle-chat trial.

## MCP Events replay

**23 December 2026 UTC · [SQLite notifications across processes](reports/stage-16-event-driven-coordinator.md#167-cross-process-recovery).** On this Mac, watching the containing directory could miss a report until the writer closed. Watching SQLite's WAL directly caught it while the connection stayed open. Page reuse after a checkpoint produced `rename` even with the same device and inode. Check file identity before assuming replacement. A watch opened during I/O also missed an immediate write. Recheck once after a full event loop turn.

A hint can arrive before commit. Use a short, nonblocking SQLite write transaction to check the connection's data version, then release the lock before reconciling. Bound retries on contention and restore the original busy timeout. Test a rollback, an open writer, a post-commit kill and recovery after reopening. Advance the board clock separately from real lock retries. Freezing both clocks hid an 8 ms retry in the first timing harness. Keep the lost-hint control and test the actual target filesystem before relying on notifications.

**22 December 2026 · [Recovery after resumption](reports/stage-16-event-driven-coordinator.md#167-recovery-after-resumption).** Check the host step and next deadline after answering the newest question and resuming beyond the original attempt deadline. Even when the hosted reader correctly hid the older blocker, recovery treated it as unrelated unread mail and skipped the 30-second check. Use the later blocker ID as evidence of supersession even after acknowledgment. Preserve the original rows and test ordinary mail separately.

**22 December 2026 · [Delivery between publication and inspection](reports/stage-16-event-driven-coordinator.md#167-independent-review-fixes).** A snapshot can see a due message that the preceding publication missed. In tests, commit on a second connection in that gap and withhold every later signal. Assert one wake and one delivery try before the next attempt deadline. A reviewer step of `review` alone proved only discovery. Also test a Worker resuming and blocking again on the same attempt with identical text and timestamps. Select the newest blocker ID before checking acknowledgment so that answering it cannot uncover an older question.

**22 December 2026 · [Count stored replies separately from prompts](reports/stage-16-event-driven-coordinator.md#167-first-implementation).** A single Desktop receipt can hide duplicate answers in SQLite. Replay the same question while the sender is in flight, after the Worker acknowledges and from a fresh pairing. Count all reply rows on another connection, including acknowledged mail. Interrupt the acknowledgment to verify that the write rolls back. The [candidate](../src/dot-requests.ts) links the reply ID to the question in its acknowledgment note. It rechecks the managed assignment and exact answer on replay. The sender independently reserves only the matching unread reply. An uncertain send still requires operator inspection.

In the [packaged test](../test/dot-installed.test.mjs), a recording executable on an isolated PATH received one fixed prompt after two tool calls. A separate test paired a managed blocker with unrelated text mail. Only the visible item spent a reminder try. Check the lease and the reader together whenever the hosted scope changes.

**22 December 2026 · [Two Workers sharing one timer](reports/stage-16-event-driven-coordinator.md#167-shared-timer-and-late-writers).** Test each attempt's deadline with a sibling accepted, awaiting review and blocked. Choosing a deadline from the reviewer step delayed a silent report until the sibling's retry or grant expiry. Taking the earliest outstanding deadline found it in all three cases. Count discovery, authorized reads and reminder sends separately. Discovery must respect an existing reminder lease.

Reconcile after an observed operation settles or its supervised writer exits, including error paths. The same post-commit kill was recovered on observed exit and missed when exit was withheld. Keep an unobserved late writer on a supported recovery path. A prior hold cannot establish whether a report arrived later.

**22 December 2026 · [Deadline and watcher failures](reports/stage-16-event-driven-coordinator.md#167-bounded-recovery-experiment).** In a sandbox, Node returned a directory watcher and then emitted `EMFILE`. Handle both thrown errors and the watcher's error event. Test an early notification with the write transaction open, then suppress the commit hint. Closing every connection and reopening the board exercised real WAL recreation without manually changing SQLite files.

An attempt deadline survived reconnect and bounded the wait for a missing report. A transaction spanning the deadline still committed unseen. Require a further observation or a genuine end to writing before claiming recovery. Eight overlapping signals also selected a stale lease deadline. One active reconciliation and one pending signal preserved the recorded retry time with two checks and one wake.

**22 December 2026 · [Mixed inbox and silent writer](reports/stage-16-event-driven-coordinator.md#167-offline-delivery-probes).** Compare the IDs a reminder leases with the items the recipient can actually read. A simultaneous completion moved an invisible blocker to `awaiting_ack` in either commit order. Delaying review spent a second try on it. Accepting the report left no hosted retry for the blocker. Check the remaining inbox after each decision.

Test a silent commit *after* the last one-shot check. A killed writer left a pending report unseen until grant expiry when filesystem hints were suppressed. On three disposable boards the containing directory reported a WAL change and no main database change. Forwarding the hint triggered one wake each time. File changes can prompt reconciliation. Keep an independent deadline for a lost hint and verify the current SQLite state before sending.

**22 December 2026 · [A hosted reviewer can miss a local blocker](reports/stage-16-event-driven-coordinator.md#166-verified-mixed-project).** A recording sender received a prepared Worker assignment and one authorized reply after a local reviewer answered. The [hosted reader](../src/dot-requests.ts) selects completed reports. With a blocked attempt it returned no report or review notice. When testing a new reviewer route, make the Worker ask a question and verify that the reviewer can read and answer it before testing delivery of the reply.

**22 December 2026 · [Competing senders](reports/stage-16-event-driven-coordinator.md#166-live-project).** Two dispatchers can respect a shared lease and still select different channels for the same reviewer over successive retries. A recording Events sender went first. The public `3e79799` Desktop sender stayed quiet at 119,999 ms and took the retry at 120,000 ms. The [candidate guard](../src/dispatcher.ts) refused Desktop at both original send and retry for a reserved reviewer. Keep older binaries away from request boards. Test through the first retry deadline when changing either route.

**22 December 2026 · [Installed loopback rehearsal](reports/stage-16-event-driven-coordinator.md#165-installed-rehearsal).** Skybridge 2.1.3 rejected an HTTP loopback subscription with `NODE_ENV=production` after discovery succeeded. Run only the disposable listener child in test mode with a fixed loopback destination. Verify the release digest, loaded marker and pin independently because the ordinary runtime reports development outside production. Keep production callback restrictions intact. Repeat discovery and actual delivery separately when changing the SDK or host. This test establishes no live subscriber identity.

**22 December 2026 · [Wake identity across crashes](reports/stage-16-event-driven-coordinator.md#164-offline-recovery).** The [successive jobs test](reports/stage-16-event-driven-coordinator.md#163-offline-mixed-review) needed request scope because reminder counters restart on fresh boards. Even within one request, the owner's unrelated reminder changed the reviewer's retry ID. Keep the ID on the request through an uncertain send. Advance it with the delivery receipt or the last relevant acknowledgment. Killing the listener before HTTP and just after acceptance produced the same retry ID at lease expiry in both cases. A fresh pairing still needs a new reference. Revisit this if multiple senders ever share a reviewer.

**22 December 2026 · [Reopening a mixed review](reports/stage-16-event-driven-coordinator.md#164-offline-recovery).** An empty inbox can mean no reports yet or both already accepted. Check the attempts, receipts and run before choosing a next step. A reopened connection lacked the previous temporary cloud grant. On confirmed replacement, retire the old approval, keep committed evidence and hold unfinished remote work for inspection. Supply the new reviewer reference even when no wake is due. A one-shot check caught a missed callback without repeated scans. This depends on the host signaling controlled writes and reconnects.

**22 December 2026 · [Request receipts after requeue](reports/stage-16-event-driven-coordinator.md#162-offline-handoff).** Requeue clears `tasks.attempt_id`. Looking up only the current attempt loses the decision and can follow a later reassignment. Save the original attempt ID with the request. Read the owner's decision for that attempt and withhold evidence when it is no longer current. The regression accepts a replacement result and verifies that the first requester still sees only the requeue.

**22 December 2026 · [Hosted task callbacks and review deadlines](reports/stage-15b-dot-coordinator.md#22-december-2026--15b6-operating-comparison).** Count the handoffs the Director carries after setup. In the local control the Director relayed five messages for a cloud Worker. Buddy needed zero for each of two jobs on one watch. Native callbacks handled the ordinary follow-ups. When Buddy stopped after reading the final report, no Worker turn remained to wake it. A single deadline on the Mac brought it back. Keep one sender and check for undecided reports even after a successful read. A missed callback before any report exists needs a separate test.

**22 December 2026 · [Interrupted review](reports/stage-15b-dot-coordinator.md#22-december-2026--15b5-recovery).** After an uncertain webhook receipt, retry the same occurrence with the same event ID. After a recorded delivery, give a later reminder a new ID. In either case, read the undecided reports again under current authority. Replaying the old reference after A was accepted returned only B. Keep a single sender per reviewer. The fixture's receipt counter assumes one isolated board.

**22 December 2026 · [Reviewer expiry](reports/stage-15b-dot-coordinator.md#22-december-2026--15b5-recovery).** Check unresolved messages as well as `needs_attention` at the end of a grant. Three failed deliveries surfaced immediately on the third failure. Three accepted deliveries with no decision stayed `awaiting_ack` when the 15-minute grant expired before the minute-22 check. Preserve the work for authorized inspection and keep delivery suspended. Recheck against the actual retry intervals and grant duration.

**22 December 2026 · [Reading a result after expiry](plans/stage-17-overnight-cloud-operation.md#planning-evidence).** The [request channel](../src/dot-requests.ts) checks the brief deadline for both submission and status. At `dc04280` the Director lost access to an accepted finding exactly at expiry. The decision and evidence survived reopening the disposable board two simulated hours later. When designing a later handoff, test read access independently of execution, including revocation and pending owner review. Extending the brief would also extend the window for work.

**22 December 2026 · [Cursor experiment](future-work/mcp-events.md#sdk-experiment).** Process an event durably before advancing the saved cursor and deduplicate repeated IDs within a subscription. Saving while handling event 2 replayed 2 then 3. Saving after requesting the next item resumed at 3. Recheck iterator semantics on SDK upgrades and test process loss separately. The server stayed alive throughout.

## Long review turns and delivery leases

**22 December 2026 · [ACP timing test](future-work/acp-coordinator.md#a-long-turn-can-outlast-the-send-lease).** A send lease covers delivery. If a new transport waits for the whole review, check a competing poll and recovery after process loss. Two scripted senders could overlap after 30 seconds on the simulated clock. A busy hint suppressed that repeat but expires. Check the durable decision independently of turn completion. No duplicate Desktop or model turn was observed.

**22 December 2026 · [Live delegated review](future-work/acp-coordinator.md#live-result-and-limits).** One OpenCode review timed out at 180 seconds. Another reached its first inbox read after about 153 seconds and finished correctly. Treat a provider stream ending, an inbox tool running and a decision committing as separate observations. Before shortening timeouts or retrying, check existing receipts and whether the original reviewer can still act.

## Interrupted reviewer recovery

**22 December 2026 · [Six interruption points](future-work/acp-coordinator.md#recovery-after-interruption).** After confirming the previous reviewer has stopped, inspect the current objective, child tasks, attempts and pending reports together. A committed requeue can still need reassignment. A completed team can still owe the owner an integrated report. For an ordinary requeue, read the task's event for that attempt. `inspect_attempt.retryReason` depends on a requested effort change. Check provider reservations and delivery separately. Preserving one decision does not guarantee one billed turn.

**[Resource observation](future-work/acp-coordinator.md#live-resource-observation).** One isolated OpenCode 1.18.18 process stayed busy after the relay finished, reaching a 9.8 GB physical footprint. In further experiments, bound the child process and record its resource use alongside relay completion, MCP calls and committed effects. The cause remains unresolved.

**[Offline safeguard rehearsal](future-work/acp-coordinator.md#safeguard-rehearsal).** A cutoff preserved a valid report while a later provider request remained unconfirmed. Check all attempts for the task. Requeue can clear the current attempt, and even owner acceptance cannot establish what the provider processed. Hold automatic retries until the uncertainty is resolved.

**[Combined reviewer restart](future-work/acp-coordinator.md#combined-reviewer-restart).** Check unresolved provider requests before calling `pollInbox`. Refusing the send inside its callback consumed both remaining tries and moved a pending review to `needs_attention`. Checking first preserved the reminder until a matching synthetic receipt arrived. Recheck authority at send time.

## Assignment delivery and review reminders

A prepared checkout proves allocation. Before retrying, inspect the Worker receipt, actual thread and claim. [Managed delivery](operator.md#managed-desktop-delivery) can queue one assignment per named Worker and one authorized blocker reply. An inbox-only grant cannot send assignments.

**23 December 2026 · [Who sent the reminder?](reports/stage-16-8-delivery-simplification.md#director-check)** To test cross-process observation, give only the original reviewer a delivery grant. Use a separate ordinary Worker to commit the report. The old stdio fixture at `1e897aa` gave both processes the same authority, so a single recorded reminder could hide a missed commit on the reviewer. Check which process can send, count the lease and verify the explicit decision separately. Recheck this assumption when registration or delivery ownership changes.

**23 December 2026 · [Measuring idle delivery](reports/stage-16-8-delivery-simplification.md#final-verification).** Confirm that each process's counter sees startup activity. Record the task update and claim timestamps before waiting. In a 75-second window after a claim, the hosted listener checked at 30 and 60 seconds and the Desktop reviewer at 60. All other measured intervals stayed quiet. Compare activity with actual board deadlines again when changing the timer or the workload.

**23 December 2026 · [Packaged comparison](reports/stage-16-event-driven-coordinator.md#167-packaged-comparison).** Keep a reviewer connection open across turns. A one-shot client exits too soon to observe independent commits. The local reviewer can handle a second report while its reminder is already queued. Count empty turns separately from duplicate decisions and always reconcile the full inbox. During pairing Buddy initially reported failure even though the host had generated a challenge. Asking for the same public challenge resolved setup without granting access or creating a second watch.

**22 December 2026 · [16.7 local rehearsal](reports/stage-16-event-driven-coordinator.md#167-local-desktop-delivery).** Share the last attempt ID recorded when permission was granted. Looking up only the current task on reconnect can select a replacement. In the rehearsal the first assignment consumed the slot even if cancelled. For an after-commit check, have the recording queue open a second SQLite write transaction and verify the reservation before returning. Separately test the case where the writer exits before it can call the queue.

**20 December 2026.** In the [8.4 supervised trial](reports/stage-8-system-review.md#external-objective-baseline), two waiting Workers needed two Director messages after successful allocation. One later message resumed review and confirmed stopped writers. The [regression test](../test/preflight.test.mjs) distinguishes the unclaimed state from a report that can trigger a reminder. When adding delivery automation, repeat both cases with a lost response and check for duplicate delivery before counting relays.

**20 December 2026 · [8.5 live result](reports/stage-8-system-review.md#desktop-delivery-and-catalog-results).** A Worker claim and a reply acknowledgment each settled a distinct durable send. A later completion waited 82.5 seconds because the reviewer left the first report pending for joint verification. Check pending deliveries and the current retry deadline before interrupting an idle reviewer. Measure this delay separately from assignment delivery. If reminder grouping changes, repeat the staggered two-report case and check for duplicate decisions, including after a lost response.

**21 December 2026 · [8.8 external repeat](reports/stage-8-system-review.md#external-objective-repeat).** Include explicit stopped-writer confirmation in each Worker report. On a reminder, reconcile all pending decisions before leaving the inbox. The second report arrived six seconds after the reminder was queued. The reviewer found both, verified the combined result and retired the workspaces without a Director message. Continue to check each receipt separately. A single wake-up does not guarantee that every report has arrived.

## Worker turns and Director requests

**21 December 2026 · [Local harness evidence](reports/development-pilot.md#experiment-6--evidence-from-the-local-codex-harness).** On `codex-cli 0.177.4` a client message ID linked queue entries to user messages across restarts. Duplicate submissions with that ID still produced separate turns. A completed turn left the board receipt uncertain until the Worker claimed its attempt. Treat IDs as lookup aids. Neither an empty queue nor deletion proves a delayed send cannot arrive. Keep the [operator check](operator.md#managed-desktop-delivery) before retrying.

**21 December 2026 · [Duplicate Worker wake-ups](reports/development-pilot.md#experiment-7--duplicate-worker-wake-ups).** One successful claim does not establish exclusive execution by one turn. Two connections with the same Worker identity raced for one attempt. The losing connection could still record progress and submit a report when it deliberately ignored the stop rule. On a duplicate assignment prompt inspect the exact attempt, stop after a denied claim, and reconcile an existing claim with the reviewer. Verify the actual work before acceptance. A crash before and after the action can leave identical board receipts.

**21 December 2026 · [Claim ownership pilot](reports/development-pilot.md#experiment-8--who-may-write-after-a-claim).** Possession of a copied claim token allowed a second execution of the same Worker to write. A separate trusted runner handle distinguished the executions on disposable boards. Keep proof out of shared transcripts, check ownership inside each write transaction, and retire the old proof on handoff. Test checkpoint restoration before requiring a claim on every submission. A reviewer seeds the replacement before it can claim. The pilot does not establish that Desktop supplies a trusted per-turn identity.

**21 December 2026 · [Research delivery](reports/stage-10-simplification.md#live-repeat-and-decision).** A received prompt does not prove that the assignment kept its original scope. A synthetic attempt acquired a workspace between research reservation and claim. [10.4](reports/stage-10-simplification.md#candidate-acceptance) now preserves that intent from assignment through claim in the development build. The separate reviewer reminder loop already works for workspace-free reports.

**21 December 2026 · [Reviewer reminders](reports/stage-10-5-reminders.md#replay).** A queue receipt gives no evidence that the reviewer started. A real decision gives a narrow opportunity to check for overlapping reports. Preserve retries when a turn never starts, and keep board views passive.

**21 December 2026 · [Dispatcher restart](reports/stage-9-persistent-coordinator.md#phase-99-evidence).** Preserve the board and target identities across restart. Check durable receipts before intervening. A queued assignment survived process loss and was claimed after restart. A single reminder also covered a second completion because each reviewer reconciled the full inbox. Count claims and decisions independently of notifications.

**21 December 2026 · [Supervised writer](reports/stage-9-persistent-coordinator.md#phase-96-evidence).** A scripted child exited successfully after a checkpoint without returning its synthetic provider response. On restart, inspect the checkpoint, writer stop and reservation separately. Keep an unanswered reservation charged until reconciled. A clean exit alone cannot justify retry.

**21 December 2026 · [Turn correlation](reports/development-pilot.md#experiment-9--matching-mcp-calls-to-turns).** On the tested local Codex app-server, the turn ID was nested in MCP metadata. Calls in one turn shared the ID, and duplicate prompts produced distinct turns. Match calls to a turn selected independently by the runner. Keep continuation under explicit control. Metadata alone cannot grant write authority.

**21 December 2026 · [Live Director trials](reports/development-pilot.md#experiment-10--live-research-delegation).** A temporary research channel returned reviewed answers without a Director board identity. A separate [implementation trial](reports/development-pilot.md#experiment-11--live-implementation-and-verification) went from assignment to verified application without a manual relay. Record setup separately. The Director still supplied the implementation objective in the initial prompt, provisioned both pairs of chats and started the dispatchers. Keep those steps visible when evaluating autonomy.

**21 December 2026 · [Experiment 12](reports/stage-9-persistent-coordinator.md#phase-91-evidence).** Give a waiting Worker the exact discovery spelling for the [portable client](../scripts/call.mjs). Use `--worker list-tools`, or `list-tools` with a wrapper that supplies `--worker`. The guessed `list` went to the server as a tool call and was denied. Registration and a completed Desktop turn still left the attempt unclaimed. Recheck [the CLI regression](../test/implementation.test.mjs) when the wrapper changes.

## Literal paths in Git and Node

Passing a path as one argument still allows the receiving tool to interpret a pattern. During [8.3](reports/stage-8-system-review.md#repository-preflight-results), Node 26 selected `pages/i/answer a.test.mjs` when asked for `pages/[id]/answer [ab].test.mjs`. A passing neighbor could have produced misleading evidence.

Keep the reviewed path literal in the receipt. Use Git's `--literal-pathspecs` and escape bracket characters for the Node test runner at execution. When upgrading either runtime, repeat the [workspace cases](../test/preflight.test.mjs) and the [offline guest replay](../scripts/verification-replay.mjs) with a failing neighboring file that would match the pattern.

## Replay completion

Assert the expected transition at every critical step and verify application and cleanup before reporting success. An action may return a status snapshot when the requested transition cannot happen. Check both a known failure and a full pass after changing the driver.

**20 December 2026.** During [8.2B](reports/stage-8-system-review.md#bounded-runner-results) the [mixed-team driver](../scripts/acp-mixed.mjs) printed success after OpenCode failed to start. Its actions returned status objects instead of retrying, verifying or applying. It now fails on the missing Worker completion, absent bound receipt or incomplete application and retirement. Tested both startup failure and a successful run with scripted provider responses.

**21 December 2026 · [Nested verification](reports/stage-9-persistent-coordinator.md#scripted-results).** A child `node --test` inheriting `NODE_TEST_CONTEXT` on Node 26.7.0 warned about recursive execution, skipped every file and exited zero. Use a minimal child environment and assert test counts as well as exit status. Require the intended failure on the unmodified fixture first. Repeat this control when changing test runners or environment forwarding.

## Microsandbox timeouts

Enforce a wall-clock deadline outside the guest. On timeout, cancellation, excessive output or uncertain execution, withhold verification and remove the entire VM. Check that it is gone. Never reuse its writable layer. Keep a separate maximum VM lifetime as a backstop.

**20 December 2026.** In the [8.2A experiment](reports/stage-8-system-review.md#microsandbox-rehearsal) on Microsandbox 0.5.10, a one-second `exec --timeout` stopped the parent while a child still wrote its delayed marker. The [replay](../scripts/microsandbox-replay.mjs) instead bounds the host client and disposes of the guest. Repeat with every runtime upgrade and before relying on cancellation or process-tree cleanup. A VM deadline alone does not establish what code ran or whether a result can be accepted.

**20 December 2026.** The [0.8.7 SDK rehearsal](reports/stage-8-system-review.md#measurements-and-negative-cases) showed a second risk. One boot took nearly 70 seconds despite a 45-second host timer. Record expiry independently and reject late results after cleanup even when a callback has not fired. A separate host supervisor removed guests after killing the SDK controller in two child-timeout replays. The later [8.2B replay](reports/stage-8-system-review.md#bounded-runner-results) killed the VM supervisor during an active check and verified cleanup on the next invocation. Preserve the private runtime journal until independent cleanup checks pass. Host suspension remains untested.

## Offline pnpm checks

Prepare the store and registry metadata together. Test in a fresh guest with no saved policy decisions. Keep network access disabled and confirm that an empty store fails.

**20 December 2026.** With pnpm 11.25.0 the [offline Node.js rehearsal](reports/stage-8-system-review.md#inputs-and-repeat-procedure) failed with `ERR_PNPM_NO_OFFLINE_META` despite cached packages. Supplying the three metadata files allowed the supply-chain checks to run. Check cache layout and platform compatibility again when pnpm, the image or the dependency graph changes. The rehearsal covered only portable dependencies.

**20 December 2026.** In [8.2B](reports/stage-8-system-review.md#bounded-runner-results), pnpm 11.25.0 automatically installed before running a script and created a lockfile. The host profile now runs the approved check script with automatic dependency installation disabled. [Regression test](../test/verification.test.mjs) checks the candidate remains unchanged.

## Portable client discovery

**21 December 2026.** In the [minimal-instruction trial](reports/stage-12-minimal-instructions.md#knowledge-and-effort) both Workers guessed the same incorrect progress field and recovered from validation feedback. The Coordinator inspected tool definitions in source. The [portable client](../scripts/call.mjs) receives tool schemas but displays names only. Check what a role can actually see before adding parameter recipes to skills. Recheck separately on native clients or if the portable listing changes.

In the [signature repeat](reports/stage-12-minimal-instructions.md#repeat) both Workers supplied the correct field. The reviewer twice combined incompatible board options. Showing field names alone omits relationships expressed in descriptions. Count failures, calls and output across the whole team. Retained the original client.

## Worker connections and host isolation

A scoped connection controls what the Worker can request through that interface. Check both discovery and direct calls, then repeat after grant expiry, replacement and reconnect. Test host access independently before giving the Worker or verifier untrusted code.

**20 December 2026.** The [Restricted pilot](reports/stage-8-system-review.md#restricted-pilot-results) kept a simulated Worker out of review while its report reached the owner. A denied file read under [Node permissions](https://nodejs.org/api/permissions.html) shows a guard against mistakes. It cannot establish hostile-code isolation. Repeat the [scope tests](../test/restricted-worker.test.mjs) when changing transport, board persistence or delivery. Verify each new execution environment separately.

## Cloud tool discovery after an upgrade

Verify the local manifest, tunnel readiness and native Worker discovery separately. A matching list of tool names can hide a changed input schema or security scheme. Compare the full contract for the selected mode, refresh the private connection when the contract or mode changes and check registration from a fresh chat. A catalog ID is public and grants no access. Never paste a new ID into a Worker prompt to get around a stale schema.

**Evidence and limits · 20 December 2026.** The [6E rehearsal](reports/stage-6e-cloud-workers.md#local-release-rehearsal) rejected a missing or stale registration ID. In the [three-chat trial](reports/stage-6e-cloud-workers.md#three-chat-trial) the app description still referred to its marker after refresh. A fresh cloud Worker saw all seven private tools and registered using its own schema. The real client also required a [launcher correction](reports/stage-6e-cloud-workers.md#private-mode-verification) that the stand-in had missed. Check the actual client and a new conversation after changing modes or updating the connection. OAuth remains locally tested only. See the [OpenAI refresh procedure](https://developers.openai.com/plugins/deploy/connect-chatgpt).

## Adapter teardown and delivery authority

End the pending turn before awaiting process shutdown. Independently require live delivery on the scoped MCP connection. A failing setting check can close ACP while a tool subprocess still has a valid lease. In the [6H simulation](reports/stage-6h-acp-adapters.md#independent-adapter), an effort change followed by a completion during stdin closure initially produced a receipt. The [regression](../test/compatibility.test.mjs) rejects it while retaining an earlier valid result. Repeat after changing cancellation, session updates or the order in which processes exit.

## Worker completion and harness shutdown

**22 December 2026 · [Fence incomplete responses](reports/stage-16-event-driven-coordinator.md#166-opencode-2-qualification).** OpenCode 2.6.7 retried after HTTP EOF inside a tool call. It also repeated a text request when the `message_stop` header arrived without its data. Check the complete event before allowing another provider exchange. Record HTTP completion separately and preserve the original reservation. The [stream rehearsal](../scripts/acp-stalls.mjs) covers both cuts and two intact controls. Recheck when changing the harness or relay.

**22 December 2026 · [Separate launch costs from model latency](reports/stage-16-event-driven-coordinator.md#166-opencode-comparison).** A fast scripted reply hid memory growth. Delay the first response and run an idle ACP process with no session or MCP tools before blaming a provider. On this Mac both tested 1.x versions crossed the trial threshold. Both completed with a temporary loopback-only network restriction. Test the launch conditions separately from the version. For OpenCode 2, include the private server and its children in the measurement and verify the actual model request as well as the ACP selection. A side-by-side binary leaves the [installed Worker path](local-workers.md#local-opencode-workers) unchanged.

**22 December 2026 · [Wrong attempt and pending tool](reports/stage-16-event-driven-coordinator.md#166-live-project).** The local Worker guessed attempt 1 while its connection belonged to attempt 3. Validation rejected progress and completion. State the bound attempt in the [initial prompt](../src/acp-runs.ts) and tell the Worker to omit the optional ID. Keep rejecting an explicit wrong ID. In the same turn two provider responses completed, a further tool action stayed pending and OpenCode reached about 8 GiB resident memory. The timing alone does not link those failures. Check the report, runner exit and process limits separately. The [earlier resource study](future-work/acp-coordinator.md#resource-protection) also found a stall before a reviewer received work.

**[V2 follow-up](reports/stage-16-event-driven-coordinator.md#166-opencode-2-qualification).** A wrong ID can fail input validation before a tool starts. The scripted client received an invalid-input result while `lastActivity` still read `prompt`. Verify the tool result and absence of a write. Expect a successful scoped action and a durable receipt before reporting completion.

**Check the saved report, the harness state and the reviewer’s decision separately.** A Worker can finish its assignment while the harness still shows a busy turn. Retrying from that signal alone risks performing the work twice.

| Observation | Reviewer action |
| --- | --- |
| A terminal report is saved, but the turn is still busy | Match the receipt to the current attempt and preserve its evidence. Bound the wait for shutdown where supported. Review the result independently. |
| A patch is sealed but the report is missing | Inspect the file independently and keep acceptance pending. Where practical, let the Worker explicitly submit its evidence with the patch so a stalled model turn cannot separate those writes. |
| The turn ended or was cancelled, but no report is saved | Inspect the attempt, partial work and external effects. Confirm the Worker has stopped before [supervised recovery](architectur.md#recovery-and-competing-updates). |
| The outcome of a send or report is uncertain | Reconcile the session and board before resending or replacing the Worker. Keep uncertain effects on hold. |

**Evidence · 20 December 2026.** In the [Stage 6C.3 live trial](reports/stage-6c-opencode.md#live-worktree-results), two OpenCode 1.18.18 Workers using MiniMax M3 saved correct patches and reports but stayed busy until the trial timed out. The cause remains unknown. The [scripted replay](../scripts/acp-worktrees.mjs) forced a stall after reporting and verified that the receipt survived cancellation. Both turns in the live repeat finished normally. An [earlier cancellation test](reports/stage-6c-opencode.md#what-ran-on-the-mac) showed that a cancelled prompt could leave an attempt running without a report.

In [6C.4](reports/stage-6c-opencode.md#first-high-timeout), a correct sealed file survived a timeout without a report. Filtering patches by report presence hid that evidence from the reviewer. The repeat used a client that inspected both records separately and a tool that could save them together. Both reports survived the five-second shutdown limit.

In the [6D.5 installed trial](reports/stage-6d-opencode-release.md#independent-installed-trial), two complete HTTP exchanges left a pending submission tool with no file change or report. Even zero unconfirmed provider requests cannot establish that a tool ran. The [timeout regression](../test/acp.test.mjs) checks shutdown, retained reservations and the need for explicit recovery and a separate launch. It simulates the stall and leaves the cause open. The [successful High replacement](reports/stage-6d-opencode-release.md#verified-live-integration) also waited about 67 seconds between the end of one response and the start of the next request. An earlier silence threshold could have interrupted a successful attempt. Keep the lease, last tool event and terminal receipt separate when diagnosing these delays.

In [6G.7](reports/stage-6g-gemini-antigravity.md#live-subscription-team), two live MiniMax attempts each completed two HTTP exchanges and timed out without a seal. The second had a pending submission. A fragmented scripted replay passed. The reviewer reconciled each stop, then passed the previously verified input values to a fresh attempt on the same base. Its combined submission succeeded within the original allowance. This is a recovery example, with the cause still unknown. Never transfer a previous read to a changed base or different scope.

**Read the boundaries separately.** The [6H stream investigation](reports/stage-6h-acp-adapters.md#stream-investigation) produced a clean HTTP end with no message_stop marker, a failed tool and no submission. A [real subscription turn](reports/stage-6h-acp-adapters.md#harness-checks) saw the marker on all three exchanges and a correct receipt before grace shutdown. Compare lastExchange, lastToolAt, lastActivity, actual files and the report. A successful MCP call might be a read. Even a provider end marker cannot prove ACP shutdown. Recheck after changing SSE format, relay or harness version.

**Recheck when changing harnesses or report delivery.** Test both event orders and check for duplicate work or review decisions. The [local ACP pilot](architectur.md#local-opencode-pilot) waits five seconds after a terminal report commits. That interval is a local choice. It has no bearing on acceptance or on turns with no receipt.

## Provider request accounting

**Distinguish subscription eligibility from automatic Credit use.** OpenCode can store a subscription credential in an entry labeled api. Check the explicit source and the official quota response. Separately verify the account's automatic Credit setting. The [6G.7 read-only probe](reports/stage-6g-gemini-antigravity.md#minimax-subscription-check) saw two active windows with no Credit switch. The [matching console](reports/stage-6g-gemini-antigravity.md#live-subscription-team) showed automatic usage on even with zero Credits. After specific user permission, switching it off persisted across reload. Keep operator evidence distinct from automated checks. Revisit this procedure if MiniMax publishes a setting readback or changes its quota schema.

**Check approval and runner availability separately.** Before a first launch, use the [installed runner status](../README.md#manage-an-installed-runner) on the intended board or obtain that status from the operator. In the [6D.4 rehearsal](reports/stage-6d-opencode-release.md#reviewer-selection-guidance), OpenCode was available and the provider approval was active while the runner was stopped. A queued task can remain undelivered. Recheck the runner plan and allowance before an installed trial.

**Reserve once for each outbound request.** A turn can include multiple tool exchanges, and the relay checks eligibility before and after reading the body. Counting turns misses calls. Charging each eligibility check counts a single request twice. Commit a reservation after validation, immediately before transport, and retain it across uncertain delivery.

**Evidence · 20 December 2026.** The [6D.3 replays](reports/stage-6d-opencode-release.md#concurrent-reservations-and-recovery) observed three requests for two turns. In the [two-process race](../test/provider.test.mjs), the process that entered transport exited before a response. Reopening the board preserved one unconfirmed reservation and prevented another send. This establishes local accounting only. Recheck the dispatch boundary when changing providers, redirects, retries or auxiliary model calls.

## Desktop connections and pairing

Use this guide when a chat sees an older build, loses its connection or needs access to an existing board. For the design behind reviewer identity, see [ownership and review](architectur.md#ownership-and-review).

**Test a client that lists tools only once.** In [Stage 14](reports/stage-14-director-observation.md#startup-discovery), a subscribed client refreshed its tools after binding while the Director chat still showed its initial list. For Mission Control, advertise the entry point at startup and check access on every call and resource read. Keep the original board restricted to reviewers.

## Pinned releases and Desktop reloads

The [6E rollout](reports/stage-6e-cloud-workers.md#installed-release-and-cloud-check) showed this within one Desktop session. A new reviewer loaded 6E while the Director still had 6D. Check the actual chat that will perform the work.

**Activating a release selects the build for new connections. An open chat can keep running the previous build.** Follow the [upgrade and rollback procedure](../README.md#install-and-reload), then call `get_server_info` in the chat that will supervise workers.

Desktop manages the local stdio process. The project's `.codex/config.toml` selects a tested installation and lists the allowed tools. Each directory under `.coordinator/releases/<build-id>/` contains the server and CLI with their runtime dependencies bundled, both offline views and the tool allowlist. Schema 10 adds the [packaged runner](architectur.md#installed-runner-lifecycle). Rebuilding the working copy leaves the pinned files alone.

### What we observed

In the original reload test, all 14 tests passed for build `731525543574`. A fresh connection verified all 18 MCP tools and both offline views. The supervising chat still reported the previous build until we restarted Desktop.

| Check                   | Before restart | After restart  |
| ----------------------- | -------------- | -------------- |
| Project pin             | `731525543574` | `731525543574` |
| Chat's `loadedBuild`    | `f5486ef02d6b` | `731525543574` |
| Chat's `reloadRequired` | `true`         | `false`        |

After the restart, `loadedBuild`, `diskBuild` and `configuredBuild` matched. The [pairing check](#accessing-an-existing-board-from-another-chat) then confirmed that the original workers, tasks and acknowledgments were still available.

The [6D.6 rollout](reports/stage-6d-opencode-release.md#production-upgrade-and-native-connection) also changed the tool catalog. The fresh connection exposed 35 tools while the open chat still had 31. After the user restarted Desktop, all 35 native tool names matched the installed allowlist. When a release adds tools, compare the actual names in the target chat as well as the build IDs.

### What survives rollback

**21 December 2026 · [9.8 recovery rehearsal](reports/stage-9-persistent-coordinator.md#phase-98-evidence).** The ordinary board reopened at a separate restore path with the matching release. The foreground pilot also binds a grant to the canonical board path. A snapshot at another location failed admission. To test that pilot, drain all connections, preserve the original separately and restore a copy at its bound path without stale WAL files. Verify the exact pending request or review receipt. A later decision on the upgraded board made a second rollback unsafe.

SQLite lives outside the release directories. Its default path uses the project root, so switching releases keeps the same board. The [installation test](../test/installation.test.mjs) verified task persistence across an upgrade and checked that switching back marked the newer connection as stale. We tested rollback in an isolated project. Rolling back code leaves the SQLite schema in place, so the selected build must support that schema.

**Check compatibility before opening a board with a release.** Use `pnpm run board check` from the current checkout. It reads the selected CLI header and board metadata without launching the installed CLI. A matching version alone missed an incomplete test board. Schema 15 checks the operational tables and triggers too. Follow the [upgrade procedure](../README.md#upgrade-an-existing-board) and keep the old installation with its backup. In the [8.7 rehearsal](reports/stage-8-system-review.md#operational-state-and-upgrade-results) the schema 13 CLI could read the backup but refused the upgraded database. Compare canonical installation paths on macOS, where a temporary directory may resolve through a different prefix.

**Check both recovery directions on copies.** During the [6D.6 rehearsal](reports/stage-6d-opencode-release.md#rollout-rehearsal-and-recovery), the previous release read a restored schema 8 backup and refused the upgraded schema 11 copy. Preserve the newer database and reconcile later changes before restoring any older snapshot. Compare new tables as well as the original columns. An unchanged task count can hide later decisions or provider reservations.

**Check the schema before starting an older dispatcher.** Stage 6C and 6D.1 advertise the same tools on different schemas. Read the schema header in the verified CLI before running it. The [retired reminder launcher](reports/stage-16-event-driven-coordinator.md#167-removal-and-verification) used a tool-based check for older releases without a header. The [6D.1 rehearsal](reports/stage-6d-opencode-release.md#schema-9-rehearsal) tested both directions of a version mismatch. Recheck this when changing release packaging or schema versions.

**Select required files from the release format.** When adding an executable, test both a genuine older build and a new build with that file missing. In [6D.2](reports/stage-6d-opencode-release.md#installed-runner-rehearsal), the CLI header determined which bytes were required. All seven prior builds still verified and the installer rejected a missing or changed runner. Repeat the [isolated installation test](../scripts/acp-installed.mjs) when changing a subprocess entry point. A working checkout can hide a missing dependency.

## Accessing an existing board from another chat

**A second chat can pair with an existing coordinator and supervise its board. Completion reminders still go to the original Desktop thread.**

After restarting Desktop, the supervising chat's first `get_board` call returned `Call register_session first.`

We paired that connection with the coordinator from the [desktop pilot](reports/pilot.md). The native `show_board` tool returned both original workers and tasks. Both deliveries were acknowledged, and the inbox had no unread messages.

| Worker   | Task                  | State after pairing |
| -------- | --------------------- | ------------------- |
| Greeting | Check the greeting    | Done                |
| Approval | Verify board approval | Blocked             |

### How to repeat the check

1. Check the target build and schema compatibility before using the CLI. From the project root, verify the intended Coordinator UUID and board. The example targets the original pilot. Substitute the requested board's UUID for any other board. Omitting the UUID defaults to the current shell's `CODEX_THREAD_ID`.

   ```sh
   COORDINATOR_ID=01a29008-4cd6-7763-bad0-e910e7ce8808
   node scripts/local.mjs status "$COORDINATOR_ID"
   ```

2. Issue a one-time code for that coordinator. Keep the returned `pairingCode` out of chat transcripts and shared logs.

   ```sh
   node scripts/local.mjs pair "$COORDINATOR_ID"
   ```

3. In the second chat, pass the code directly to the native MCP tool `register_session({ pairingCode })`. Verify that `session.id` matches the original UUID and `session.role` is `coordinator`.
4. Call `show_board({})` on the same connection. Compare the workers and tasks with the saved board. Use `get_inbox({})` to check pending reports. Reading either leaves acknowledgments unchanged.

### What pairing changes

The [store](../src/store.ts) saves a hash of the code in SQLite. Issuing another code invalidates the previous unused code. Successful registration consumes the code. The [MCP server](../src/server.ts) keeps the paired identity in memory for that connection, so reconnecting may require a fresh code.

This worked because the connection had no conflicting thread identity. If the host supplies a different thread UUID or the connection is already paired with another identity, registration rejects the code. Pairing grants coordinator permissions, including review and acknowledgment. It does not revoke access from existing connections.

### What a full handover would require

The [dispatcher](../src/dispatcher.ts) uses the same UUID to select the coordinator's inbox and to address `codex queue --thread`. Pairing another chat leaves that destination unchanged. Starting the dispatcher with the second chat's UUID would select a different inbox.

A future handover could keep the board owner stable and store a separate Desktop thread UUID for reminders. To verify it, submit a worker report after the handover, confirm that only the newly designated chat wakes up, and check that its acknowledgment closes the original delivery. The pairing test did not exercise that routing change.

## Antigravity session checks

On Antigravity 1.6.1 a clean HOME needed authentication, while a new --gemini-dir isolated settings and reused personal sign-in. The session advertised thought_level separately from mode. Check the full effective choices after setting the model. Recheck after CLI or profile changes. OpenCode uses effort and has a different permission path.

[The live probes](reports/stage-6g-gemini-antigravity.md#subscription-profile) found a bundled plugin enabled in a new profile and extra helpers despite an empty custom tool list. Test a denied call and a real receipt. MCP discovery, model self-report and a terminal sandbox each leave gaps. User hooks can fail open. Keep the MCP scope independent. A subscription turn count does not measure underlying requests or charges.

**Check both ends of a follow-up.** A valid installed runner lease identifies the process that owns the job. A second server with the same reviewer and database can still originate the message. The [6G regression](reports/stage-6g-gemini-antigravity.md#candidate-checks) reproduced this across release scopes. Match the calling server's project and build before accepting or replaying a Gemini message. Recheck when changing scope keys or allowing concurrent runners.
