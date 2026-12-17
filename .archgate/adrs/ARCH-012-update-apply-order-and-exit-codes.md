---
type: adr
id: ARCH-012
title: 'Update Apply Order and Exit Codes'
domain: architecture
rules: false
files: ['packages/init/src/update/**/*.ts']
paths: ['packages/init/src/update/update-command*', 'packages/init/src/update/write-all*', 'packages/init/src/update/effects*', 'packages/init/src/update/propose*']
description: 'Update applies all or nothing on a clean git tree, in a fixed order inside the checkpoint, and exits with one of six codes.'
---

# Update Apply Order and Exit Codes

Status: accepted.

## Context

An update writes files, runs npm, the skills installer and `gh`, and records the manifest. A crash between two of these must not leave a manifest that claims text the tree lacks, and a half-applied update must not mix with the user's uncommitted work. Scripts and CI read the exit code, so each code has to mean one thing.

Options:

1. **Write as decided, part by part.** A conflict found late leaves half a change.
2. **Record the manifest first.** A crash after it reads the unwritten files as the user's edits.
3. **All or nothing on a clean tree, in a fixed order, manifest last, inside init's checkpoint.** Chosen.

## Decision

### 1. Applying

1. Update MUST apply all or nothing: with any conflict it writes nothing and runs nothing.
2. A write run MUST need a clean git tree. `--check`, and a run with nothing to write, take any tree.
3. The order MUST be files, then effects (prune retired skill folders, `npm install`, `npm run prepare` below the repository root, the skills install, labels), then the manifest, inside init's checkpoint; a failure or a signal puts the tree back.
4. Effects MUST follow state, not "this run wrote something", so a crash converges on the next run.
5. A run with nothing else to do retries pending labels only on a clean git tree, inside the checkpoint, and records the manifest only when the record changes. Elsewhere it calls no `gh`, says why and exits 0.
6. The `npm run prepare` effect MUST follow git's state: update plans it when the folder's `prepare` script, as written or as kept, is husky's folder pattern and `core.hooksPath` is not that folder's `.husky/_`, and never at the repository root. A deleted `core.hooksPath`, or a kill between the write and the effect, then converges on the next run, and `--check` reports it with exit 1. With a kept `prepare` script that is not the folder pattern, update MUST run nothing and MUST print a note that the hooks will not run.

### 2. Exit codes

1. The codes MUST be exactly:

   | exit | meaning |
   | --- | --- |
   | 0 | in sync or applied; offers, kept parts and pending labels may print |
   | 1 | `--check` found drift, a conflict or a due effect; a write run refused a conflict, a dirty tree or a folder outside git; a bare `--adopt` reported and recorded nothing |
   | 2 | usage error; `--keep` names no tool part; `harness.config.json` missing or its choices unreadable; the manifest unreadable or written by a newer binary; a record no part can be rebuilt from |
   | 3 | npm, the skills installer, git or the disk failed; put back |
   | 130, 143 | stopped by SIGINT or SIGTERM; put back |

## Do's and Don'ts

### Do's

1. **DO** run every write and effect through the checkpoint, the labels retry included. (Decision 1)
2. **DO** write the manifest last. (Decision 1)
3. **DO** map a new failure to one of the codes in §2. (Decision 2)

### Don'ts

1. **DON'T** write on a dirty tree or outside git. (Decision 1)
2. **DON'T** decide an effect from what this run wrote. (Decision 1)
3. **DON'T** add an exit code. (Decision 2)

## Consequences

**Positive:**

1. **Nothing half-done:** a refused or failed run leaves the tree as it was.
2. **Readable outcomes:** CI tells drift (1) from a broken repo (2) from a broken machine (3).

**Negative:**

1. **Commit first:** a user with uncommitted work cannot update.
2. **Labels wait:** on a dirty tree pending labels are not retried.

**Risks:**

1. **A rollback leaves `node_modules` as npm left it.** **Mitigation:** the restored `package.json` makes the next update rerun `npm install` and converge.

## Compliance and Enforcement

1. **Tests:** the dirty tree, stopped run, failing effect, labels and "a repo update cannot read" cases in `update-command.test.ts`.
2. **Review:** no rule reads this ADR; a new exit path is reviewed against §2.

**Exceptions:** raise a separate ADR; human approval required.

## References

- [ARCH-001 One Binary, One Command Contract](./ARCH-001-one-binary-one-command-contract.md)
- [ARCH-007 The Update Manifest Compatibility Promise](./ARCH-007-update-manifest-compatibility-promise.md)
- [ARCH-010 Update Installed State](./ARCH-010-update-installed-state.md)
