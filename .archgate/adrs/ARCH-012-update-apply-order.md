---
type: adr
id: ARCH-012
title: 'Update Apply Order'
domain: architecture
rules: false
files: ['packages/init/src/update/**/*.ts']
paths: ['packages/init/src/update/update-command*', 'packages/init/src/update/write-all*', 'packages/init/src/update/effects*', 'packages/init/src/update/propose*']
description: 'Update applies all or nothing on a clean git tree, in a fixed order inside the checkpoint, puts back only what it wrote, and names an outcome for each way it can end.'
---

# Update Apply Order

Status: accepted.

## Context

An update writes files, runs npm, the skills installer and `gh`, and records the manifest. A crash between two of these must not leave a manifest that claims text the tree lacks, and a half-applied update must not mix with the user's uncommitted work. Scripts and CI read how the run ended, so each outcome has to mean one thing.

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
5. A run with nothing else to do retries pending labels only on a clean tree, inside the checkpoint, and records the manifest only when it changes. Elsewhere it calls no `gh`, says why and ends as `succeeded`.
6. The `npm run prepare` effect MUST follow git's state, never at the root: update MUST run it only when the folder's `prepare`, as written or kept, equals the shipped pattern, and `core.hooksPath` is unset or inherited and not that folder's `.husky/_`. A local `core.hooksPath` of another folder plans nothing; a deleted one converges on the next plain `update`.
7. Hooks-install state alone MUST NOT change the outcome of `--check`: with only this effect due from state, `--check` prints `note: hooks are not installed in <folder>; run npm run prepare there` and ends as `succeeded`; with file changes it lists the effect and ends as `answeredNo`.
8. Under `HUSKY=0` update MUST plan no prepare and say so in a note. A `core.hooksPath` still not `<folder>/.husky/_` after the effect prints a note and MUST NOT fail.
9. A kept `prepare` that is not the folder pattern, or none, MUST run nothing and print a note that the hooks will not run.
10. When the tree cannot be put back, the run MUST end as `environmentFailed` and name each file that is not restored.
11. Recovery MUST touch only paths that the run wrote. A path that changed since then MUST be left and named.

### 2. Outcomes

1. The table MUST name outcomes, not numbers. ARCH-001 one-binary-one-command-contract maps an outcome to its exit code:

   | outcome | meaning |
   | --- | --- |
   | `succeeded` | in sync or applied; offers, kept parts and pending labels may print |
   | `answeredNo` | `--check` found drift, a conflict or a due effect (not the hooks-install state alone, §1.7); a write run refused a conflict, a dirty tree or a folder outside git; a bare `--adopt` reported and recorded nothing |
   | `invalidCall` | wrong call; `--keep` names no tool part; `hancrafted.config.yaml` missing or its choices unreadable; the manifest unreadable or unknown; a record no part can be rebuilt from |
   | `environmentFailed` | npm, the skills installer, git or the disk failed; put back, or the files that are not restored are named (§1.10) |
   | `interrupted`, `terminated` | stopped by SIGINT or SIGTERM; put back |

2. `init --check` MUST follow the same table.

## Do's and Don'ts

### Do's

1. **DO** run every write and effect through the checkpoint, the labels retry included. (Decision 1)
2. **DO** write the manifest last. (Decision 1)
3. **DO** map a new failure to one of the outcomes in §2. (Decision 2)
4. **DO** compare a path with what the run wrote before you put it back. (Decision 1)

### Don'ts

1. **DON'T** write on a dirty tree or outside git. (Decision 1)
2. **DON'T** decide an effect from what this run wrote. (Decision 1)
3. **DON'T** add an outcome. (Decision 2)
4. **DON'T** run a `prepare` script that only starts like the shipped one. (Decision 1)

## Consequences

**Positive:**

1. **Nothing half-done:** a refused run leaves the tree as it was, and so does a failed run that could put everything back.
2. **Readable outcomes:** CI tells drift (`answeredNo`) from a broken repo (`invalidCall`) from a broken machine (`environmentFailed`).

**Negative:**

1. **Commit first:** a user with uncommitted work cannot update.
2. **Labels wait:** on a dirty tree pending labels are not retried.
3. **Work by hand after a mixed failure:** a file that another program changed during the run stays as it is, and the user decides about it.

**Risks:**

1. **A rollback leaves `node_modules` as npm left it.** **Mitigation:** the restored `package.json` makes the next update rerun `npm install` and converge.

## Compliance and Enforcement

**Not built yet:** the outcomes of Decision 2. The Story `exit-codes` builds them for `update`, and the Story `setup-says-what-it-does` for `init --check`. Until then, update returns the numbers 0, 1, 2, 3, 130 and 143 in the order of the table, and `init --check` exits 0 when changes are due.

**Not built yet:** the exact comparison of `prepare` in §1.6, and §1.10 and §1.11. The Story `setup-owns-what-it-wrote` builds them. Until then, a script that starts with `cd ..` runs, and recovery also overwrites or deletes what another program wrote.

**Not built yet:** the file `hancrafted.config.yaml`. The Story `one-config` builds it. Until then, it is `harness.config.json`.

1. **Tests:** the dirty tree, stopped run, failing effect, labels and "a repo update cannot read" cases in `update-command-*.test.ts`; the `npm run prepare` cases of §1.6 to §1.9 in `husky-prepare-effect.test.ts`.
2. **Review:** no rule reads this ADR; a new exit path is reviewed against §2.

**Exceptions:** raise a separate ADR; human approval required.

## References

- [ARCH-001 One Binary, One Command Contract](./ARCH-001-one-binary-one-command-contract.md)
- [ARCH-010 Update Installed State](./ARCH-010-update-installed-state.md)
