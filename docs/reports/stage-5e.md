# Stage 5E · Managed workspaces and integration

**Passed in development on 20 December 2026.** The [5D workflow](stage-5d.md) ran again on a disposable clone of [4380a20](https://github.com/larshelg/orchestrator/commit/4380a20228ba37f36e9c5e8db7054081f38c01b0) with the new local client and cloud adapter. Coordinator created and retired the worktrees, stored the Worker submissions, restored the checkpoint, assembled the candidates and applied the verified result. The test clone kept its unrelated README edit. The rehearsal added no files to the development checkout.

## Who did what

The Director operated the disposable Coordinator identity, launched and messaged the authorized chats, observed the controlled interruption, reviewed evidence and invoked the owner’s apply tool. One local Orchestrator assigned every child, approved cloud registrations, made recovery and review decisions and verified three integration candidates. Five local Worker chats including the replacement and two cloud Workers participated. No chat copied patches through the Director.

The initial instructions described the new tools to the Orchestrator. For the last integration the Director asked it to read the updated [Orchestrator skill](../../.agents/skills/coordinator-orchestrate/SKILL.md#manage-code-workspaces) and preserve both tests. Its command history confirmed the skill read, conflict response, submission inspection, second integration call, CLI verification, two review decisions and objective submission. This was a supervised trial. It did not test unprompted discovery of a new skill by an existing chat.

## Results

| Candidate | Inputs | Evidence |
| --- | --- | --- |
| 1 · Local | 2, 3 | The Orchestrator prepared detached worktrees for A and B. They captured their own edits and passed 49 tests each. The combined candidate passed 50. |
| 2 · Mixed | 2, 3, 4, 5 | Local C and cloud E returned independently verified submissions. The candidate passed 52 tests. |
| 3 · Conflict and recovery | 2, 3, 4, 5, 7, 8 | Cloud F and replacement R both added `test/attempt-history.test.mjs`. Coordinator reported one conflict. The reviewer selected `combineTests` after inspecting both independent bodies and matching imports. The candidate passed 54 tests. |

Both cloud chats refreshed a clean `0d79f23` snapshot to the specified commit and tree. Both used `submit_changes` over the native pilot adapter. Their stored file digests matched the final shell output. F’s first run failed one test. It revised the test and passed all 49 before sealing. All six final submissions matched their report hashes.

Local Workers initially encountered an empty sandbox store. Their noninteractive CLI could not display the requested store approval. Both completed frozen installs against the populated pnpm store in read-only mode. The Orchestrator used that method before handing off later local workspaces and for all integration candidates.

## Recovery and application

D saved a partial file with `collect_changes` and `final: false`. The Director sent Ctrl-C during the controlled wait after writes stopped, observed CLI exit 1, checked for remaining writers and verified SHA-256 `9770e7124d748ec5eabf6ee2e0bf4f33833389d3eddd41d9eb2cdfb2b353b67d`. The Orchestrator recovered attempt 6 at revision 41, assigned attempt 8 and passed `restoreFrom: 6` to `prepare_workspace`. R independently verified the same digest in a new directory. On reconnect D saw its attempt marked abandoned and stopped without writing.

The Orchestrator submitted integration 3 with digest `a8bcba27fcce4117b20a723f19b4c628bae17751fd18b54ad58976d11239505b`. Before and after `apply_integration`, the owner compared the six submissions to the five candidate or destination files. Both test bodies survived and the unrelated README checksum remained unchanged. The owner accepted receipt 7. All seven tasks were done, all seven deliveries acknowledged and no attempts remained open. SQLite integrity and foreign keys passed.

The Orchestrator retired all seven attempt records and three candidates through `cleanup_workspace`. Only the source checkout remained in Git. Cloud runtime lifetime belongs to the provider. The private app returned to the marker tool, a native read succeeded, the temporary tunnel clients stopped and Studio stayed running.

## Final build and limits

The live chats stayed on one candidate. Subsequent changes tightened the complete-objective check, preserved non-Git manifests through cleanup, removed forced retirement of handed-off Git checkouts and exposed scoped integration summaries. Automated tests replayed the mixed conflict, owner application and cleanup on the final code. The full live chat trial was not repeated after those changes.

- `pnpm check`, `npm run typecheck` and `npm test` passed. The final suite ran 64 tests. Coverage includes a schema 5 upgrade on a populated fixture, wrong grants and hashes, path escapes, stale attempts, changed destinations, CLI verification and rollback after a failed database write.
- The working build `b00a82c433ec` exposed 30 local tools, matching the allowlist. Both offline view resources loaded. The HTTP preview rejected workspace creation. The independent cloud pilot exposed seven Worker actions.
- The installed Desktop build `bf537b2cf946` still exposed 23 tools and both offline views on a fresh connection during the trial. The trial did not activate a new release. The later installation check corrected the assumption that the live board was still on schema 5.

See the [operating procedure](../../README.md#managed-workspaces) for scope and limits. Automatic chat launch, invisible filesystem changes in a remote sandbox, remote machine destruction, hard process loss during multi-file application and unattended conflict decisions were outside this test.

## Installation and live board verification

On 20 December 2026 the preflight found the early schema 6 layout already on the live board. The workspace tables were empty. The manifest column and partial unique index were missing. The global registration outside the project still launched the development entry point. That could explain the earlier migration, but the initiating process was not identified. The global configuration was left unchanged.

The release now recognizes both schema 6 layouts and advances them to schema 7. It prevents an unpinned development process from migrating the implicit existing database. A private SQLite backup included committed WAL changes. Comparing the backup with the prior schema 5 rehearsal found identical contents for all seven original tables.

The staged release upgraded a separate copy before activation. The copy and the upgraded live board each matched all original values by primary key. Both passed SQLite integrity and foreign key checks. Snapshots opened for all three Coordinators and one Orchestrator. The four blocked attempts remained open.

| Sessions | Tasks | Attempts | Messages | Deliveries | Events | Dependencies | Total |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 10 | 7 | 7 | 7 | 7 | 39 | 0 | 77 |

Build `ebde56282630` passed 68 tests. The project pin explicitly enables managed workspaces for this checkout. A fresh stdio connection verified all 30 allowed tools and both offline views. On a separate synthetic board the installed client created a worktree, sealed one change, built a candidate, ran its test through the installed CLI and retired both directories without applying the fixture to the project.

The existing Director chat initially loaded `bf537b2cf946`. After the Desktop restart, native `get_server_info` reported `ebde56282630` for the loaded, on-disk and configured builds over stdio with `reloadRequired: false`. The chat exposed all 30 tools, including the seven workspace and integration tools.

## Completed checklist

- [x] **5E.1** Bind an attempt to its workspace kind, reviewer, base, owned paths and lifecycle in SQLite.
- [x] **5E.2** Provision detached Git worktrees and independent directory copies. Return the same assignment contract for a cloud sandbox.
- [x] **5E.3** Capture local edits and receive cloud changes through the approved attempt. Reject out-of-scope changes and preserve checksummed checkpoints.
- [x] **5E.4** Combine reviewed changes in isolation, surface conflicts, record verification and apply only an approved result to an unchanged target.
- [x] **5E.5** Recover into a fresh workspace, retire stopped workspaces safely and replay [5D](stage-5d.md).
