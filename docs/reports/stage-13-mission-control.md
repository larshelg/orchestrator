---
id: "13"
title: Mission Control in Coordinator
status: completed
owner: director
depends_on: []
current_phase: null
---

# Stage 13 · Mission Control

**Completed and installed.** Build `76da6fb52c7c` adds Mission Control alongside the existing board. The registered reviewer can inspect the current board without making decisions or triggering delivery. See the [project rollout](#project-rollout) for the native build check and remaining limits.

## Product brief

> Add `show_mission_control` alongside `show_board` in Coordinator’s local Skybridge MCP app. Give a human returning to a project a clear answer to three questions. What needs my attention? Who is working on what? What changed since I last looked? Show the current board and reviewer scope, task progress, assignments, blockers, pending decisions and recent activity. Let me expand an item and refresh without changing the board. Preserve the existing board, reviewer permissions and offline operation. Deliver evidence of correct, accessible behavior at narrow and wide sizes.

The [existing board](../../src/views/show-board.tsx) remains the place to inspect detailed records and delivery history. Mission Control is for orientation. The person can discuss an issue with their reviewer in chat. The overview never accepts, acknowledges, retries or changes work.

## Proposed experience

One screen with no required tabs. Show **Mission Control**, the board label and reviewer role, the last successful snapshot time and **Refresh**. Use a board label only if available. A checkout name, viewer label and board identity are distinct. Keep the existing board’s teal palette, readable status text and light and dark themes.

| Wide layout | Left | Right |
| --- | --- | --- |
| First row | **Task progress** · completed count over all visible tasks, open count and labeled state breakdown | **Needs your attention** · blockers and reports that this reviewer can act on, with source task and assignee |
| Second row | **Team assignments** · Worker label, task number, title and current assignment state | **Recent activity** · latest scoped events with local time and task reference |

On a narrow screen, stack the sections in reading order. Keep the heading, progress and attention near the top. In a constrained inline host, show a compact overview and request expansion only on user action. In fullscreen, allow room for host controls. Avoid horizontal scrolling. Status labels must work without color. Expose row expansion and refresh to the keyboard and screen readers.

### One review flow

1. Say “Show Mission Control” as a registered Coordinator or Orchestrator. The snapshot identifies its scope and time. Opening it has no side effects.
2. Scan progress and attention. Expand a blocker to see the pending question or a report to see its summary. Expand an assignment to read the latest available progress. A row remains readable if another task has no Worker or evidence yet.
3. Continue the decision in the reviewer conversation. Refresh to see the latest board snapshot. No new chat messages, acknowledgments or other effects follow from looking at the dashboard.

### Design fixture

The review mockup uses fictional Sofia Studio data. Of 12 visible tasks, eight are done, two running, one in review and one blocked. Playback needs a fallback decision. Quality has submitted export checks. Interface and Media are working. The second snapshot advances the clock from 14:32 to 14:36 and moves Interface into review. The completed count stays at eight. The displayed changes illustrate another participant’s work. The mockup only switches between sample snapshots and reads no board.

## Scope and guardrails

- **One board.** Retain the current Coordinator or Orchestrator scope, including recipient-only inbox text. A visible child awaiting another reviewer is not a decision for the board owner. Workers and unregistered callers cannot use the view. No automatic pairing or switching boards.
- **Accurate counts.** Follow the existing definition of visible tasks, including objective records. Count done separately from failed or cancelled. This is a task count, never elapsed effort or delivery confidence. Zero tasks means an empty state. Use “Active” for assigned plus running when only that aggregate is known. Never infer a full breakdown from a preview.
- **Attention.** Preserve blocked and review counts even outside the newest task page. Distinguish pending decisions from ordinary messages. Avoid counting the same issue twice. Make truncated lists explicit and provide a read-only way to inspect the remainder. Keep recovery holds and exhausted reminders visible to their authorized reviewer. Do not infer online presence from a recent event.
- **Refresh.** Prefer manual refresh for the first version. Identify the last successful read, handle loading and failure, and never present an older response as newer. Discard prior viewer data on role, scope or identity mismatch. Treat all labels, events and message text as untrusted content.
- **Exclusions.** No cross-project aggregation, billing, provider changes, agent controls, new background jobs, remote assets, new installation or production activation. No extra tool solely to hydrate the dashboard.

## Feasibility and constraints for review

The [server](../../src/server.ts) exposes two views to reviewers. Both share [scoped reads](../../src/board-page.ts) and the [board contract](../../SPEC.md#inspect-the-board). The [attention findings](../findings.md#board-pages-and-outstanding-decisions) explain why recent rows alone cannot identify pending decisions.

The [offline bundler](../../scripts/bundle-views.mjs) creates two self-contained resources. A version marker in the CLI tells [release verification](../../src/release.ts) which resources must be present and hashed, even on the same database schema. [Connection verification](../../scripts/connect.mjs) checks the views declared by the selected release. [Resource middleware](../../src/inline-view.ts) serves the packaged assets.

## Decision history

| Date | Decision | Authority |
| --- | --- | --- |
| 21 December 2026 | Same MCP server, two views, current-board read-only scope. Design and brief first, then pause. | User approved scope and requested review before implementation. No trial chats or code changes authorized. |
| 21 December 2026 | Approve the four-panel design and brief. Use an isolated Git copy, then independently review and transfer verified changes. | User authorized one local Coordinator and two local Workers, scoped edits, integration, automatic assignments, reminders and necessary follow-ups. No live board, deployment, project commit or push. |

## Development checklist

- [x] 13.1 · Inspect the board, prepare the [brief](#product-brief), map the review flow and demonstrate the [sample states](#design-fixture).
- [x] 13.1 · Review the proposed flow and scope with the user. Record revisions and the decision before implementation.
- [x] 13.2 · [Hand off](#team-build) the reviewed objective and boundaries to a fresh Coordinator. Follow the [Stage 12 lessons](../reports/stage-12-minimal-instructions.md#decision-and-limits). Obtain direct permissions for chats, messages and any trial. Use an isolated copy and disposable board.
- [x] 13.3 · [Verify](#independent-checks) both views, role isolation, blocked and pending items beyond the first page, empty and failed states, refresh behavior and unchanged board data. Test narrow and wide layouts, keyboard access, dark mode and offline assets. Run project checks and independently compare with the product brief.
- [x] 13.4 · [Record](#adoption-and-release) the result, setup and interventions. Review adoption separately from deployment.

## Evidence

21 December 2026. Design baseline `7591c8d`, installed Stage 10.5. The Director inspected local sources and tested an independent HTML design preview offline in headless Chrome at 320, 390, 740, 930 and 1,060 pixels in light or dark mode. No horizontal overflow. Both types of row expanded and the sample refresh changed the counts. These preliminary checks covered only the mockup. The implementation checks follow.

### Team build

21 December 2026 UTC. The Director prepared an isolated Git copy of `7591c8d` with the approved brief, specification, cached dependencies and a temporary verification script. All three new local Desktop chats used the installed Stage 10.5 tools on one disposable SQLite board. The Coordinator chose two tasks and assigned separate managed worktrees. One Worker owned server access, queries, packaging and tests. The other owned the view, styling, client reads and tests.

Both first-generation assignments were received. One automatic inbox reminder covered both reports. No Director relay, correction, replacement chat or additional provider was needed. The Coordinator verified the combined candidate using the host Node test profile with TypeScript, Skybridge build, offline bundling and targeted server tests. The seven client tests were checked separately. The Coordinator accepted both submissions, applied once in the copy and retired both worktrees and the integration workspace.

The Director checked database integrity, ownership boundaries, acknowledgment state, the verification receipt and applied bytes against both sealed submissions. Candidate `a313973b12c2` combined `cc8446cc82f1` and `9866d8482e78` on disposable base `a2ce03f`. The Director independently built those submissions, ran the 11 Mission Control tests, exercised the view and transferred only the 14 matching files to the project. The dispatcher stopped with no outstanding mail.

### Independent checks

- **Access and accuracy.** [Server tests](../../test/mission-control.test.mjs) exercised reviewer-only calls, unrelated boards, delegated reports, ordinary messages, recovery holds, failed reminders, long text and multiple attention pages. The board owner sees progress across teams while child decisions stay with the designated Orchestrator. Counts include closed tasks without treating failure or cancellation as completion. Viewing preserved board data and unread mail.
- **Browser behavior.** Skybridge DevTools on localhost served an in-memory fixture. Both tools returned eight completed tasks out of twelve. Both views expanded and refreshed. Mission Control showed a report and blocker, allowed keyboard disclosure and paged activity. The development server logged the same missing OAuth discovery and React refresh paths seen on the baseline. They did not prevent rendering.
- **Packaged view.** A temporary Chrome host loaded the actual HTML returned by local stdio. It forwarded only `get_board` to a disposable database and blocked browser network requests. The empty board rendered, followed by the 12-task fixture at 320, 390, 740, 930 and 1,060 pixels with no horizontal overflow. Both dark and light layouts worked. Enter opened the question. Assignment details showed current progress. The read-only comparison excluded only the changing snapshot timestamp.
- **Changes and failures.** An independent completion raised attention from two tasks to three on manual refresh. A simulated network error retained the last snapshot with a warning. Retry succeeded. Six more blockers pushed the original question to page two. Navigation worked, markup in a title remained literal and a simulated identity change cleared the dashboard. The packaged run made 40 board reads with no external requests or browser errors. [Client tests](../../test/mission-control-view.test.mjs) also cover delayed and mismatched responses.

### Upgrade findings

The clean trial missed two upgrade issues caught by the Director. A previous build left only `show-board` in the generated Skybridge type registry. The [check script](../../scripts/build.mjs) now lets Skybridge regenerate it before the standalone type check. Repeating against the stale registry passed compilation. The first full suite then passed 317 of 318 tests. A [compatibility fixture](../../test/compatibility.test.mjs) copied three header lines, omitting the Node loader after the extra view marker. It now copies the complete header through the loader. The focused repeat passed.

### Adoption and release

22 December 2026 UTC. Adopt the [two-view design](../operator.md#mission-control) in development. The header uses the board ID and reviewer role because session labels do not identify projects. Assignment rows show open tasks, including unassigned work. Recent activity reflects a bounded event history. There is no tracking of a person's last visit.

The Director's final `pnpm check` passed lint, formatting, TypeScript, the offline build and all 318 tests with no skips. Biome flagged a pre-existing broken pnpm store link and a template style suggestion in the reviewer reminder test. Both built resources matched the independently tested ones byte for byte. The new candidate `76da6fb52c7c` retains schema 16. The [release tests](../../test/installation.test.mjs) check one-view compatibility and missing or modified assets. `pnpm run verify` passed against the unchanged Stage 10.5 pin `ecfcc6074552` using an in-memory database.

The three Desktop chats tested the development workflow using the installed MCP. The UI checks used Skybridge DevTools and a simulated host with the actual packaged resource. The dev server stopped. The isolated development trial ended before publication and activation.

### Project rollout

22 December 2026 UTC. The user authorized commit, push and project deployment, plus one fresh local Desktop chat for a build check only. GitHub main received implementation `82bcacc` and the preceding Stage 11 and 12 report commit. The clean implementation commit reproduced build `76da6fb52c7c` with all 318 tests passing.

**Data and recovery.** Both releases use schema 16. The Director saved a private SQLite online backup, previous config and previous pin beside the board. No migration ran. The packaged CLIs returned equivalent full and summary views for all four reviewers on private copies, accounting for timestamp, runtime metadata and the two new aggregate counts. Integrity and foreign keys passed. All 22 tables matched the backup on both copies and the live board before and after activation. Keep the backup private. For a compatible code rollback, follow the [operator checks](../operator.md#release-management) and select `pnpm run activate ecfcc6074552` if authorized. Preserve later writes.

**Verification.** The project installer retained workspace access. `pnpm run board check` confirmed compatibility. `pnpm run verify` confirmed 30 Coordinator tools, both offline resources and 12 dedicated Worker tools. The fresh chat called only native `get_server_info`. Loaded, disk and configured builds matched `76da6fb52c7c` with `reloadRequired: false`. The pre-existing Director connection still reported Stage 10.5 with reload required. Reconnect older chats before expecting the new view. Native panel placement and screen reader behavior remain unverified. Cloud stayed off.
