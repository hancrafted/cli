---
type: adr
id: ARCH-022
title: 'Agent Permissions'
domain: architecture
rules: false
files: ['packages/host/src/lib/agent-harness/**', 'packages/host/src/lib/isolation/**', 'packages/evals/**']
paths: ['packages/host/src/lib/agent-harness/**', 'packages/host/src/lib/isolation/**', 'packages/evals/evals/harness/**', 'packages/evals/src/**']
description: 'An agent or a judge gets only the variables and the shell commands that its run names, a run without a limit for the shell is refused, and a weaker config needs an approval.'
---

# Agent Permissions

## Context

PV-08 safety-layers asks that a run gets only the permissions that it needs, and that only a person can change that. An agent reads text from outside. A sentence in that text can make it run a command, and a variable that it can read can leave the machine with an answer.

A process inherits the whole environment of the shell that starts it, and a permission for `bash` allows almost any command. So both limits have to be set on purpose, before the agent starts.

Pattern: least privilege. Price: an agent that needs one more variable stops until somebody names it.

## Decision

### 1. Variables

1. A process that runs an agent or a judge MUST get only the variables that its suite names, and those that its agent harness needs to start.
2. A suite names its variables in `variables`, beside `agent` in the config of the provider: the names only, never a value. A judge gets the variables that stand beside the judge.
3. A named variable that is not set MUST stop the run as `invalidCall` before the agent starts, and MUST be named.

### 2. Shell

1. An agent MUST get no general right to a shell unless its case names one.
2. A case names its commands in `shellCommands` of its `metadata`. Such an entry allows the command with any arguments after it.
3. A shell counts as limited when permission rules name the allowed commands, or when a sandbox keeps every write inside the workspace. A bare permission for `bash` is not a limit.

### 3. An agent harness without limits

1. A run whose agent harness cannot limit the shell MUST be refused as `invalidCall` before the agent starts. This also holds for an agent harness whose only limit is its sandbox, such as Codex and Antigravity, when `safety.sandbox` is `false`.
2. Only `safety.allowUnlimitedShell` in the config MAY permit it, by the name of the agent harness. There is no option on the command line.
3. When a run uses this permission, its record MUST name it among the safety layers that were off.

### 4. Safety layers

1. The layers in `safety` MUST be on in a new project.
2. An agent MAY change the config. While `safety.protectConfig` is on, `hancrafted verify` MUST compare the config with the one on the target branch before the first step of each plan with `changes: since-base`, and MUST refuse a weakening that has no approval.
3. These changes are a weakening:
   - a looser key of `safety`, also `protectConfig: false`
   - an entry removed from `init.integrations`, `init.lintRules`, `adr.packs` or `verify.gitHooks`
   - a step that is removed from a plan, becomes advisory or gets another command, and a plan without its `preflight`
   - a lower `minScorePercent` or a higher `testBudgetMilliseconds`
   - fewer files to check: a longer `project.documentFiles` or `nested.excludeFolders`
   - another exit code for an outcome that is a failure
4. A changed document rule or import zone MUST be named and MUST NOT be refused.
5. An approval MUST name the config file, its `sha256` and a link to the place where a person approved it. It holds for that text of the file only.
6. When `protectConfig` is `false` on the target branch, nothing is compared, and point 7 does not apply.
7. During an eval, an agent MAY change the config in its workspace. When it changed a config, a nested config or a hook of the repository itself, the run MUST restore the file, keep the changed version in its results folder, name the file and end as `answeredNo`.

### 5. Regrade

1. A regrade MUST NOT need the opt-in variable unless a real judge runs, and its output MUST name the judge.

## Do's and Don'ts

### Do's

1. **DO** name each variable that an agent needs in its suite. (Decision 1)
2. **DO** name the commands that a case allows, one by one. (Decision 2)
3. **DO** ask a person for an approval before you merge a weaker config. (Decision 4)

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
3. **Each later edit needs a new approval,** because an approval holds for one text of the config.

**Risks:**

1. **An allowed command starts another one.** A script that a case allows can do what its author wrote into it. **Mitigation:** the sandbox stays on where the agent harness has one.
2. **An agent writes the approval itself,** or switches the comparison off on its own machine. **Mitigation:** CI compares too, and the approval stands in the diff that a person reviews.

## Compliance and Enforcement

**Not built yet:** the limits of §1 to §3 for runs of evals, and the section `safety`. The Story `agent-permissions` builds them, and with them the whole of §4. Until then, an agent in an eval gets the variables of the shell except a few that `host` drops, Copilot may run any `bash` command there, and nothing in hancrafted compares the config or keeps an agent from editing the config or a hook of the repository. An isolated run already limits the variables. The Story `eval-evidence` builds §5. Until then, a regrade needs the opt-in variable when the config names a real agent, and its output does not name the judge.

1. **Acceptance suites:** the group `agent-permissions` of `evals` and of `verify` (§1 to §4), and the cases of `evals` about a regrade (§5), state the wanted answers as gap tests.
2. **Review:** the variables and commands that a suite names, and each name in `safety.allowUnlimitedShell`.

**Exceptions:** raise a separate ADR; human approval required.

## References

- [ARCH-001 One Binary, One Command Contract](./ARCH-001-one-binary-one-command-contract.md) — the outcome `invalidCall`.
- [ARCH-019 One Config](./ARCH-019-one-config.md)
- [ARCH-023 Run Records](./ARCH-023-run-records.md)
- [Which agents run isolated, and with which protection](../../docs/decision-records/0003-which-agents-run-isolated.md)
- [Product Vision](../../docs/vision/product.md) — PV-08 safety-layers.
