---
type: adr
id: ARCH-009
title: 'What Force and Keep Take'
domain: architecture
rules: false
files: ['packages/init/src/update/**/*.ts']
paths: ['packages/init/src/update/args*', 'packages/init/src/update/reshaped*', 'packages/init/src/update/reconcile*']
description: 'Which refusals a bare --force, a --force=<path> and a --keep=<path> override, and the refusals no flag overrides.'
---

# What Force and Keep Take

Status: accepted.

## Context

The decision table (ARCH-008) refuses a tool part the user changed. A user who wants the shipped text back runs `--force`; a user who wants to own the part runs `--keep`. A force that is too broad destroys work the user never meant to give up: a list entry they removed, a skill folder they edited, a seed they wrote. Some refusals are not about ownership at all: a JSON value of another type cannot be written below, whoever owns it.

Options:

1. **One `--force` that takes everything.** Simple, and it erases deliberate removals and edited skills.
2. **No force; the user edits by hand.** Safe, and every template change costs a manual merge.
3. **A bare `--force` for tool conflicts only, `--force=<path>` for the rest, `--keep=<path>` to take ownership, and refusals no flag takes.** Chosen.

## Decision

### 1. Reach of each flag

1. A bare `--force` MUST take only tool conflicts. It MUST NOT re-add a removed union entry, re-attach a kept part or take a skill folder.
2. `--force=<path>[,<path>...]` MUST take every refusal on the named paths that a flag can take, including a union entry, a kept part and a skill folder. This includes a kept part that already matches the shipped text.
3. `--keep=<path>[,<path>...]` MUST turn every tool part of the named paths into a `kept` record, per path, until `--force=<path>` takes it back. A path that holds no tool part is an `invalidCall`. A path both kept and forced, a bare `--force` beside `--force=<path>`, or a flag with `--check`, is a usage error.
4. `--force` naming a path update does not ship prints a warning and goes on.

### 2. Refusals no flag takes

1. A seed the user edited MUST never be written, not under any `--force`. The three setup-choice keys of `hancrafted.config.yaml` (`init.integrations`, `init.lintRules`, `verify.gitHooks`) are the one add-only exception.
2. A JSON value of another type above a part, the root included, not an object where update writes below it or not a list where it adds an item, MUST be `conflict reshaped`, naming the file, the pointer and the user's value. A root that is not an object, `null` included, or a file that is not valid JSON MUST be `conflict reshaped` on every tool and seed part the file holds; its union parts are left alone unless `--force=<path>` names the file, so 22 of the 33 parts of `package.json` are refused, and all 33 under `--force=package.json`. Only an edit, or `--keep` on that path, resolves it, and the refusal names the edit first.
3. A per-skill markdown config (`skills/<name>/hancrafted.config.yaml`) is never a part.

## Do's and Don'ts

### Do's

1. **DO** route a new refusal through one of the flags in §1, or list it in §2. (Decision 1)
2. **DO** name the file and the user's value in a refusal no flag takes. (Decision 2)

### Don'ts

1. **DON'T** let a bare `--force` reach a union entry, a kept part or a skill folder. (Decision 1)
2. **DON'T** write a seed the user edited. (Decision 2)
3. **DON'T** write below a JSON value of another type, or into a file that is not valid JSON. (Decision 2)

## Consequences

**Positive:**

1. **Removals stay removed:** a deleted list entry or skill needs the path named to come back.
2. **No crash on reshaped JSON:** a root of `null`, a list, a string or a number, or a file that is not valid JSON, shows the user's value and a way out as `answeredNo`, not as `environmentFailed`.

**Negative:**

1. **More flags:** a user learns three forms.
2. **Reshaped values block:** a type change to a key the tool writes below stops every update until resolved.
3. **`--keep` on a reshaped file holds all of it:** every tool part of the file becomes `kept`, 22 records for `package.json`, and stays kept until `--force=<path>` takes it back, so a later template change to any of them never arrives. Editing the value back costs one line.

**Risks:**

1. **A new kind of refusal bypasses §1.** **Mitigation:** the refusal message is chosen per kind in `update-command.impure.ts`, and review reads every new conflict reason against this ADR.

## Compliance and Enforcement

**Not built yet:** `--force=<path>` for a kept part that already matches. The Story `setup-owns-what-it-wrote` builds it. Until then, such a part stays `kept`.

**Not built yet:** the file `hancrafted.config.yaml`. The Story `one-config` builds it. Until then, the setup choices are `integrations`, `oxlintRules` and `huskyHooks` in `harness.config.json`, and the config of a skill is `markdown-harness.config.yaml`.

1. **Tests:** `args.test.ts`, the `--force`, `--keep`, union, seed and reshaped cases in `update-command-*.test.ts`.
2. **Review:** no rule reads this ADR; a change to a flag's reach is reviewed against §1.

**Exceptions:** raise a separate ADR; human approval required.

## References

- [ARCH-008 Update Ownership Policies and the Decision Table](./ARCH-008-update-ownership-policies-and-decision-table.md)
- [ARCH-010 Update Installed State](./ARCH-010-update-installed-state.md)
- [ARCH-012 Update Apply Order](./ARCH-012-update-apply-order.md)
