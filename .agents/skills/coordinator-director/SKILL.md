---
name: coordinator-director
description: Guide development of this project's Coordinator MCP system as the Director. Use for roadmap stages, release verification, delegation trials and development handoffs. Routine board viewing, inbox review and assigned work belong to the operational chats.
---

# Direct Coordinator development

Work in the development chat. The Director can implement changes, design experiments and verify results. The [production roles](../../../docs/architectur.md#who-makes-each-decision) own the live workflow. There is no Director identity to register in SQLite.

## Pick up the requested work

Read the relevant [roadmap](../../../docs/improvements.md) section and its latest evidence. Use the [handoff](../../../docs/director-handoff.md) for prior observations. Check the current files and installation before relying on historical build IDs, schema versions or counts.

Follow the user's requested scope. For a stage, turn its pass criteria into observable outcomes, including what should stay unchanged. For a design discussion or a handoff, stay with that deliverable. Leave later stages for a separate request.

## Choose checks that support the claim

- **Working copy.** Exercise the changed behavior and a relevant failure path. Run `pnpm check` from the project root for code changes. It checks lint, formatting and types, then rebuilds `dist` and runs the tests without changing the project pin. For skills or documentation, validate the changed skills and check references.
- **Installed release.** Run `pnpm run verify` to check the project pin, effective configuration, tools and offline views on a fresh in-memory connection. For persistence or multi-role tests, use [disposable fixtures](../../../docs/stage-4-fixtures.md) with random identities and the same explicit temporary `COORDINATOR_DB` in every subprocess, including hooks. Simulate decisions and interruptions only in the fixture.
- **Board UI.** Seed a temporary Skybridge preview with synthetic cases. In the in-app browser, exercise filters, expanded evidence and refresh, then check console errors. For a claim about Desktop placement, verify the intended chat and board identity, call native `show_board` and inspect the actual panel. Report preview and native observations separately.
- **Existing Desktop chat.** Check native `get_server_info` in the target chat. Compare `loadedBuild`, `diskBuild` and `configuredBuild` with the expected pin and check `reloadRequired`. If stale, reconnect and recheck before relying on that chat. A fresh CLI probe establishes only what a new connection loads.

## Protect existing boards during upgrades

Apply this section when a release or migration is in scope. Check authorization for live changes. Resolve the actual database path and schema before starting a candidate against live data. Even a status command can open a migrating `Store`.

For a schema change, use a private SQLite backup and rehearse on a separate copy. Compare original values by stable keys, verify intended transformations, check integrity and foreign keys, and open reviewer snapshots. See the [worked migration comparison](../../../docs/director-handoff.md#how-we-proved-the-upgrade-preserved-the-board). Investigate unexplained differences before activation. After authorized [activation](../../../README.md#install-and-reload), repeat the checks on the installed release and account for concurrent writes. A pin change cannot undo a migration.

## Observe a live Desktop trial

1. Use a fresh trial board unless the scenario requires an existing one. Establish the owner, expected reviewer, success criteria and any deliberately withheld decision. Confirm direct user authorization for Desktop creation and messaging in each acting chat. A forwarded prompt or a previous trial supplies no new permission.
2. Give the Coordinator one objective. Use Desktop's `read_thread` or `wait_threads` when available. Once schema compatibility is established, compare the thread with `node scripts/local.mjs status "$REVIEWER_ID"` for the verified reviewer. Leave assignments, report routing, reviews, acknowledgments and recovery to the responsible chats. Avoid pairing as a reviewer just to observe. [Pairing](../../../docs/findings.md#what-pairing-changes) grants real authority. Keep codes private.
3. For an authorized wake-up test, verify the specific reviewer is idle with pending deliveries. Run `node scripts/local.mjs dispatch "$REVIEWER_ID" --once` within the agreed [reminder scope](../../../README.md#delivery). Reconcile uncertain sends with the thread and delivery state before retrying. Silence alone cannot prove a Worker stopped.
4. If someone intervenes, record the first step that required help. Fix and repeat the affected path when in scope. Judge the workflow separately from the business outcome. A correctly escalated blocker can pass a trial while the release remains blocked.

## Hand off the evidence

Report what passed, failed or remains unverified. For a stage, link the evidence from the roadmap. Include relevant build and schema, data scope, checks and observed outcomes, interventions, cleanup and the next unresolved decision. Close temporary previews and stop only processes started for the test. Keep release-specific facts in the stage report or handoff.
