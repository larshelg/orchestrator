# Stage 5C.1 · Reproducible cloud execution

**Passed on 20 December 2026 with one directory correction.** Two fresh Workers edited their assigned files and each ran the full suite in a separate cloud checkout. Neither needed a replacement, a user intervention or a dependency install during the assignment. The Director relayed prompts, operated the disposable reviewer and checked both results.

## Prepared environment

The private development environment mounted the [published pnpm baseline](https://github.com/larshelg/orchestrator/commit/0d79f23d9d5f5bc3c584121811c5987efe83117f) at `/workspace/orchestrator`. The package manager preset was enabled. Unrestricted internet was off. No VPN, secrets or environment variables were configured. The setup chat retried with access to pnpm’s home cache, completed the frozen install and passed all 45 tests before publication.

Each Worker independently reported a clean checkout at that commit with tree `344fc2205821656377a52e8a6a498ec2a20dbc01`. Both ran the [readiness check](../../scripts/cloud-worker.mjs) successfully with Linux x64, Node 24.22.3, pnpm 11.25.0 and Biome 2.6.11. The dependency digest matched setup and the Mac at `2a24db8f4a406dd85cd947843690716d0f59d5112ab85006736a72bb9eb5ca8b`. Package domains remained available. This trial verified reuse of installed dependencies, without testing a network outage.

## Assignment and review

The initial prompt limited read-only work to preflight and authorized one named test file and local checks after assignment, reviewer approval and claim. Both Workers discovered all six pilot actions. Worker A initially ran Git in the parent directory and stopped. The Director supplied the mount path in the same chat. The [launch template](../../README.md#prepare-a-repository-worker) now includes it. That revision has local regression coverage and awaits a fresh cloud launch.

The reviewer matched each native registration to its assigned chat and approved the corresponding challenge. Both Workers claimed their attempts and recorded progress before either finished. The Director compared the exact returned bytes, Git status, check output and SHA-256 digests with the board receipts.

| Worker | Result | Cloud checks | File SHA-256 |
| --- | --- | --- | --- |
| A, attempt 2 | [Sibling access](../../test/worker-ownership.test.mjs) rejects cross-Worker inspection and writes without changing either running attempt or the inbox. | 46 passed | `768a4cb299ba171f82e5f0b4fffc2bd90791d3c8277fe501f8dfa0feab879562` |
| B, attempt 1 | [Blocker replay](../../test/blocker-replay.test.mjs) preserves resumed progress and event history after duplicate and conflicting acknowledgments. | 46 passed | `5f47f9ff1ff8005e0f57b899c2289ff250ed3be86988df7cff2d2b3be1e754f7` |

Only the assigned file appeared in each Worker’s Git status. Each `pnpm check` exited successfully with no skipped tests. In a separate Mac checkout, the temporary directory’s offline store lacked packages. A frozen install using the normal user store added all 296 packages with zero downloads. Both returned files together passed 47 tests against the published base. With the additional [readiness regression](../../test/cloud-worker.test.mjs), the working copy passed 48 tests under both `pnpm check` and `npm test`. Type checking passed.

## Cleanup and limits

The Coordinator 1.4.0 working copy used a disposable schema 5 database with the pilot grant table. Both tasks finished with accepted reports, two acknowledged deliveries, an empty inbox and no open attempts. SQLite integrity and foreign keys passed. The private app returned to the single marker tool, a native marker read succeeded, and the temporary clients stopped. Studio remained running. A fresh in-memory verification confirmed the unchanged Desktop pin `bf537b2cf946`, 23 tools and both offline views.

This trial covered small test additions and a supervised review. Production boards, automatic patch transport and mixed local and cloud execution remain outside the trial. See [Stage 5D](../improvements.md#cloud-execution-option).
