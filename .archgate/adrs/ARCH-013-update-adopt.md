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

Update tells the tool's text from the user's by a recorded digest (ARCH-006, ARCH-008). A repo with no manifest takes that digest from the init commit, the first commit that holds `harness.config.json` (ARCH-011 §1). That rule trusts the commit. A repo whose `harness.config.json` was written by hand has no init commit: the first commit that holds the file holds hand-written text, and the bootstrap would read it as shipped text and replace it silently.

Options:

1. **Run `hancrafted init` over the repo.** Init plans against an empty tree, so every existing file is a conflict.
2. **Take the first commit as the base anyway.** A hand-written file reads as the tool's and is replaced.
3. **A one-off script that writes the manifest.** The decision table is duplicated and drifts.
4. **An explicit `--adopt` run: no base from git, a per-part report, and a record only when the operator names what to keep or take.** Chosen.

## Decision

### 1. The data

1. A part's fit MUST be `match`, `differs` or `missing`, read only from the tree and the text this binary writes: absent is `missing`, the canonical shipped text is `match`, other text is `differs`.
2. A union part MUST be `match` when present, whatever its text, else `missing`.
3. A part this binary no longer ships MUST NOT appear in the report.

### 2. The base

1. `--adopt` MUST take no base from git history, so ARCH-008 reads a differing tool part as `conflict unknown`.
2. `--adopt` MUST refuse a repo with `.hancrafted/manifest.json`, exit 2.
3. This ADR scopes ARCH-011 §1 to runs without `--adopt`.

### 3. The two runs

1. A bare `--adopt` MUST write and run nothing, on any tree. Per part it prints fit, key and what a run with no `--keep` or `--force` does: `answer with ...` for a refusal, a skill folder included; a seed left; `created`. It ends `adopt: N match, M differs, K missing; A to answer` and exits 1.
2. `--adopt` with `--keep` or any `--force` MUST be an ordinary write run (ARCH-009, ARCH-012). A missing part is created, except a tool part on a kept path, which is recorded `kept`. A differing seed is left and not recorded.
3. `--adopt` with `--check` MUST be a usage error; no run records the manifest without `--keep` or `--force`.

### 4. After the adopt

1. Every later `update` MUST be a plain update reading the recorded manifest.
2. The union records an adopt writes follow ARCH-006 §2.1 as Proposed Amendment 4 states it; this ADR adds no rule of its own for them.

## Do's and Don'ts

### Do's

1. **DO** judge each part against what this binary writes and nothing else. (Decision 1, Decision 2)
2. **DO** say on each report line whether the part needs an answer, and count them. (Decision 3.1)
3. **DO** report `match`, `differs` and `missing` before anything is recorded. (Decision 3)
4. **DO** route the recording run through the same write path, checkpoint and exit codes as any update. (Decision 3)
5. **DO** keep the `--force` and `--keep` parsers and reach as ARCH-009 fixes them. (Decision 3)

### Don'ts

1. **DON'T** read git history for a base under `--adopt`. (Decision 2)
2. **DON'T** record the manifest from a bare `--adopt`. (Decision 3)
3. **DON'T** record a digest of a differing part the operator did not keep or take. (Decision 3, ARCH-006 §2)
4. **DON'T** accept `--adopt` on a repo that has a manifest. (Decision 2)
5. **DON'T** read a `differs` line as a part that needs an answer; only a line that says `answer with` does. (Decision 3.1)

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
2. **ARCH-011 §1, ARCH-012 §2.1 and ARCH-006 §2.1 read as unconditional.** **Mitigation:** Decision 2.3 scopes ARCH-011 §1, and Proposed Amendments gives the exact lines for the three ADRs, accepted with this one.
3. **A union record whose digest is not the text on disk.** **Mitigation:** Proposed Amendment 4 names it a presence marker in ARCH-006 §2.1; ARCH-008 never compares a union digest, and init writes the same record.

## Compliance and Enforcement

1. **Tests:** `adopt.test.ts`, `args.test.ts`, `record.test.ts`, and the `--adopt` cases in `update-command.test.ts`; the scratch-clone proof `.audit/u6g-adopt-proof.sh`.
2. **Review:** no rule reads this ADR; a change to the report, the base or a union record is reviewed against §1 to §4.

**Exceptions:** raise a separate ADR; human approval required.

## Proposed Amendments

Accepting this ADR accepts these lines into the accepted ADRs. Until then ARCH-006, ARCH-011 and ARCH-012 read as written, and this section names where they differ.

1. ARCH-012 §2.1, the exit 1 row becomes:

   | exit | meaning |
   | --- | --- |
   | 1 | `--check` found drift, a conflict or a due effect; a write run refused a conflict, a dirty tree or a folder outside git; a bare `--adopt` reported and recorded nothing |

2. ARCH-011 §1 gains a last item:

   > 5. This bootstrap applies to a run without `--adopt`. A run with `--adopt` takes no base from git history (ARCH-013 §2).

3. ARCH-011 §1.3 gains a sentence:

   > A manifest an adopt recorded holds a record of every union part present or created (ARCH-006 §2.1), so this rule does not read the first commit for it.

4. ARCH-006 §2.1 gains a sentence, and ARCH-006 Do 2 becomes the line after it:

   > A union part is the exception: any update MUST record a present union part that has no record by the digest of its shipped text, as init does. That digest marks presence, not the text on disk, and ARCH-008 reads only whether a union record exists, so a later removal reads as kept removed.

   > 2. **DO** record a digest only for text the tool wrote or text equal to the shipped text, or a union part's presence marker. (Decision 2)

## Notes on the Report and the Union Record

1. **The note per line.** A tool part ARCH-008 refuses reads `answer with --keep=<path> or --force=<path>`, or `answer with --keep=<path>` when reshaped (ARCH-009 §2.2). A differing seed reads `a seed, left as yours and not recorded`. A missing part reads `created`; a missing block in a file that exists adds `a block in <path>`, and a missing tool part adds `unless --keep=<path> holds its file`. A skill whose folder the skills install would replace reads `conflict edited folder:<path>; answer with --force=<path>`, the refusal a write run prints. `A` counts these refusals. With `A` at 0 the report names `update --adopt --force`; a named `--force` that takes no part records the manifest too, so only the report tells the operator nothing needed an answer.
2. **The presence marker.** ARCH-006 §2.1 as written allows a digest of text the tool wrote or of current text equal to the shipped text. A union record for a part present at another text is neither, so Proposed Amendment 4 adds it there. Init already writes this record for a dev dependency npm saved at another range. Since the amendment holds in every update, the next plain update records a present union part that a manifest from before it left out.

## References

- [ARCH-006 The Update Manifest](./ARCH-006-update-manifest.md)
- [ARCH-008 Update Ownership Policies and the Decision Table](./ARCH-008-update-ownership-policies-and-decision-table.md)
- [ARCH-009 What Force and Keep Take](./ARCH-009-what-force-and-keep-take.md)
- [ARCH-011 Update on Older Repos](./ARCH-011-update-on-older-repos.md)
- [ARCH-012 Update Apply Order and Exit Codes](./ARCH-012-update-apply-order-and-exit-codes.md)
- [ARCH-010 Update Installed State](./ARCH-010-update-installed-state.md)
