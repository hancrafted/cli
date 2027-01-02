---
type: adr
id: ARCH-019
title: 'One Config'
domain: architecture
rules: false
files: ['hancrafted.config.yaml', 'harness.config.json', 'markdown-harness.config.yaml', 'packages/config/**']
paths: ['hancrafted.config.yaml', 'harness.config.json', 'markdown-harness.config.yaml', 'packages/config/**']
description: 'hancrafted.config.yaml is the only config file that a person edits. The package config reads and resolves it, each domain owns its section, and each command receives resolved values.'
---

# One Config

## Context

With several config files, a person has to know which file holds a setting, and each command reads and checks its own file in its own way. A misspelt key is then an error in one command and passes in silence in another. A check that reads nothing because of such a key still looks green.

SA-08 separate-defaults-from-capabilities adds a second demand: a shipped default is a value like any other, so the code must not know which one is ours.

Pattern: one typed configuration, handed to each command. Price: every command depends on one more package, `config`.

## Decision

### 1. One file

1. `hancrafted.config.yaml` MUST be the only config file that a person edits for hancrafted.
2. The user file with the slot profile has the same name and only the section `slots`.

### 2. Who reads and who owns

1. The package `config` MUST find, read, check and resolve it.
2. Each domain MUST own the schema and the defaults of its section, and MUST export both. `config` MUST own those of `nested`, `exitCodes`, `project`, `safety` and `runs`, which belong to no single domain. What their values do stays with the command that uses them.
3. `cli` MUST connect them, and MUST hand each command its resolved section.
4. A command that needs a value of another section, such as `verify` the chosen integrations, MUST get exactly that value by name, and never the whole section.
5. A command that reads files MUST get two functions from `cli`: one matches a path against a pattern, the other gives the resolved section for a file. Their types MUST be in `kernel`, and `config` MUST implement them.

### 3. A broken config

1. An unknown key, a wrong type and broken YAML MUST stop the run before its first effect, as an invalid call, with one line `<file>:<line>:` and the key. The default exit codes apply then. A folder without a slash at its end is such an error, in every key that names folders, and the line MUST name the right spelling.
2. A key MUST enter the schema in the change that makes it work.

### 4. A missing or broken config

1. Three answers MUST NOT depend on the project config: `version`, `--help`, and a hook of an agent harness, which stays silent and ends with 0.
2. A broken user config MUST be named and ignored.
3. When `hancrafted.config.yaml` is missing, no `--config` is given and `harness.config.json` or `markdown-harness.config.yaml` is in the folder, each command that reads the config MUST end as `invalidCall` and MUST name the old file and the way out: `hancrafted init`. With both an old file and the new one, only the new one counts.
4. `init` MUST NOT be refused for an old file. It MUST write the new config then, also when `.hancrafted/manifest.json` exists.
5. Points 3 and 4 are temporary. Release 1.0.0 MUST remove them, and hancrafted does not know the old names any more.

### 5. `--root` and `--config`

1. Every command MUST accept `--root` and `--config`. Only `markdown query` MUST refuse `--root`, because it reads no documents. `init` and `update` are an exception: they MUST accept a `--config` only when it names `hancrafted.config.yaml` of the project, because the git hooks and CI read only that file.
2. `--root` without `--config` MUST be refused as an invalid call, and the message MUST name `--config`. `--config` alone stays allowed.
3. A config named by `--config` MUST be used alone, with its `extends`, and that run MUST NOT write a pass stamp.
4. `init` MUST accept a `--config` that does not exist yet when it names `hancrafted.config.yaml` of the folder that it sets up, and MUST create it there. The folder MUST exist. Every other missing config MUST be refused, also for `update` and `init render`. When the folder of `--root` is missing, the message MUST name the folder and not the config; only `markdown` answers a missing folder in its own words.

### 6. Defaults

1. A shipped default MUST be a value of the same schema as a project's value.
2. No code MAY treat a shipped plan, step, profile or field name differently from one of the project.

### 7. Integrations and the plan before a push

1. `verify.gitHooks` MUST name the plan of each hook.
2. Every integration that the project chose and that has a check MUST have a step in the plan that `pre-push` names, also when the project defined that plan. Without a `pre-push` hook, this holds for the plan `push`.
3. Otherwise the config MUST be refused, with a message that names the integration first and then the plan.

### 8. Hooks

1. A hook MUST run the plan that the map names.
2. The hook file MUST NOT change with the map: it calls `verify commit --from-hook` or `verify push --from-hook`, and with `--from-hook` `verify` looks up the plan.
3. The plan of `pre-push` writes and reads the pass stamp, whatever its name is.

### 9. Parents

1. A parent config MUST be resolved once for each run, also when several configs extend it.

## Do's and Don'ts

### Do's

1. **DO** add a key to the schema of the domain that uses it, or of `config` for the sections that it owns. (Decision 2)
2. **DO** change a shipped plan, step or profile through the same key that a project uses. (Decision 6)
3. **DO** hand a command one named value when it needs something from another section. (Decision 2)
4. **DO** name the config with `--config` whenever you name a folder with `--root`. (Decision 5)

### Don'ts

1. **DON'T** read the config file in a domain. (Decision 2)
2. **DON'T** add a key that no code reads yet. (Decision 3)
3. **DON'T** ask in code whether a plan is a shipped one. (Decision 6)

## Consequences

**Positive:**

1. **One place to look:** every setting of a project is in one file.
2. **No silent typo:** a misspelt key stops the run and names its line.

**Negative:**

1. **One more package** below every command.
2. **A mistake in one section stops every command,** also those that do not read that section.

**Risks:**

1. **The settings of an old file are forgotten.** `init` writes the new file with defaults and does not copy them. **Mitigation:** the refusal says to move them (§4).
2. **A lax config on the command line approves a push.** **Mitigation:** a run with `--config` writes no pass stamp (§5).

## Compliance and Enforcement

**Not built yet:** plans of the project, parents, and settings for each file. The Story `own-defaults` builds §6 and §7, so that a plan of the project counts too. Until then, `verify.gitHooks` names only shipped plans. The Story `nested-config` builds `extends` and with it §9. Until then, no config has a parent. Of the two functions of §2.5, the Story `path-patterns` builds the one for paths and the Story `nested-config` the one for the config of a file. Until then, a command gets one resolved section for all files.

1. **Acceptance suites:** the groups `exit-codes` and `any-folder-any-config` hold the answers of `cli`. The groups `one-config`, `own-defaults` and `nested-config` state the wanted answers, and a gap test marks each one that is still open.
2. **Review:** no command reads the config by itself, no code names a shipped default, and no key comes before the code that reads it.

**Exceptions:** raise a separate ADR; human approval required.

## References

- [ARCH-001 One Binary, One Command Contract](./ARCH-001-one-binary-one-command-contract.md) — the outcomes and their exit codes.
- [ARCH-003 Workspace Package Graph](./ARCH-003-workspace-package-graph.md) — who may import `config`.
- [ARCH-020 Nested Config](./ARCH-020-nested-config.md)
- [ARCH-021 Path Patterns](./ARCH-021-path-patterns.md)
- [What a verify run proves](../../packages/verify/docs/decision-records/0001-what-a-verify-run-proves.md) — the pass stamp.
- [The contract of the new project config](../../docs/reports/refactoring-config-contract.md) — every key with its type and default.
