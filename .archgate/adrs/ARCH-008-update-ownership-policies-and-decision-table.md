---
type: adr
id: ARCH-008
title: 'Update Ownership Policies and the Decision Table'
domain: architecture
rules: true
files: ['packages/init/src/update/**/*.ts']
paths: ['packages/init/src/update/decide*', 'packages/init/src/update/reconcile*', 'packages/init/src/update/part.types.ts', 'packages/init/src/apply/conflicts*']
description: 'Every part update ships has one of three ownership policies, and one pure table decides what update and init may do with it.'
---

# Update Ownership Policies and the Decision Table

Status: accepted.

## Context

A repo made by `init` mixes text the tool owns (a CI workflow), text the user owns from the start (`tsconfig.json`), and lists both add to (`.gitignore`). Update has to treat each the way its owner expects, and init's conflict judge on an existing repo asks the same question. Two answers to one question drift.

Options:

1. **A flag per file.** Every new template picks its own semantics, and no one sees the whole.
2. **Ownership by file only.** A tool block inside a user file (`AGENTS.md`) cannot be owned.
3. **Ownership per part, three policies, one pure table that init and update share.** Chosen.

## Decision

### 1. The vocabulary (📜 Rule: `decide-vocabulary-matches-adr`)

1. The policies MUST be exactly: `tool`, `seed`, `union`. `tool` is replaced while the tool wrote the current text; `seed` is created when absent and the user's after; `union` is add-only.
2. The decisions MUST be exactly: `none`, `create`, `replace`, `delete`, `conflict`, `offer`, `leave`.
3. The conflict reasons MUST be exactly: `edited`, `deleted`, `unknown`, `reshaped`.
4. The provenances MUST be exactly: `ours`, `theirs`, `unknown`, `absent`. Ours: the current digest is the recorded one; unknown: no record.

### 2. The table

1. `decide` MUST be pure and total. Without `--force`, and with it:

   | policy | current | decision | `--force` |
   | --- | --- | --- | --- |
   | kept | equals shipped | none; stays `kept` | `=<path>` makes its record `tool` |
   | any | equals shipped | none; record adopted | none |
   | tool | absent, no record | create | create |
   | tool | absent, recorded | conflict `deleted` | create |
   | tool | ours | replace | replace |
   | tool | theirs, unknown | conflict `edited`, `unknown` | replace |
   | seed | absent, no record | create | create |
   | seed | absent, recorded | leave | leave |
   | seed | ours | offer | replace |
   | seed | theirs, unknown | leave | leave |
   | union | present | leave | leave |
   | union | absent, no record | create | create |
   | union | absent, recorded | leave, `kept removed` | `=<path>` creates |
   | kept | any | leave | `=<path>` re-attaches |
   | retired tool | absent | none | none |
   | retired tool | ours | delete | delete |
   | retired tool | theirs, unknown | conflict | delete |
   | retired seed, union | any | leave; record dropped | leave |

2. A record `adr sync` owns is not retired. `adr sync` owns a record in a repo that tracks `packages/adr/packs/packs.json`, a path reserved for the pack sources (`holdsPackSources`). There it owns every record it may write or delete under any `adr.packs`: the files, seeds, `.claude/rules` links and domains of every pack, the links of unscoped pack ADRs, and the retired pack ADR files and links on disk. Update drops these records with no decision, and init writes none of them, whatever `init.integrations` selects. In any other repo update and init write the selected packs as before.

## Do's and Don'ts

### Do's

1. **DO** change a list in §1 and `part.types.ts` or `decide.types.ts` in one commit. (Decision 1, 📜 Rule: `decide-vocabulary-matches-adr`)
2. **DO** add a test to `decide.test.ts` for every table row you add or change. (Decision 2)
3. **DO** judge init's conflicts through `decide`. (Decision 2)

### Don'ts

1. **DON'T** add a policy for one file; give the part one of the three. (Decision 1)
2. **DON'T** branch on a file name inside `decide`. (Decision 2)

## Consequences

**Positive:**

1. **One answer:** init on an existing repo and update agree on what the tool may write.
2. **User edits survive:** a refusal needs no flag, and a force is explicit.

**Negative:**

1. **A conflict blocks the run:** a deliberate edit to a tool part needs `--keep` (ARCH-009).
2. **Union cannot shrink:** an entry the tool stops shipping stays in the user's list.

**Risks:**

1. **The table and `decide` drift.** **Mitigation:** the rule checks the vocabulary; `decide.test.ts` holds a test per row. The rule cannot read a row's meaning, so a changed cell is caught only by that test and review.

## Compliance and Enforcement

**Not built yet:** the first row of the table. The Story `setup-owns-what-it-wrote` builds it. Until then, a part that equals the shipped text stays `kept`, also with `--force=<path>`.

**Not built yet:** `init` and `update` do not use `hancrafted.config.yaml`. The Story `one-config` builds this. Until then, they write and read `adrPacks` and `integrations` in `harness.config.json`, and only `adr` uses `adr.packs`.

1. **Rule** `decide-vocabulary-matches-adr` (archgate, error): the policies in `part.types.ts`, the decisions, conflict reasons and provenances in `decide.types.ts`, against §1.
2. **Tests:** `decide.test.ts`, `reconcile` through `update-command-*.test.ts`, `conflicts.test.ts`.
3. **Review:** every change to the table.

**Exceptions:** raise a separate ADR; human approval required.

## References

- [ARCH-006 The Update Manifest](./ARCH-006-update-manifest.md)
- [ARCH-009 What Force and Keep Take](./ARCH-009-what-force-and-keep-take.md)
- [ARCH-010 Update Installed State](./ARCH-010-update-installed-state.md)
- [ARCH-012 Update Apply Order](./ARCH-012-update-apply-order.md)
