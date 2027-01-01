---
type: adr
id: ARCH-022
title: 'Agent Permissions'
domain: architecture
rules: false
files: ['packages/host/src/lib/agent-harness/**', 'packages/host/src/lib/isolation/**', 'packages/eval/**', 'packages/evals/**']
paths: ['packages/host/src/lib/agent-harness/**', 'packages/host/src/lib/isolation/**', 'packages/eval/evals/harness/**', 'packages/evals/src/**']
description: 'An agent or a judge gets only the variables and the shell commands that its run names, a run without a limit for the shell is refused, and no agent can change a key of safety.'
---

# Agent Permissions

## Context

PV-08 safety-layers asks that a run gets only the permissions that it needs, and that only a person can change that. An agent reads text from outside. A sentence in that text can make it run a command, and a variable that it can read can leave the machine with an answer.

A process inherits the whole environment of the shell that starts it, and a permission for `bash` allows almost any command. So both limits have to be set on purpose, before the agent starts.

Pattern: least privilege. Price: an agent that needs one more variable stops until somebody names it.

## Decision

### 1. Variables

1. A process that runs an agent or a judge MUST get only the variables that its suite names, and those that its agent harness needs to start.
2. A missing one MUST stop the run and be named.

### 2. Shell

1. An agent MUST get no general right to a shell unless its case names one.
2. A shell counts as limited when permission rules name the allowed commands, or when a sandbox keeps every write inside the workspace. A bare permission for `bash` is not a limit.

### 3. An agent harness without limits

1. A run whose agent harness cannot limit the shell MUST be refused as `invalidCall` before the agent starts.
2. Only `safety.allowUnlimitedShell` in the config MAY permit it, by the name of the agent harness. There is no option on the command line.
3. The record of the run MUST name the permission.

### 4. Safety layers

1. The layers in `safety` MUST be on in a new project.
2. An agent MUST NOT be able to edit the config, a nested config or a hook while `safety.protectConfig` is on.
3. An agent MUST NOT be able to change a key of `safety` at all, also when that layer is off.

### 5. Regrade

1. A regrade MUST NOT need the opt-in variable unless a real judge runs, and its output MUST name the judge.

## Do's and Don'ts

### Do's

1. **DO** name each variable that an agent needs in its suite. (Decision 1)
2. **DO** name the commands that a case allows, one by one. (Decision 2)
3. **DO** leave every change of `safety` to a person. (Decision 4)

### Don'ts

1. **DON'T** hand the whole environment of the shell to an agent or a judge. (Decision 1)
2. **DON'T** count a bare permission for `bash` as a limit. (Decision 2)
3. **DON'T** add an option to the command line that lifts a limit. (Decision 3)

## Consequences

**Positive:**

1. **A small loss at worst:** an agent can leak only the variables that somebody named for it.
2. **A visible exception:** the config and the record of the run name each agent harness that runs without a limit.

**Negative:**

1. **More stops at first:** a suite that forgot a variable does not start.
2. **Some agent harnesses cannot run** until a person permits them.

**Risks:**

1. **An allowed command starts another one.** A script that a case allows can do what its author wrote into it. **Mitigation:** the sandbox stays on where the agent harness has one.

## Compliance and Enforcement

**Not built yet:** the limits of §1 to §3 for runs of evals, and the section `safety`. The Story `agent-permissions` builds them. Until then, an agent in an eval gets the variables of the shell except a few that `host` drops, Copilot may run any `bash` command there, and nothing in hancrafted keeps an agent from editing the config or a hook. An isolated run already limits the variables. The Story `eval-evidence` builds §5. Until then, a regrade needs the opt-in variable when the config names a real agent, and its output does not name the judge.

1. **Acceptance suite** of the evals command: the cases about a regrade (§5) as gap tests.
2. **Review:** the variables and commands that a suite names, and each name in `safety.allowUnlimitedShell`.

**Exceptions:** raise a separate ADR; human approval required.

## References

- [ARCH-001 One Binary, One Command Contract](./ARCH-001-one-binary-one-command-contract.md) — the outcome `invalidCall`.
- [ARCH-019 One Config](./ARCH-019-one-config.md)
- [ARCH-023 Run Records](./ARCH-023-run-records.md)
- [Which agents run isolated, and with which protection](../../docs/decision-records/0003-which-agents-run-isolated.md)
- [Product Vision](../../docs/vision/product.md) — PV-08 safety-layers.
