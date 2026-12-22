---
id: "14"
title: Read-only Mission Control for the Director
status: completed
owner: director
depends_on: ["13"]
current_phase: null
---

# Stage 14 · Director observation

**Installed · 22 December 2026.** The user approved Stage 14, then separately authorized the [project rollout](#project-rollout). Give the Director a way to see one selected board in Mission Control. Preserve all existing reviewer, Worker and development capabilities. The Director stays outside production roles.

## Scope

Reuse the existing Mission Control resource. A local operator grants temporary read access for an unregistered Director thread and an existing board. Allow revocation. No board list, implicit pairing, reviewer impersonation, new database role, schema change, cloud access or deployment. Reminders stay with the reviewers. Keep the original board and its tools restricted.

## Checks

- [x] 14.1 · [Provide](#access-boundary) a local grant, bind it without enrolling a session, and enforce the boundary on each call.
- [x] 14.2 · [Render](#view-checks) a read-only overview, assignments, blockers and activity without exposing private board records.
- [x] 14.3 · [Check](#verification-and-release) authorized and unauthorized reads, expiry, revocation, identity changes, unchanged records, both views and a clean build. Use only disposable boards.

## Access boundary

The Director implemented the [local observer flow](../operator.md#director-observation) directly. The operator selects one existing Coordinator by UUID from an unregistered Director shell. A private, replaceable 30-minute grant per Director thread avoids new SQLite roles or migrations. The duration is an implementation default. Explicit revocation is available sooner.

The [binding](../../src/observer.ts) uses a distinct code prefix at the existing registration entry point. It returns only an observation confirmation and the selected board ID. It skips session creation, pairing and mail. The local code is reusable during its lifetime. The server compares the host identity when provided. Without one, possession suffices. This assumes the project's trusted local account. A connection stays restricted after expiry or revocation. Close or refresh an open view to clear the prior snapshot.

[Stdio checks](../../test/observer.test.mjs) covered the observer tool and resource lists, correct and incorrect threads, registered participants, another board, private field exclusions, bounded activity, pagination, mismatched cursors, changed identities, revocation, expiry and replacement. Calls to the board, inbox, generic reads, writes and reviewer actions failed. SQLite's data version stayed unchanged and the Director had no session. The Coordinator's view retained its original decision scope.

## View checks

The existing [Mission Control UI](../../src/views/show-mission-control.tsx) identifies the Director as an observer. The overview counts work across teams. Blocked tasks, reviews and recovery signals appear under **Needs review or help**. The reviewer label identifies who can act. Activity shows event type, task number where available and local time. Raw event text can repeat sensitive messages, so the [server](../../src/server.ts) omits it along with task criteria, progress, report bodies, evidence, inboxes, delivery and integration records.

Skybridge DevTools on localhost served a disposable copy with the standard in-memory reviewer. Registration, Mission Control and Board returned successfully. Both views rendered, expanded and refreshed in Chrome. The same development-only OAuth discovery and React refresh paths returned 404 as in Stage 13. The server was stopped.

A temporary Chrome host ran the bundled observer resource returned by the actual stdio server with a synthetic 12-task project. The view worked at 320, 390 and 1,060 pixels in inline and fullscreen modes across light and dark themes. Keyboard disclosure showed the reviewer, activity advanced to page two and manual refresh reflected a third item needing attention. After revocation the next refresh cleared the display. All 15 view calls used only `show_mission_control`. No browser errors or external requests occurred.

## Verification and release

The first full check passed 317 of 320 tests. An early identity lookup in middleware rejected a changed Worker thread as a protocol failure instead of returning the expected tool error. Limiting the new middleware guard to observer connections restored all three Stage 9.4 compatibility cases. The original assertions were retained. The final `pnpm check` passed all 320 tests with no skips. The packaged browser check passed again.

A separate temporary project selected candidate `bd3c7dd1c5fc` and exercised the operator commands through the packaged CLI. The copied dependency layout prompted an automatic reinstall, so the Director prepared fresh dependencies from the offline store. Grant, observation and revocation passed with no Director session. The development trial left Stage 13 installed and used only synthetic data.

## Project rollout

22 December 2026 UTC. The user authorized publication and deployment, plus one fresh Desktop chat for native build verification only. GitHub main received implementation `ad29a24`. The clean commit reproduced `bd3c7dd1c5fc` and passed all 320 tests with no skips.

**Board safety.** Both releases use schema 16. No migration ran. The Director saved a private SQLite online backup, the previous config and the pin beside the board. Before and after activation, all 22 tables matched the backup and all four reviewer views matched across both packaged CLIs on copies. The comparison covered full and summary views apart from the timestamp and runtime metadata. Integrity and foreign keys passed. For an authorized rollback, follow the [release procedure](../operator.md#release-management) and use `pnpm run activate 76da6fb52c7c` to restore Stage 13. Preserve subsequent board changes.

**Installed checks.** The project retained its workspace root. Board compatibility, the 30 Coordinator tools, both offline resources and the 12 dedicated Worker tools passed verification. On a disposable database the installed CLI and server granted access, exposed only build information and Mission Control, denied the original board, generic reads, mail and writes, and rejected further observation after revocation. No Director session was created.

**Desktop.** A fresh local chat called only native `get_server_info`. Loaded, disk and configured builds matched `bd3c7dd1c5fc` with `reloadRequired: false`. The existing Director chat still reported Stage 13 with reload required. Reconnect older chats before using [Director observation](../operator.md#director-observation). No live grant was issued. Native discovery after binding and panel placement remain unverified. Cloud stayed off.

## Startup discovery

After restart, the Director chat loaded `bd3c7dd1c5fc` and successfully bound to the user-selected original pilot. Desktop still exposed only build information and registration. A separate local client could read the observer view and the grant was revoked after the preview. On a disposable board, a subscribed client received the changed tool list. This showed that the server could publish the update while the Director chat still lacked the tool.

The [catalog](../../src/desktop-catalog.ts) now lists Mission Control on the first unregistered connection. The [regression test](../../test/observer.test.mjs) failed on the original build. With candidate `12f8e8f77329`, the client listed tools once, failed to open the tool or resource before binding, then opened and refreshed the observer view with the cached name and URI. Board access stayed denied. Revocation stopped both reads.

All 321 tests passed. A temporary project and Codex home verified installation of the candidate. Verification of the original project pin also passed. Both builds retained 30 Coordinator tools, both offline views and 12 dedicated Worker tools. Skybridge DevTools rendered, expanded and refreshed both reviewer views in Chrome with the same development-only 404s described above. The remaining check is to open the native panel in a Director chat after rollout with a fresh authorized grant.

## Startup discovery rollout

22 December 2026 UTC. GitHub main received `f8c3e0a`. The clean commit reproduced `12f8e8f77329` and passed all 321 tests. The project retained its workspace root and schema 16. Before and after activation, all 22 tables matched the private SQLite backup, integrity and foreign keys passed, and the four reviewers’ summary and full views matched on a copy. The previous configuration and build ID are beside the backup. For authorized rollback, follow [release management](../operator.md#release-management) with `pnpm run activate bd3c7dd1c5fc`.

The installed server passed the single-list test on a disposable board, including denial before binding, refresh, original board denial and revocation. A fresh local Desktop chat listed `get_server_info`, `register_session` and `show_mission_control` before registration. It called only `get_server_info`. Loaded, disk and configured builds matched the new pin with `reloadRequired: false`. The existing Director chat still reported `bd3c7dd1c5fc` and required reconnection. No new live grant was issued or native panel opened.
