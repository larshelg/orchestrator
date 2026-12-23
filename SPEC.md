# Coordinator

Use the [role definitions](README.md#coordinator) and [decision boundaries](docs/architectur.md#who-makes-each-decision) throughout. The board owner can delegate an objective to an Orchestrator or assign Workers directly.

## Authority and acceptance

### Stage 8.1 · Trust and acceptance

Trust follows the execution environment and explicit grants. Model choice, reasoning effort, task text, a thread ID and tool visibility cannot raise authority. Evaluate the requested protection before assignment and on delivery. Refuse an unavailable mode without falling back.

| Mode | Scope | Assurance |
| --- | --- | --- |
| Trusted | Current local Desktop workflow for trusted participants and code | Role and workflow checks under a shared OS account. Require independent human verification before relying on final changes. |
| Restricted | Development pilot on a disposable board | The control process holds the store and grants a private Worker connection for one current attempt. Restricts MCP operations. Assumes cooperative same-account code. |
| Isolated | Required for untrusted code or participants | Unavailable until enforced process, file, credential and network separation is demonstrated for execution and verification. |

| Principal | Permitted decisions |
| --- | --- |
| Operator | Approve policy, credentials, external actions and spending. |
| Director | Develop and test the system within user scope, outside the production board. |
| Coordinator | Own objectives, review direct assignments and delegated results, and apply a verified integration within user authorization. |
| Orchestrator | Manage delegated children, review their reports and prepare the integration. Return the objective to its owner for acceptance. |
| Worker | Claim one assignment, report progress or a blocker, submit evidence and optionally read and submit owned files. Never decide acceptance. |

In the Restricted pilot, keep the grant on the control side. Check scope, expiry, revocation and current assignment on each operation. Replacing a connection invalidates its predecessor. A connection cannot choose another identity, board or attempt. A report is a receipt. Decisions and verification remain separate. Record the actual mode, reviewer, evidence and remaining human checks at acceptance. No live installation or change to existing provider grants is implied.

## Stage 8.9 · Idle polling in development

Skip empty reservations when read-only checks find no eligible assignment, reminder or installed job. Preserve the first observed Worker attempt across polls. Recheck positive hints, current authority and ownership inside the write transaction. Keep the runner renewal timer and existing delivery deadlines. A shared writer remains an [experiment](docs/reports/stage-8-9-concurrency.md#phase-d-evidence).

## Assign and review work

### Delegated objectives

The Coordinator calls `delegate_objective` with a title, scope, acceptance criteria and a dedicated Orchestrator thread and label. The Orchestrator claims the objective and uses the existing task tools within that scope. Worker reports go to their assigned reviewer. Combined evidence or a blocking decision goes to the Coordinator on the objective attempt. Only the designated recipient can review or acknowledge a message.

The board groups children under their objective alongside direct tasks. The owner can inspect every team. An Orchestrator sees its own objective and team. Each reviewer can retry its own failed deliveries. Each reviewer requires separate delivery authorization.

### Task readiness

Supply hard prerequisites as stable task IDs in `create_task.prerequisiteIds`. The assigned reviewer can replace the complete list with `set_task_dependencies` while the task is queued. Reject missing, self, cyclic and out-of-scope references. An Orchestrator can link siblings within its objective. The Coordinator can make a direct integration task depend on work across the board.

Queued tasks appear as Ready or Waiting. Show the remaining prerequisites with current states and keep the complete list in the details. A worker's completion report still needs acceptance. The assignment transaction checks every prerequisite is `done` before reserving a worker. The reviewer chooses among ready tasks and sends Desktop prompts. Soft dependencies stay in task instructions.

### Supervised recovery

The board distinguishes a stale assignment after 15 minutes, a stopped or interrupted turn, a worker blocker and a submitted failure. Signals prompt inspection only. `inspect_attempt` exposes the current revision and any committed report receipt, including after a lost response.

Only the designated reviewer may call `recover_attempt` for an assigned or running worker after inspecting the thread and partial output and confirming the worker has stopped. A changed revision requires another inspection. Close the old attempt as abandoned, preserve its history and requeue the original task for a separate supervised assignment. Uncertain effects or more than two routine recoveries place the task on hold for the Coordinator. `resolve_recovery` records the decision before another assignment can begin. No board operation stops a Desktop chat or repeats an external action.

### Stage 6B · Worker reasoning effort

The Coordinator can select a Worker's reasoning effort per assignment and constrain the range for a delegated team. The designated Orchestrator chooses within that range. Omission on an unrestricted first assignment inherits the harness default. Keep Director and reviewer settings unchanged.

Return the delivery parameters to the reviewer. Only an authorized chat operator may send the assignment. Store the requested effort separately from the model, turn and observed effort the reviewer reads from the harness. Make missing or mismatched evidence visible. Workers cannot confirm their own settings.

An increase requires a terminal report, a reviewer decision to requeue with a specific reason and a higher permitted level. Bind that choice to a new attempt on the same task. Preserve the previous evidence, scope and reviewer, and reject conflicting replays. Never launch another turn from a review or raise effort in response to a blocker or a reminder alone.

### Stage 6D.4 · Reviewer choice of Worker

The Coordinator selects a Worker for a direct task. The assigned Orchestrator selects for a delegated child. Use [one delivery path per attempt](.agents/skills/coordinator-orchestrate/references/choose-worker.md). Preserve ordinary Codex delivery without requiring OpenCode access. Before an OpenCode launch, check capabilities, data scope, effort, reviewer approval, remaining allowance and runner availability. Leave unauthorized work queued. Inspect uncertain delivery before any retry.

A higher effort requires a terminal report, a specific review reason and a fresh assignment within the delegated range. A review decision grants no provider authority. Require fresh operator approval before launching work beyond the current grant.

## Prepare, verify and apply changes

### Stage 5E · Managed workspaces

The assigned reviewer can provision a local worktree, an isolated source directory or a cloud sandbox record before a Worker claims its attempt. Persist the exact base, relative file ownership and workspace identity. Keep existing assignments without a workspace compatible. The HTTP preview must never provision or apply files.

For managed work, require a sealed, scoped set of changes before successful completion. Keep a recoverable checkpoint separate from a terminal submission. Verify cloud uploads against the current approved attempt and base. Only the designated reviewer may combine current successful reports from one review scope. Keep conflicting versions available for an explicit resolution. Run authorized checks in isolation and bind verification to the exact integrated bytes.

Only the board owner may apply a verified result after child acceptance. Preserve unrelated edits, refuse changed targets, and prevent a stale attempt from changing a replacement. Retain evidence through cleanup. Require confirmed stopped writers and reject cleanup of unexpected changes. Keep cloud runtime destruction with its provider.

#### Repository preflight

Give registered reviewers a read-only check of the configured source and proposed file ownership before allocating a Worker. Return the pinned base and tree when available, applicable limits and actionable blockers without exposing contents or other reviewers’ assignments. Inspect committed Git entries or a plain-directory snapshot. Keep unsupported types, private files and unreviewed templates out of Worker access. Use a separately reviewed, sanitized export when necessary.

Support literal brackets, scoped package names and internal spaces throughout the managed lifecycle. Preserve traversal, alias, overlap, case, mode and patch limits. Require explicit ownership of each text addition or deletion. Rename and mode metadata are unsupported. Only intentional sharing of exactly the same file by isolated checkouts under the same reviewer can opt into conflict resolution. Preserve explicit resolutions outside the narrow new-test combination rule.

Recheck managed assignment and ACP launch before committing allocation. Keep text-only assignment and delayed preparation compatible. Preflight reserves nothing. Recheck ownership under the assignment lock and revalidate the source when provisioning. A blocked managed assignment must leave no new Worker session, task attempt, pairing code, provider reservation or checkout.

#### Bounded verification

Accept only [approved check profiles](README.md#bounded-verification) on reviewed, trusted inputs. Give each process an explicit tool path, a temporary home and a minimal environment. Bound output, time and process cleanup. Every requested VM check requires a fresh offline guest. Reject missing policy, expired results, cancellation, changed snapshots, stale submissions and uncertain cleanup. Recover recorded guests on restart. Keep untrusted execution disabled.

Invalidate the previous receipt before a retry and prevent a superseded run from restoring it. Bind successful evidence to reviewer, integration, base and tree, exact input submissions, candidate digest, command profile, backend, tools, elapsed time and confirmed cleanup. Retain a sanitized failure reason. Exclude raw arguments, environment values and command output. Recheck evidence and current inputs before submission or application. Require a new check for legacy unapplied evidence.

## Deliver assignments and reminders

### Desktop delivery and discovery

An operator can authorize one reviewer and named local Codex Workers for managed delivery. Ordinary delivery requires a prepared local workspace. For read-only research, the Coordinator explicitly sets `readOnlyResearch: true` on a direct local assignment and the operator separately authorizes named Workers with `delivery allow REVIEWER --research WORKERS...`. Both are required for automatic research delivery. Never infer intent from missing workspace data. Record the scope atomically with the attempt. Reject workspace attachment for its lifetime, remote delivery, explicit effort and inheritance of scope on replacement. Confirm the research flag on claim. This limits board operations under Trusted local execution. It cannot prohibit writes from a shell. Use a fixed prompt with a numeric attempt reference. Never queue task text, paths, codes or message bodies. Preserve explicit effort selection through the manual path. A matching reviewer reply to a blocked attempt can wake its Worker once. Keep reviewer inbox reminders and decisions separate.

Reserve sends durably before contacting Desktop. A successful queue operation is not a claim. Reconcile against claim, reply acknowledgment and current attempt before retrying. Ambiguous sends require independent inspection and an explicit operator decision. No automatic retry of an uncertain assignment, provider launches or implicit permission from a board action.

Before identity is known, list registration, build information and Mission Control. Require reviewer access or a valid bound observer grant to open Mission Control. Discover tools for the bound role on each list and after reconnect. Support a dedicated Worker connection for hosts with cached discovery. Enforce permissions on calls even for stale catalogs. Keep Cloud and ACP contracts separate. Ship the offline board and Mission Control views. Keep the old greeting in a test fixture.

### Stage 6 · Reviewer reminders

Start automatic reminders only on an authorized, registered reviewer connection. An inbox-only grant covers outstanding mail for that reviewer. A team grant covers mail from the named Workers on their first new, received assignments. A hosted reviewer is reserved for Events. Preserve manual inbox access, receipt inspection and explicitly authorized retries. No launchd job, standalone polling process or periodic delivery reads are required.

Keep a report readable until its recipient acts. Lease due deliveries together, respect unexpired leases across restarts and retry within the existing budget. Queue only the fixed reminder. Pairing or viewing never redirects reminders. A queue receipt alone cannot acknowledge or decide a report. After exhaustion allow the recipient to review directly or explicitly retry. Replaying an identical review records one decision, and a conflicting replay fails.

When deciding a completed or failed report awaiting acknowledgment, allow 30 seconds for the reviewer to handle other due, unsent reports in that inbox. Keep them readable. Leave new arrivals, other message kinds and scheduled retries unchanged. Passive reads and identical decision replays must never extend this interval.

## Inspect the board

### Conversation and view

“Show board” opens **Coordinator Board** within the current Coordinator or Orchestrator’s review scope. It requests a fullscreen content tab beside the conversation and supports both thread and global entrypoints. The host controls placement. Inline presentations offer an Expand button. A visible fullscreen board reads `get_board` every 30 seconds without a model turn. Opening or refreshing preserves the viewer identity and task and delivery state.

### Stage 13 · Mission Control

“Show Mission Control” opens `show_mission_control` alongside the unchanged `show_board` option on the same local server. Give a registered Coordinator or Orchestrator a read-only overview of the current board within their review scope. Do not register, pair, acknowledge, retry, assign, send or decide from this view. Keep it off Worker, ACP and cloud catalogs. Enforce reviewer access on calls and refreshes. Stage 14 adds a separate observer projection.

Show the current board and reviewer context, last successful snapshot time, visible task progress, pending decisions and blockers, team assignments and recent activity. Use the [reviewed brief](docs/reports/stage-13-mission-control.md). Keep scoped totals accurate across pages. Distinguish completed, failed and cancelled tasks, assignment state from presence, and another reviewer’s work from my pending decisions. Preserve visibility of recovery holds and failed reminders. Do not expose another recipient’s inbox. Indicate partial lists and provide read-only access to remaining items. Avoid unbounded history and keep the initial snapshot within the existing board budget.

Use a responsive four-panel layout with labeled states, keyboard-accessible disclosure of item and assignment details, light and dark themes, readable empty and failure states and a manual refresh. Handle delayed responses and identity changes without showing another viewer's data. Keep assets offline and verify both views in the build and release integrity checks while preserving older release formats.

### Stage 14 · Director observation

A local operator may grant an unregistered Director thread temporary, revocable access to one existing Coordinator’s Mission Control. Bind only that connection without creating a session, consuming reviewer pairing codes, changing delivery or acquiring the Coordinator identity. Permit only build information and Mission Control. Reject the original board, arbitrary board reads, mail and writes even with a stale tool catalog. Recheck scope on refresh, pagination and resource access.

Identify the view as an observer. Show task totals, assignments, blockers, reviews and recent activity across the selected board. Exclude inboxes, delivery details, raw event text, evidence, progress and report bodies, workspaces and integrations. Preserve reviewer behavior and the trusted local development tools. A host without a thread ID must present the operator-issued private code. This does not isolate processes sharing the local account.

### Bounded board reads

Both board tools and CLI status default to a reviewer-scoped summary. Keep its serialized structured content under 32 KiB with large histories and active queues. Query only the requested records and aggregate counts. Include outstanding inbox decisions, failed reminders and recovery signals independently of the latest activity page. Preserve the complete historical snapshot as an explicit compatibility read.

Use stable keyset cursors scoped to viewer, section, task and filter. Page tasks, prerequisites, people, attempts, evidence, reminders, inbox, workspaces, integrations and events. Fetch full text on demand. The owner sees the whole board, an Orchestrator sees its own objective and team, and only the recipient can read inbox content. Keep authorization checks on every request. A cursor grants no authority.

The panel shows counts and explicit navigation. Keep closed objectives and inactive sessions available through read-only archive filters. Keep each child linked to its objective. Expose workspace state, integration evidence and authorized inbox details. Reject a refresh for a different identity. Viewing, filtering, paging and reconnecting leave history, roles and acknowledgments unchanged. Keep retry a separate explicit action.

### MCP view

The shipped board uses its structured result and refreshes with `get_board`. Legacy releases retain their original resources and digest format.

Codex launches the built server over stdio. The built MCP resource contains the React bundle and CSS so the sandbox can initialize without network access. Skybridge DevTools uses the development HTTP server with live reload.

In this trusted project, `.codex/config.toml` selects a tested, versioned installation and an explicit tool list. Each installation includes the server, dependencies, CLI and the offline views for that build. Upgrades retain the project's SQLite path and previous installations. `get_server_info` compares the running build with the project pin so a supervisor can detect stale connections after activation or rollback. Desktop owns the connection lifecycle.

`show_board` shows tasks, current attempts, evidence, delivery states and history. Select a task to inspect it, refresh the snapshot or retry an exhausted delivery addressed to the viewer. Reading the board or inbox never acknowledges work. The designated reviewer can accept a successful result, request a new attempt or escalate. Optional Stop and Interrupt hooks flag Workers whose running attempts ended a turn without a report.

## Install and recover

### Scope

Each checkout installs its own dependencies from the committed pnpm lockfile. Before installation, check lint and formatting with Biome, check types with TypeScript, then build and run the tests. These checks leave the selected Desktop release unchanged.

Start Workers through the Desktop tools with user authorization. Use the local Skybridge MCP tools for registration, assignment, Worker updates and inbox review. Separate stdio processes share a project SQLite database. An authorized reviewer's open MCP connection queues fixed reminders. No public tunnel or hosted service is needed.

### Operator diagnostics and build identity

Return stable failure codes with a specific next action for stale builds, missing runners or executables, incompatible versions, missing approvals, repository restrictions and timeouts. Keep raw provider and transport failures private. Never select an alternative harness or provider on failure. Use the package version as the product version. Identify release artifacts by their content digest, record available revision, source status, schema and completed checks, and inventory older installations without deleting recovery builds.

### Operational state and explicit upgrades

Preserve every historical event. Record the latest task activity for each attempt, its cloud route and approval generation, deduplication sources and the latest verification run in the same transaction as the corresponding event. A revocation invalidates existing cloud authority while keeping that attempt remote. An older verification receipt cannot authorize application after a newer check starts. Keep existing recovery counts, inbox visibility and reviewer boundaries across upgrades.

Check board and release compatibility without creating or migrating a database. Ordinary schema 15 connections may initialize an empty board. They must reject older, newer or unrecognized nonempty databases. Open status read-only. Require an explicit source version and verified target for upgrades. Back up committed SQLite state, rehearse on a separate copy and check source identity, source writes, pin, integrity and foreign keys before committing. A failure before commit must leave the previous schema usable.

Validate task state changes in both TypeScript and SQLite. Retain role, prerequisite, active attempt, report and hold checks independently. See the [operator procedure](README.md#upgrade-an-existing-board).

## Run local adapters

### Stage 6H · Compatible local ACP adapters

Expose only compiled harness and model choices. Default to OpenCode. Keep launch, status, follow-up and stop under the existing reviewer controls. Each adapter must confirm compatible session settings and satisfy its own authentication, permission and provider policy before delivery. Deny unknown combinations and settings changes. Bind operator authority to the selected harness. Preserve existing grants, request reservations and receipts across upgrade. Show the last confirmed activity separately from a report or decision. Never infer success or resend from transport silence.

### Stage 6D.3 · Provider approval and spending

Require separate local operator approval for MiniMax on an enabled reviewer queue. Bind launches to that approval, its tasks, model, efforts, permitted data and expiry. Refuse unauthorized launches and follow-ups without creating work. A later approval cannot authorize an old run. Keep the provider key in the foreground runner and pass only a temporary relay token to OpenCode.

Reserve one request, the encoded input bytes and maximum output tokens in SQLite immediately before every provider call. Include auxiliary requests, follow-ups, retries and concurrent runs. Retain reservations across cancellation, uncertain delivery and restart. Show the remaining limits and denial reason through existing status tools. Preserve receipts and review access. Keep observed turn usage separate from reservations. Offer no monetary limit without a verified upper bound on every billable component.

### Stage 6D.2 · Installed OpenCode runner

Include the foreground runner and scoped Worker MCP server in one verified release artifact. Preserve verification of older releases. Reject missing or modified artifacts before activation. Report missing prerequisites and incompatible OpenCode command options before taking a job.

For the [Stage 16.6 OpenCode upgrade](docs/reports/stage-16-event-driven-coordinator.md#166-opencode-2-qualification), use the account-local OpenCode 2.6.7 binary with loopback-only outbound IP access and a fresh profile. Check the CLI before pickup and the ACP agent identity and version before session creation. Use no fallback executable or user model cache. Require the approved model and effort on ACP and on each outgoing request. Allow only the four reporting tools plus the two file tools on managed assignments.

An incomplete MiniMax stream must stop further sends on that run. Count a stop only after receiving the `message_stop` event name, matching JSON data and event boundary. Keep HTTP completion, provider reservations, committed reports and review decisions independent. Preserve receipts and hold uncertain sends for inspection.

Only foreground start and development run may load a saved MiniMax key. Default to the environment and require explicit operator selection for OpenCode. Fail before claiming work if the selected source is invalid. Keep secrets out of errors, board records and Worker processes. Credential selection grants no provider authority.

Schema 10 binds installed launches to a project and build. One managed runner at a time owns a reviewer queue on a board. Status and stop target that scope. Keep development jobs separate, including queued work migrated from schema 9. Stop the active run on explicit shutdown or loss of the selected build. Keep queued assignments and committed reports inspectable. Expiry must fence stale updates and leave an uncertain delivery for supervised recovery.

### Stage 6D.1 · Existing boards and opt-in OpenCode

Schema 9 adds local run and turn records to fresh and upgraded boards. Migration must preserve Codex assignments, reviews, settings and deliveries and leave OpenCode disabled. Only a local operator can enable a registered reviewer on the selected board. An enabled reviewer still needs authority over each task. Deny the HTTP preview, other reviewers and Workers. Revocation stops queued and active runs, preserves inspection and review, and prevents old attempts from resuming when re-enabled. Opening the runner or changing a grant must never create or migrate a board. Provider approval and billing limits are separate from this grant.

### Stage 6C.2 · Local OpenCode pilot

On an explicitly initialized disposable board, the assigned reviewer may launch a text-only OpenCode Worker, inspect its status, send a follow-up after a turn and request a stop. Bind each launch to a fresh Worker identity and an eligible task. Validate the MiniMax profile and any effort against the delegated range and the available harness settings. Keep reviewer controls off the HTTP preview and keep the provider key out of board records.

Run ACP in a separate foreground process scoped to one reviewer. Persist the session and reserve a turn before delivery. A reconnect or a repeated request must never resend it. Show transport activity, settings and stop reason separately from board state and report receipts. Fence late writes after a stop or loss of the runner. Reconcile interrupted work before replacement. Preserve a committed report even when the prompt disconnects before returning. A turn ending without a report leaves the reviewer in control. No live installation, cloud execution or file editing in this phase.

### Stage 6C.3 · Concurrent local worktrees

On a fresh ACP pilot board, a reviewer may include an exact Git base and owned relative paths in a launch. Bind that scope to the request, attempt and configured source. Separate runners can take independent jobs from the same board. Provision a detached worktree per job before prompting. Keep text-only launches compatible.

Keep OpenCode's working directory empty and allow file access only through its scoped MCP connection. Permit reading owned text and submitting a final patch. Reject unowned paths, changed checkouts, cross-attempt reports and expired or stopped submissions. Require sealed changes before successful completion. The reviewer inspects the patch, evidence and activity for each attempt before cleanup. This phase leaves the source and installed release unchanged.

### Stage 6C.4 · Mixed local review

Allow a scoped Worker to include a completion report with a final patch. Commit both records together and restore file changes on a rejected transaction. Continue supporting separate submissions and reports. Inspect a sealed patch even when reporting is interrupted. A file alone never authorizes acceptance.

Let a reviewer coordinate a local Codex Worker and an OpenCode Worker on the same disposable board. A launch may include instructions for that attempt alongside the original criteria. Bind them to the launch request and keep review notes private. A reviewed retry inherits its effort and starts a new session and worktree. Preserve the previous receipt and sealed submission. Verify the combined candidate using only current successful attempts and require both acceptances before applying its verified digest.

### Stage 6G · Local Antigravity pilot

A reviewer explicitly selects Antigravity and a Gemini session model. Preserve OpenCode defaults for existing calls. Bind one expiring, subscription-only grant to a reviewer, task, launch, effort, data scope and turn limit. Require an isolated profile with credit fallback off and a verified personal tier before delivery. Deny unrelated capabilities and fence stale Workers. Keep edits disabled until the isolation trial passes. Keep unknown observations distinct from verified settings. A turn reservation survives disconnection. Review a receipt independently of transport status. No live activation.

### Stage 6G.7 · Included MiniMax usage

For subscription-only trials the operator must verify automatic Credit usage is disabled for the saved plan and record the result on a scoped MiniMax approval. Require the explicit subscription source. Check the official quota endpoint before pickup and each send. Deny missing, ambiguous, exhausted or mismatched authority without fallback. Keep existing MiniMax credentials and accounting compatible. A successful quota check alone cannot establish the Credit setting.

## Connect cloud Workers

### Stage 16 · Event-driven Coordinator

The [packaged candidate](docs/reports/stage-16-event-driven-coordinator.md) lets a hosted dot manage a bounded objective while the Mac stores the board and enforces permissions. An authorized local requester can submit once and retrieve the reviewed result without board membership. Keep final acceptance with the owner. An event confers no authority and never acknowledges a report.

Preserve cloud-off Desktop operation and the separate seven-tool Worker catalog. Allow one reminder sender per reviewer. Reconcile outstanding work before retrying and surface uncertain launches for inspection. The candidate leaves the installed release and Director observer permissions unchanged.

### Stage 16.7 · Delivery without a standalone dispatcher

Let an explicitly authorized reviewer stdio process deliver fixed Desktop prompts after committed writes on a disposable board. Keep ungranted connections and the HTTP preview passive. Bind the operator's choice of board, reviewer, named Workers, assignment type, one attempt per Worker, optional single reply and absolute expiry across connections. Preserve the 15-minute limit. Use the existing receipts and reviewer leases. A rollback, read or tool argument alone grants no delivery authority. Never send a Desktop reminder to an Events reviewer.

Use the existing single reviewer timer for the earliest attempt, lease, retry or permission deadline. Check each assigned, running or blocked child independently of the current reviewer step. Show overdue attempts without repeatedly scanning them. Reconcile after controlled operations and on reconnect.

Let the existing reviewer process notice commits from other SQLite connections even if a writer exits before signaling. Subscribe before the initial inspection. Treat file changes as hints only. Wait for any writing transaction to finish, then use the existing board permissions, receipts and reminder leases. A rollback must never wake a reviewer. Surface a failed observer and preserve explicit signals, known deadlines and recovery on restart. Never resend an ambiguous Worker prompt automatically.

On a disposable request board, let the paired reviewer read and answer current managed Desktop blockers under the same objective and proof checks as reports. Scope reminder leases to actionable messages. Derive the recipient from the blocker. Store the reply and acknowledge the question atomically. A repeated answer cannot add mail. Keep permission to queue one fixed Worker prompt separate, bounded to the approved Worker, attempt and foreground grant. Preserve local and cloud Worker catalogs.

For packaged delivery the local operator can grant one registered reviewer up to 15 minutes of inbox reminders or a named team with scoped reminders. Pick up the grant on registration in the pinned reviewer MCP connection. Recheck it for each send. Revocation, expiry, a changed board or a changed pin must prevent further sends. Keep manual operation and receipt inspection available. The private hosted rehearsal permits one operator-confirmed session, a separate watch credential and one named managed Worker. Keep callbacks on the approved host, require proof on every decision and preserve the offline listener's loopback boundary. Use the same SQLite receipts and leases across changes of sender. Stop the old sender before switching builds.

### Stage 16.6 · Read-only project trial

On one disposable board, verify the operator-confirmed Buddy session and a separate short-lived watch credential before submitting the brief. Require the paired session, private proof and objective reference for review. Private pairing establishes only the approved trial identity. Retain separate reviewer and Worker permissions even when the temporary probe lists both sets of tools. Keep the installed listener's test boundary intact.

Allow one cloud task at the approved revision and one subscription-only local text assignment. Check the native task, registration challenge and revision before launch. A correction requires a reason, fresh proof and a new attempt in that cloud task. Derive the final citations from both accepted reports and reserve acceptance for the owner. Stop on missing authority or an uncertain send. Restore the marker and verify local delivery with cloud off.

### Stage 16.5 · Installed foreground rehearsal

Include the optional reviewer listener in the verified release without changing Desktop or cloud discovery. Require an existing disposable request board, matching project pin, one foreground sender and a trusted host that verifies the subscriber. Reject private Worker credentials alone. Keep the two reviewer tools and one event on a separate connection. Reserve that reviewer for Events even while disconnected. Preserve Desktop dispatch on ordinary boards with cloud disabled.

### Stage 16.4 · Offline recovery

On a writer signal, reconnect or deadline, reconcile the original objective, attempts, unresolved inbox, run and receipts on the disposable board. Give the trusted host a precise hold even when authority expires before the final acknowledgment deadline. Silence never authorizes a launch.

Use one verified watch and one timer. Rotate signing material in memory, fence superseded subscriptions and require fresh pairing after listener loss. Keep the delivery ID through uncertain sends, including across unrelated reminders. Reconcile duplicate and stale notifications against current authority and decisions. Keep destinations and secrets out of evidence and logs.

### Stage 16.3 · Offline mixed review

Keep one verified subscription across successive disposable boards. Only the trusted host can switch the active review. Require a fresh pairing, proof and reference for each brief. Keep reviewer calls separate from the seven private Worker tools. Bind cloud approval to the intended task, session, challenge and approved revision on every attempt. A correction needs a reason, a new challenge and a new grant in that same task.

Accept cited reports in either order. For a two-Worker brief, derive the final references from the current accepted local and cloud reports. Require the local run to finish with its report and no unconfirmed provider sends. Submit once for owner review. Only after owner acceptance may the requester see the finding, approved citations and linked report IDs.

### Stage 16.2 · Offline request and review

On a dedicated disposable board the local operator approves one brief for a specific requester and reviewer. Bind the project and revision, permitted inputs, acceptance criteria, Worker and correction limits, expiry and stopping conditions. Preserve the original objective and attempt across retries and reconnects. Refuse a different brief under the same request ID. The local requester can submit and check status without joining the board. Release only the owner's decision and authorized findings with citations after acceptance. Keep raw reports, private notes and credentials out of the result.

Require local confirmation of the intended reviewer's public challenge. Bind each review to the active objective, current attempt, host session and temporary proof. Replacement, revocation and expiry fence earlier access. This phase uses scripted work and the existing review listener.

### Stage 16.1 · Offline review listener

On a disposable board, bind one authenticated subscriber to the approved queue, public challenge and test callback. Verify the callback before enabling delivery. Send one signed `coordinator.attention_required` notification for committed work. Its data carries only an opaque reference and the fixed reason `review`. The reviewer must still present the paired session and private proof to read or decide the report. Unsubscribe and shutdown stop delivery. Keep the listener separate from the installed catalogs. Only the test host may simulate authentication.

### Stage 15B.6 · Disposable operating comparison

Use the [same mixed objective](docs/reports/stage-15b-dot-coordinator.md#15b6-is-it-easier-to-operate) with one local Desktop reviewer and two successive hosted jobs. Isolate all three boards. Address local reminders to the approved Desktop reviewer and stop the local sender before starting the hosted watch. Bind one private pairing to the two authorized hosted jobs only. Require a fresh objective reference, Worker task and grants on the second board. Preserve native task callbacks and allow a bounded event retry for an undecided report. Count Director relays, idle work, recovery and setup separately. Verify local operation again after removing the temporary connection. Leave the installed configuration unchanged.

### Stage 15B.5 · Disposable review recovery

In the [recovery experiment](docs/reports/stage-15b-dot-coordinator.md#15b5-can-the-team-recover-without-repeating-work), reuse the board's inbox deliveries with a single event sender. Wake only for eligible, unresolved work. Recheck the private subscription, reviewer scope and provider reservations before retrying. A successful webhook leaves the report pending until the reviewer decides it. Reconcile on connection or a due deadline. Reject stale authority and conflicting decisions. Keep all trial state outside the installed catalogs and live board.

### Stage 15B.4 · Disposable mixed team

In the [mixed trial](docs/reports/stage-15b-dot-coordinator.md#15b4-can-the-dot-coordinate-a-mixed-team), a paired dot may use one event to start a fixed objective and native callbacks to follow up with the same visible cloud task. Check its checkout revision and public challenge before approving the first attempt. Run the scripted local addition once after the cloud claim. Require a reasoned requeue, a new challenge, a new assignment and a new proof before a correction. Retain the first report and both accepted reports. Give the Director one integrated receipt without enrollment.

Only the temporary private app may list the seven unchanged Worker tools alongside the narrowly scoped reviewer tools. Separate the host sessions, proofs and permissions at execution. Neither a task link nor a challenge authorizes work. Expose no Desktop controls, live data or general approval action. Revoke access and restore the marker after the trial.

### Stage 15B.3 · Disposable local Worker supervision

In the [single-Worker experiment](docs/reports/stage-15b-dot-coordinator.md#15b3-can-the-dot-supervise-one-local-worker), let the paired reviewer request one fixed text task on the private trial board. The service selects the task, model, effort, limits and scripted transport. Keep the original launch request on replay. Hold any unconfirmed model send and withhold review until the report is committed and OpenCode has exited. Require a new event reference to decide the report. No real model credentials or changes to the installed server.

### Stage 15B.2 · Disposable dot review experiment

Keep the [handoff experiment](docs/reports/stage-15b-dot-coordinator.md#15b2-can-the-director-hand-off-one-approved-objective) outside the installed catalogs. A local operator binds a public challenge to one host session, private proof, queue, fixed brief and deadline. This private trial assumes a trusted operator on a private connection. It establishes no account identity. The reviewer may inspect two synthetic reports and accept or requeue each once. Escalate anything else to the operator. No launch, integration or generic reviewer access. The Director can submit the approved request idempotently and inspect a limited receipt without registering. Keep publication after commit and exclude credentials, assignments and reports from the event.

### Stage 6E · Installed cloud Workers

Keep cloud access off by default. Verify a separate seven-tool catalog and packaged gateway with the selected release. A change in tool definitions requires a private app refresh and verification in a fresh Worker chat. Keep the Desktop catalog and local reviewer controls off the tunnel.

Start one foreground gateway for an explicit reviewer and compatible existing board. Use OAuth for account identity, or explicitly select private mode for a single operator using a dedicated Secure MCP Tunnel. Private mode must never expose an unauthenticated TCP listener or accept a request that selects or downgrades the mode. Require the local tunnel client’s per-process secret, but make no account identity claim. Both modes require an expiring registration proof, session binding and explicit local approval of the current Worker and attempt. Deny a stale release or catalog, local-only workspaces, OpenCode attempts and revoked or replaced grants. Preserve committed receipts when stopping. Keep credentials out of board records and model-visible tool arguments apart from the short-lived assignment proof.

### Stage 5 cloud pilot

Run the separate stdio Worker adapter only on a newly initialized disposable board. The local reviewer creates a task and assigns it to the authorized cloud thread. A registration returns a public challenge and a private proof. The reviewer verifies the challenge in that thread and approves the exact Worker and attempt locally. Only then can the Worker claim, update progress, report a blocker, complete or fail the attempt. Keep reviewer tools, pairing administration and the board off the tunnel.

Require a matching host session and proof on every assignment call. Check the grant and current attempt in the same transaction. Expiry, replacement and server restart invalidate access. A repeated identical terminal report may return its original receipt while the grant and attempt still match. The reviewer independently verifies evidence before accepting. This pilot does not authorize live boards or provide account OAuth.

For delegated objectives the Orchestrator approves each child grant, resolves blockers and reviews each child before submitting combined evidence. Two independent chats can share the adapter. Reject attempts to bind a single chat to two open assignments at the same time, preserving existing grants on failure.
