---
type: adr
id: ARCH-023
title: 'Run Records'
domain: architecture
rules: false
files: ['packages/*/src/command/**', 'packages/cli/src/**']
paths: ['packages/*/src/command/**', 'packages/cli/src/**']
description: 'Every command that checks, changes or evaluates writes one record on this machine, started before the first effect, without prompts, replies or the values of variables.'
---

# Run Records

## Context

PV-03 observe-every-run asks that each run can be measured, and PV-08 safety-layers asks that a run records which layers were off. A record that is written only at the end is missing for the runs that matter most, the ones that broke off in the middle.

A record can also hold too much. Prompts, replies and the values of variables can be private, so they have no place in it.

Pattern: audit log on the machine. Price: records of two machines come together only by an export.

Recording is one of the things that PV-09 ship-a-default does not make optional.

## Decision

### 1. Which commands write one

1. Every command that checks, changes or evaluates MUST write one record for each time that a person or a tool starts it: `verify`, `init`, `update`, `evals`, `adr check`, `adr sync`, `markdown check` and `markdown index`.
2. A question writes none: `markdown query`, `markdown assess`, `markdown audit`, `adr packs list`, `init render`, `slot`, `version`, `--help` and every run with `--dry-run`.
3. A run with `--check` writes one, because it judges. `eject` and `evals export` write one too.
4. The steps of a plan stand in the record of `verify` and get none of their own.

### 2. What a record holds

1. A record MUST hold the version, the command, the outcome, the duration and the safety layers that were off, and for an eval the tokens or `not available`.
2. It MUST NOT hold a prompt, a reply, a variable's value or a path outside the repository.

### 3. The start

1. The start of the record MUST be written before the first effect.
2. When that fails, the run MUST end as `environmentFailed`, with nothing changed.

### 4. The end

1. When the end of the record cannot be written after the work, the run MUST end as `environmentFailed`, and MUST say what changed and whether it is safe to run it again. The started record stays.
2. A run that already ended as `answeredNo` or `invalidCall` MUST keep that outcome and name both problems.

### 5. Where records stay

1. Records MUST stay in `runs.folder`.
2. The command that writes the first record MUST put a `.gitignore` with `*` into that folder, so the `.gitignore` of the project stays as it is.
3. A hook that works in a temporary worktree MUST write its record into the checkout that started it.

### 6. How long and where to

1. The newest `runs.keep` records stay, 1000 by default.
2. One command MUST export them.
3. Nothing MAY send a record anywhere by itself.

### 7. Runs that change nothing

1. A record is no change of the project: a run that promises to change nothing MAY still write one.

## Do's and Don'ts

### Do's

1. **DO** write the start of the record before a command changes a file, starts a tool or uses the network. (Decision 3)
2. **DO** write `not available` when an agent harness reports no tokens. (Decision 2)
3. **DO** set `runs.folder` to another place when the default folder cannot be written. (Decision 5)

### Don'ts

1. **DON'T** put a prompt, a reply or the value of a variable into a record. (Decision 2)
2. **DON'T** write a record for a question. (Decision 1)
3. **DON'T** go on without a record when its start cannot be written. (Decision 3)

## Consequences

**Positive:**

1. **Runs that broke off are visible,** because their record was started and never ended.
2. **Nothing private by accident:** a record can be shown without a search for secrets.

**Negative:**

1. **A folder that cannot be written stops the work,** also a check that changes nothing.
2. **Two machines have two histories** until a person exports them.

**Risks:**

1. **A run did its work and ends as failed,** because only the record failed. **Mitigation:** the message says what changed and whether it is safe to run it again (§4).

## Compliance and Enforcement

**Not built yet:** the records, the section `runs` and the command that exports them. The Story `run-records` builds them and proposes the name of that command together with its cases. Until then, no command writes a run record. The Story `agent-permissions` comes later and adds the safety layers that were off. An eval keeps its own results in the folder `results/` of its suite.

1. **Review:** what a new field of the record could reveal, and whether a new command checks, changes or evaluates.

**Exceptions:** raise a separate ADR; human approval required.

## References

- [ARCH-001 One Binary, One Command Contract](./ARCH-001-one-binary-one-command-contract.md) — the outcomes.
- [ARCH-019 One Config](./ARCH-019-one-config.md)
- [ARCH-022 Agent Permissions](./ARCH-022-agent-permissions.md)
- [Where state lives](../../docs/decision-records/0004-where-state-lives.md)
- [Product Vision](../../docs/vision/product.md) — PV-03 observe-every-run and PV-09 ship-a-default.
