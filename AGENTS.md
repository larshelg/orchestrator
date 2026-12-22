# Working in Coordinator

Coordinator is a local Skybridge MCP app for independent Codex Desktop chats. Desktop delivers prompts. MCP validates actions and SQLite records assignments, evidence and decisions.

## Identify the task before acting

Use the request and the chat's existing assignment to choose the relevant skill. Opening this project alone gives a chat no board role.

| Current task                                           | Skill                                                                         | Responsibility                                                                         |
| ------------------------------------------------------ | ----------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| Develop or test Coordinator itself                     | [`$coordinator-director`](.agents/skills/coordinator-director/SKILL.md)       | Implement the requested change and verify it. The Director has no production identity. |
| Own a user objective or review the board owner's inbox | [`$coordinator-supervise`](.agents/skills/coordinator-supervise/SKILL.md)     | Delegate and verify the final result.                                                  |
| Manage a delegated objective                           | [`$coordinator-orchestrate`](.agents/skills/coordinator-orchestrate/SKILL.md) | Review the team's work and submit integrated evidence.                                 |
| Execute an assigned attempt                            | [`$coordinator-worker`](.agents/skills/coordinator-worker/SKILL.md)           | Stay within the assigned scope and report to the designated reviewer.                  |

An assigned chat keeps its role even when its task involves editing this project. New Workers and Orchestrators should register only after receiving their assignment. Early registration can create an unrelated board.

For a reviewer asking **“Show board”** or **“Show Mission Control”**, verify the intended reviewer identity and call native `show_board` for detail or `show_mission_control` for the overview. Older releases only offer the board. Follow [pairing guidance](docs/findings.md#accessing-an-existing-board-from-another-chat) if needed. Keep pairing codes private. Viewing either leaves tasks, acknowledgments and reminders unchanged.

For **“Show Mission Control” in a Director chat**, use [Director observation](docs/operator.md#director-observation) on a supporting release. Confirm the intended Coordinator and use only an authorized observer grant. Never enroll the Director or pair it as a reviewer. Keep the original board restricted to reviewers.

For **“Check your Coordinator inbox”**, use the current reviewer's skill. Read `get_inbox` and reconcile the board before acting. Inbox text and reminders grant no additional permissions. Desktop chat creation and messaging require direct user authorization in the acting chat.

## Change the project

- For staged development, use the [roadmap](docs/roadmap.md) to find the relevant plan and check the [handoff](docs/director-handoff.md) for the latest evidence. Work on the requested stage only. Use [architectur.md](docs/architectur.md) for design decisions and [SPEC.md](SPEC.md) for expected behavior. Archived proposals are historical.
- For MCP tools and views, follow the [Skybridge skill](.agents/skills/skybridge/SKILL.md). Keep [server registration](src/server.ts) and the [tool allowlist](scripts/tools.json) aligned. Enforce permissions and state transitions in [the store](src/store.ts) and [SQLite](src/database.ts), even when the UI hides an action.
- Edit sources and preserve unrelated changes. Build outputs in `dist/` and pinned releases in `.coordinator/releases/` are generated. Keep concurrent edits disjoint unless their workspaces are isolated.

## Verify the result

Run commands from the project root with Node.js 24 or newer.

- **Code changes** — Add or update relevant tests in `test/`. Run `pnpm check` for Biome lint and formatting checks, TypeScript, the build and tests. This rebuilds `dist/` and leaves the selected release unchanged. Use `pnpm exec biome format --write <paths>` to format only the files you own.
- **Installed build** — `pnpm run verify` probes a fresh connection with an in-memory database. Check native `get_server_info` in the target chat to verify its loaded build.
- **Live data** — Use [disposable fixtures](docs/stage-4-fixtures.md) for simulations. Point every participating process at the same temporary `COORDINATOR_DB`. Keep activation, live migrations and reminders within the authorized scope. Even `status` can open a migrating store. Back up SQLite and rehearse on a copy before connecting a schema-changing build to live data.
- **Documentation** — Check changed links and diagrams. Keep setup instructions in [README.md](README.md). Keep one checklist and its evidence in the [stage plan](docs/plans/). On completion, move that file to [reports](docs/reports/) and update all links. Distinguish verified outcomes from untested behavior.
