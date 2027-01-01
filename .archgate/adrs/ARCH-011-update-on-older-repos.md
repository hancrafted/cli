---
type: adr
id: ARCH-011
title: 'Update on Older Repos'
domain: architecture
rules: false
files: ['packages/init/src/update/**/*.ts']
paths: ['packages/init/src/update/bootstrap*', 'packages/init/src/update/migrate*', 'packages/init/src/update/infer*', 'packages/init/src/update/retired*', 'packages/init/src/update/setup.impure.ts']
description: 'Where update takes a base when the manifest lacks one: the init commit in git, inferred setup choices, and the migrations of records older binaries wrote.'
---

# Update on Older Repos

Status: accepted.

## Context

Repos exist that an init made before it wrote a manifest, and manifests exist that an older binary wrote with less in them. Update still has to tell the tool's text from the user's in both. Git holds the text init committed, but only the init commit is trustworthy: a later commit can hold a file the user added by hand.

Options:

1. **Refuse a repo without a manifest.** Every early adopter re-inits by hand.
2. **Take the oldest commit that holds each part.** A file added by hand after init reads as the tool's and is replaced.
3. **Take the init commit, the first that holds `harness.config.json`, and migrate known gaps in older records.** Chosen.

## Decision

### 1. The bootstrap

1. A repo with no manifest MUST take each part's base from the init commit, never from the oldest commit that holds the part.
2. A part absent from the init commit has no base, so a differing tool part is `conflict unknown`. A repo outside git, or with no such commit, has no base for any part.
3. A manifest with no union record MUST take its union bases from the init commit too, so an entry there and gone now is a removal. A manifest an adopt recorded holds a record of every union part present or created (ARCH-006 §2.1), so this rule does not read the first commit for it.
4. Setup choices missing from `harness.config.json` MUST be inferred from the tree and written back add-only. The first write run records the manifest.
5. This bootstrap applies to a run without `--adopt`. A run with `--adopt` takes no base from git history (ARCH-013).

### 2. Migrations of older records

1. Choices with `github-ci` and without `nightly` MUST gain `nightly` when `.github/workflows/nightly.yml` exists and, if a manifest exists, it records that file as a tool file. A deleted `nightly.yml` stays deleted.
2. A retired block MUST be rebuilt with its recorded comment style, else `html` for a `.md` file and `hash` elsewhere.
3. A recorded `check:docs` script MUST read as the tool's when the current script is that text plus exactly the learnings check the drive setup appends.
4. An unrecorded tool dev dependency MUST read as the tool's only when update read `.hancrafted/manifest.json` from disk, that manifest records no `json:package.json#/devDependencies/*` part, it holds a `tool` record, not `kept`, of the part the same integration wrote, and the current text is exactly the range an older init wrote. `UNRECORDED_DEV_DEPENDENCY_RANGES` in `migrate.pure.ts` lists each key, range and companion part: promptfoo, `"~0.127.0"`, `json:package.json#/scripts/eval`. It gets the `tool` record a 0.3.0 init writes. Init, `--adopt` and the bootstrap read no manifest.

## Do's and Don'ts

### Do's

1. **DO** read the base from the init commit for a repo with no manifest. (Decision 1)
2. **DO** add a migration with a test that starts from the older record, and freeze the init that wrote it (ARCH-007). (Decision 2)
3. **DO** add a row to `UNRECORDED_DEV_DEPENDENCY_RANGES`, with the part its integration records beside it, when a release changes the shipped range of a tool dev dependency that a frozen init holds without a record. (Decision 2.4)

### Don'ts

1. **DON'T** trust a commit after the init commit as the tool's text. (Decision 1)
2. **DON'T** widen a migration beyond the exact older text it adopts. (Decision 2)
3. **DON'T** adopt an unrecorded dev dependency by its package name or by a range pattern: `"^0.127.0"` or `"~0.127.1"` stays `conflict unknown`. (Decision 2.4)
4. **DON'T** run the dev dependency migration on a manifest update built itself, or on a manifest that records any dev dependency: a manifest that records a dev dependency and no eval script, beside a hand-installed `"~0.127.0"`, stays `conflict unknown`. (Decision 2.4)
5. **DON'T** read a `kept` companion part as evidence: an eval script a legacy `--keep=package.json` run kept says nothing of who installed promptfoo, so `"~0.127.0"` beside it stays `conflict unknown`. (Decision 2.4)

## Consequences

**Positive:**

1. **Old repos adopt:** a repo made before the manifest updates with no manual step.
2. **Old records keep working:** a gap an older binary left does not become a conflict.

**Negative:**

1. **The bootstrap trusts the init commit:** a user edit made before the first commit reads as the tool's once.
2. **Migrations accumulate:** each known gap is code that stays while adopters may hold the older record.

**Risks:**

1. **A user edit before the first commit is replaced.** **Mitigation:** a write run needs a clean tree and prints every replaced path, so `git diff` reverts it.
2. **The dev dependency evidence is not proof.** Two unreleased writers between the first-manifest init and 0.3.0, `fc5683e4` and `eec0f2dc`, never frozen, could record a `tool` eval script without installing promptfoo. In a repo one of them made, a hand-written `"~0.127.0"` meets every condition of §2.4 and is replaced. **Mitigation:** neither writer shipped in a release; a write run needs a clean tree and prints every replaced path, so `git diff` reverts it.

## Compliance and Enforcement

**Not built yet:** a CLI that supports no release before the current one. The Story `no-old-releases` builds it and deletes this ADR. Its number is not used again. Until then, this whole ADR holds. `harness.config.json` becomes `hancrafted.config.yaml` with the Story `one-config`.

1. **Tests:** the "a repo made before the manifest", nightly, `check:docs`, "a dev dependency an older init wrote without a record" and "a hand-installed promptfoo" cases in `update-command-*.test.ts`; the promptfoo case of `init --check` in `init-existing.test.ts`; `migrate.test.ts`; `frozen-inits.test.ts`; the `update-previous-binary` build step.
2. **Review:** no rule reads this ADR.

**Exceptions:** raise a separate ADR; human approval required.

## References

- [ARCH-006 The Update Manifest](./ARCH-006-update-manifest.md)
- [ARCH-007 The Update Manifest Compatibility Promise](./ARCH-007-update-manifest-compatibility-promise.md)
- [ARCH-008 Update Ownership Policies and the Decision Table](./ARCH-008-update-ownership-policies-and-decision-table.md)
- [git rev-list](https://git-scm.com/docs/git-rev-list)
