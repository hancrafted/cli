---
type: adr
id: ARCH-013
title: 'Update Adopt'
domain: architecture
rules: false
files: ['packages/init/src/update/**/*.ts']
paths: ['packages/init/src/update/adopt*', 'packages/init/src/update/args*', 'packages/init/src/update/propose*', 'packages/init/src/update/setup.impure.ts', 'packages/init/src/update/update-command*']
description: 'update --adopt gives a repo with a hand-written harness.config.json and no init commit its first manifest: no base from git, a match, differs or missing report per part, and a record only on an explicit --keep or --force run.'
---

# Update Adopt

Status: proposed.

## Context

Update tells the tool's text from the user's by a recorded digest (ARCH-006, ARCH-008). A repo with no manifest takes that digest from the init commit, the first commit that holds `harness.config.json` (ARCH-011 §1). That rule trusts the commit. A repo whose `harness.config.json` was written by hand, such as this one, has no init commit: the first commit that holds the file holds hand-written text, and the bootstrap would read it as shipped text and replace it silently.

Options:

1. **Run `hancrafted init` over the repo.** Init plans against an empty tree; existing files are conflicts, and it is a separate unit (U6h).
2. **Take the first commit as the base anyway.** A hand-written file reads as the tool's and is replaced.
3. **A one-off script that writes the manifest.** The decision table is duplicated and drifts.
4. **An explicit `--adopt` run: no base from git, a per-part report, and a record only when the operator names what to keep or take.** Chosen.

## Decision

### 1. The data

1. A part's fit MUST be `match`, `differs` or `missing`, read only from the tree and the text this binary would write. `missing` has no current text, `match` has a digest equal to the canonical shipped text, and any other text is `differs`.
2. A union part (a line, a list item, a dev dependency npm picked a range for) MUST be `match` when present, whatever its text, else `missing`.
3. A part this binary no longer ships has no fit and MUST NOT appear in the report.

### 2. The base

1. `--adopt` MUST take no base from git history. So ARCH-008 reads a differing tool part as `conflict unknown`, an absent one as `create` and a differing seed as left.
2. `--adopt` MUST refuse a repo that already has `.hancrafted/manifest.json`, with exit 2 and a pointer to a plain update. A repo with no `harness.config.json` stays exit 2 as in ARCH-012.
3. This ADR scopes ARCH-011 §1 to runs without `--adopt`. It does not change that rule for a repo made by init.

### 3. The two runs

1. A bare `--adopt` MUST write nothing and run nothing, on any git tree. It prints `match`, `differs` or `missing` and the part key per part, the diff from current to shipped under each `differs`, then `adopt: N match, M differs, K missing`, and exits 1.
2. `--adopt` with `--keep=<path>` or any `--force` MUST be an ordinary write run: ARCH-012 applies unchanged, with the clean tree, all or nothing and manifest last. `--keep` and `--force` keep the reach ARCH-009 gives them, so a differing tool part that neither names stays a conflict and nothing is written. A missing part is created. A differing seed is left and not recorded.
3. `--adopt` with `--check` MUST be a usage error. The manifest MUST NOT be recorded without an explicit `--keep` or `--force`.

### 4. After the adopt

1. Every later `update` MUST be a plain update that reads the recorded manifest. A union part present or created by the adopt is recorded, so no later run reads git for a base.

## Do's and Don'ts

### Do's

1. **DO** judge each part against what this binary writes and nothing else. (Decision 1, Decision 2)
2. **DO** report `match`, `differs` and `missing` before anything is recorded. (Decision 3)
3. **DO** route the recording run through the same write path, checkpoint and exit codes as any update. (Decision 3)
4. **DO** keep the `--force` and `--keep` parsers and reach as ARCH-009 fixes them. (Decision 3)

### Don'ts

1. **DON'T** read git history for a base under `--adopt`. (Decision 2)
2. **DON'T** record the manifest from a bare `--adopt`. (Decision 3)
3. **DON'T** record a digest of a differing part the operator did not keep or take. (Decision 3, ARCH-006 §2)
4. **DON'T** accept `--adopt` on a repo that has a manifest. (Decision 2)

## Consequences

**Positive:**

1. **A hand-written repo joins:** one report, one explicit run, then plain updates.
2. **No silent replacement:** a hand-written file is never read as shipped text.
3. **No new code path to write files:** the recording run is update's.

**Negative:**

1. **Two runs:** the operator reads the report, then names every differing tool part.
2. **A long report:** it lists every part, `match` included.
3. **`--keep` holds a whole file:** a differing tool part of `package.json` needs `--keep=package.json`, which keeps every tool part there (ARCH-009).

**Risks:**

1. **Adopt is used on a repo init made.** **Mitigation:** the plain update bootstraps from the init commit, and a manifest present refuses `--adopt`; the report shows what differs before any record.
2. **ARCH-011 §1 reads as unconditional.** **Mitigation:** Decision 2.3 scopes it; the operator may add a pointer line to ARCH-011 when accepting.

## Compliance and Enforcement

1. **Tests:** `adopt.test.ts`, `args.test.ts`, and the `--adopt` cases in `update-command.test.ts`; the scratch-clone proof `.audit/u6g-adopt-proof.sh`.
2. **Review:** no rule reads this ADR; a change to the report or the base is reviewed against §1 to §3.

**Exceptions:** raise a separate ADR; human approval required.

## References

- [ARCH-006 The Update Manifest](./ARCH-006-update-manifest.md)
- [ARCH-008 Update Ownership Policies and the Decision Table](./ARCH-008-update-ownership-policies-and-decision-table.md)
- [ARCH-009 What Force and Keep Take](./ARCH-009-what-force-and-keep-take.md)
- [ARCH-011 Update on Older Repos](./ARCH-011-update-on-older-repos.md)
- [ARCH-012 Update Apply Order and Exit Codes](./ARCH-012-update-apply-order-and-exit-codes.md)
