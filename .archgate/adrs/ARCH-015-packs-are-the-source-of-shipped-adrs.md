---
type: adr
id: ARCH-015
title: 'Packs Are the Source of Shipped ADRs'
domain: architecture
rules: true
files: ['packages/adr/packs/**', '.archgate/adrs/*.md']
paths: ['packages/adr/packs/**', '.archgate/adrs/*.md']
description: 'A shipped ADR, its rule and its test live in packages/adr/packs, adr sync reads every input before it writes the copy in .archgate/adrs, and an ADR of this repository never uses a domain of a pack.'
---

# Packs Are the Source of Shipped ADRs

## Context

Some ADRs here ship to other projects, and this repository also follows them itself. So each of them exists twice, and one of the two must be the source.

Options:

1. **The repository is the source and a script collects the packs.** An ADR that is meant for this repository only can then ship by accident.
2. **One copy and a link to it.** No drift, but this repository would not test the way in which other projects get the ADRs.
3. **The pack is the source and this repository syncs it.** The repository is its own first user. Chosen.

## Decision

### 1. The pack is the source

1. The source of a shipped ADR, of its rule and of its test MUST be in `packages/adr/packs/`.
2. The copies in `.archgate/adrs/` MUST be written by `adr sync` and committed. They MUST NOT be edited by hand.

### 2. ADRs of this repository stay apart (📜 Rule: `pack-domains`)

1. An ADR of this repository MUST NOT be in a pack or in the `history` of `packs.json`.
2. It MUST use a domain that no pack uses. `GEN` in `history` is the former domain of two shipped ADRs.

### 3. A pack that is not ready

1. A pack that is not ready MUST carry `"unreleased": true`, and its ADRs MUST NOT be in `history`.
2. To release it, remove the mark and add its ADRs to `history` in the same change.

### 4. Read first, then write

1. `adr sync` MUST read every input before it writes. An unreadable input MUST stop it.
2. `adr sync` MUST replace an edited shipped ADR and name each one.
3. When a pack leaves the config, `adr sync` MUST delete its ADRs. It MUST name each one that was edited, and MUST say that git has its text.
4. When the last commit does not have the text of such an edited ADR or rule file, `adr sync` MUST change nothing, MUST name each such file and the way out, and MUST end as `invalidCall`. This also holds for a file that was never committed.

### 5. Code rules that nothing checks

1. `adr sync --check` MUST end as `answeredNo` when nothing checks a code rule of a chosen pack, because the config of oxlint does not switch it on or there is none. It MUST name each such rule and the entries that switch it on.
2. `adr sync` without `--check` and `hancrafted update` MUST name these rules in a note and go on. `hancrafted init` MUST do the same, also when a project takes `archgate` without `oxlint`.

## Do's and Don'ts

### Do's

1. **DO** edit the file in `packages/adr/packs/adrs/` and run `node packages/cli/src/main.ts adr sync`. (Decision 1)
2. **DO** give a decision about this repository the domain `ARCH` or `MD`. (Decision 2, 📜 Rule: `pack-domains`)
3. **DO** commit the pack and the synced copy together. (Decision 1)
4. **DO** move an edit that `adr sync` names into the pack, or into an ADR of your own. (Decision 4)
5. **DO** commit an edited ADR before you drop its pack. (Decision 4)

### Don'ts

1. **DON'T** edit a synced copy. (Decision 1)
2. **DON'T** add an ADR of this repository to `history`: `adr sync` deletes a file with that name in other projects. (Decision 2)

## Consequences

**Positive:**

1. **One place to edit.**
2. **Tested here first:** each change of a pack applies to this repository before it ships.
3. **No half sync:** a broken config changes no file.

**Negative:**

1. **Each change appears twice in a diff.**
2. **An edit of a copy is lost,** and only the version history holds it. When the pack stays, `adr sync` replaces the copy also when nobody committed the edit.
3. **`adr sync --check` needs oxlint:** a project that takes the ADRs without it cannot pass this check.

**Risks:**

1. **A wrong entry in `history` deletes a file in other projects.** **Mitigation:** the rule `pack-domains` and the tests of the catalog refuse it.

## Compliance and Enforcement

**Not built yet:** the word about git in §4.3, §4.4 and §5.1. The Story `setup-owns-what-it-wrote` builds them. Until then, `adr sync` says of an edited ADR of a dropped pack only that its text differed, and deletes it also when nobody committed it, and `adr sync --check` passes with a note about the code rules.

**Not built yet:** the note of `init` for `archgate` without `oxlint` in §5.2. The Story `setup-says-what-it-does` builds it. Until then, `init` says nothing about the code rules there.

1. **`adr sync --check`** is a step of the gate and fails when a copy differs from its pack.
2. **Rule** `pack-domains` (archgate, error): the ADRs in `.archgate/adrs/` against `packs.json`.
3. **vitest:** the catalog refuses an unreleased ADR in `history`.
4. **Acceptance suite** of `adr`: an input that cannot be read, a pack without a recorded choice and a replaced edit (Decision 4). The group `setup-owns-what-it-wrote` states the answers for an edited ADR of a dropped pack and for a code rule that nothing checks (§5.1) as gap tests.
5. **Acceptance suite** of `init`: the group `setup-says-what-it-does` states the note for `archgate` without `oxlint` (§5.2) as gap tests.

**Exceptions:** raise a separate ADR; human approval required.

## References

- [ARCH-014 This Repository Gates Itself](./ARCH-014-this-repository-gates-itself.md)
- [HADR-002 ADR Layout and Frontmatter](./HADR-002-adr-layout-and-frontmatter.md)
- [HDOC-003 Decision Records](./HDOC-003-decision-records.md)
