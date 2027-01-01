---
type: adr
id: ARCH-020
title: 'Nested Config'
domain: architecture
rules: false
files: ['**/hancrafted.config.yaml', 'packages/config/**']
paths: ['**/hancrafted.config.yaml', 'packages/config/**']
description: 'The nearest hancrafted.config.yaml above a file governs it alone, a nested config inherits only through extends, and the root decides which keys a nested config may set.'
---

# Nested Config

## Context

A large repository has folders with conventions of their own. One config at the root then grows with every folder, and a folder that travels to another repository leaves its rules behind.

A config in a folder brings two questions: which config counts for a file, and what it takes over from the ones above. When both are answered in one step, nobody can say afterwards why a rule applied. So they are two steps here.

Pattern: discover, then resolve. Price: a nested config without `extends` has no rule from the root, which is easy to miss, so `markdown audit` lists such configs.

## Decision

### 1. Discover

1. The nearest config above a file governs it, alone. The topmost config is the root.
2. `nested.folders` and `nested.excludeFolders` of the root say where nested configs count.
3. A config that git ignores or that is excluded MUST NOT be read.
4. `markdown audit` MUST list the configs that count (`nestedConfigs`), those in `nested.excludeFolders` (`excludedConfigs`), those outside `nested.folders` (`outsideConfigs`) and those that count but have no `extends` (`withoutExtends`). For each config that counts, it MUST count the files of each rule, as it does for the root.

### 2. Resolve

1. A config without `extends` MUST inherit no nestable key.
2. With it, the nearest single value wins, maps merge by key, `rules` are joined with the nearest first, and other lists are replaced.

### 3. Inherited paths

1. An inherited path MUST keep its meaning from the file that declares it, and MUST reach only files inside the folder of the nested config.

### 4. Open and closed keys

1. Only `markdown.frontmatter`, `markdown.bodyStructure`, `markdown.indexes`, `evals.suiteFolders` and `evals.sharedFolder` are open by default.
2. The root MAY also open `markdown.fieldRoles` and `verify.testBudgetMilliseconds`. No other key MAY be opened.
3. A nested config that sets a closed key MUST be refused.

### 5. All configs first

1. All configs MUST be resolved before the first file is checked.
2. A cycle, a missing parent and a parent that is a URL MUST be refused.

### 6. In a git hook

1. A git hook checks a commit in a temporary worktree. There, a parent inside the repository MUST come from that commit, and a parent outside it MUST be resolved from the checkout.

## Do's and Don'ts

### Do's

1. **DO** write `extends` into a nested config that should keep the rules of the root. (Decision 2)
2. **DO** run `markdown audit` after you add a nested config, and read `withoutExtends`. (Decisions 1 and 2)
3. **DO** open a key in `nested.allowedKeys` of the root before a nested config sets it. (Decision 4)

### Don'ts

1. **DON'T** expect a file to be checked by two configs. (Decision 1)
2. **DON'T** put a key that describes the whole project into a nested config. (Decision 4)
3. **DON'T** start to check files while a config is still unresolved. (Decision 5)

## Consequences

**Positive:**

1. **One answer for each file:** exactly one config governs it.
2. **Folders can travel:** a folder brings its own rules.
3. **Strict checks stay strict:** a folder cannot loosen a key that the root keeps closed.

**Negative:**

1. **No rule without `extends`:** a folder loses every rule of the root when its config leaves the key out.
2. **Every run reads all configs first,** also a run over one file.

**Risks:**

1. **A config in test data is found as a nested one.** **Mitigation:** `nested.excludeFolders` leaves such folders out, and `markdown audit` lists what was found and what was left out (§1).

## Compliance and Enforcement

**Not built yet:** the search for nested configs, the four lists of `markdown audit`, `extends` and the section `nested`. The Story `nested-config` builds them. Until then, one config at the root governs all files, and `markdown check --each` runs once for each subfolder that has a config of its own.

1. **Acceptance suite** of `cli`, group `nested-config`: the wanted answers as gap tests.
2. **Review:** that no list of keys outside the package `config` decides what a nested config may set.

**Exceptions:** raise a separate ADR; human approval required.

## References

- [ARCH-019 One Config](./ARCH-019-one-config.md)
- [ARCH-021 Path Patterns](./ARCH-021-path-patterns.md)
- [HADR-004 ADR Rules Files](./HADR-004-adr-rules-files.md) — why no config holds an exemption from an ADR.
- [What a verify run proves](../../packages/verify/docs/decision-records/0001-what-a-verify-run-proves.md) — the temporary worktree of a hook.
