---
title: What the first Acceptance suites hold and leave open
description: The bugs found while nine Acceptance suites recorded today's behaviour, the behaviour that no suite covers, and the points that the Maintainer decides. Open it before you change a locked test or write a test for a gap.
type: report
date: 2026-12-30
---

# What the first Acceptance suites hold and leave open

Nine Acceptance suites record what users of this repository can rely on before the refactoring that [ticket 98](https://github.com/hancrafted/cli/issues/98) plans. Each suite had one author and one independent reviewer. Both broke the source on purpose and checked that a test turned red. A bug is not recorded as correct, and a behaviour that the plan changes is left open.

## Result

| Suite | Main content |
| --- | --- |
| `packages/adr/` | sync, packs, check |
| `packages/cli/` | choice of a command, help, arguments, exit codes |
| `packages/eval/` | offline runs with stand-ins, report, judge, export |
| `packages/host/` | the same cases for the real and the memory adapters, agents, isolation |
| `packages/init/` | setup and update, with the files of a user unchanged |
| `packages/markdown/` | 169 conformance cases and each subcommand |
| `packages/slots/` | real processes that share one pool |
| `packages/verify/` | plans, hooks, pass stamp, failures that must count |
| `tooling/` | boundaries, documents, agent guide, release files, acceptance lock |

The first version of every suite was too loose. The reviewers' breaks showed 55 gaps that had to be closed, for example that a refactoring of `update` could delete a user's edited file without a red test.

## Bugs in today's code

No test records these as correct.

| Part | Bug |
| --- | --- |
| adr | When `harness.config.json` cannot be read, `adr sync` exits with 0 and deletes an installed optional pack. With `--pack` it replaces the whole file. |
| adr | When `.archgate/config.json` cannot be read, `adr sync` exits with 0 and overwrites the domains and the settings of the project. |
| adr | The help says that `adr check --base` judges only changed files. The real archgate 0.62.0 also reports a violation in an unchanged file. |
| verify | When a commit renames a code file into a documents folder, the pre-commit hook leaves out the type check and the tests. |
| verify | A check that is skipped and a test report that is missing count as passed. |
| eval | A case whose fixture folder is missing runs in an empty workspace and can pass. |
| eval | The warning about uncommitted edits looks at the name of the suite and not at the skill that the provider names. |
| init | `init` can miss Ctrl+C during its last command and exit with 0 or 3 instead of 130. |
| slots | A minimum above the capacity gets a smaller lease, against ARCH-005 machine-wide-slot-pool. |
| host | The memory adapters differ from the real ones in 17 cases. A path through a linked folder is not found, and a write onto a folder replaces it with a file. |
| host | The assets of a source tree list files outside their root for the path `../`. |
| markdown | A rule for a dot folder checks no file and passes, and an approval dated 31 February passes. |
| cli | `markdown -h` exits with 2, and `-h` of every other command exits with 0. |

## Decisions for the Maintainer

1. Should `version` and `--help` still work when the project config is broken? They do today, and no test records it.
2. Which exit code has a call without a command? Today it is 0, and a test records it. The table of [ticket 70](https://github.com/hancrafted/cli/issues/70) allows 2.
3. Does the slot pool refuse a minimum above the capacity, or does ARCH-005 machine-wide-slot-pool change?
4. Does `verify mutation` stay green when fallow itself fails? The documents say so, and a test records it.
5. Does `init render` stay? Its only known reader is the skill `harness-update`.
6. Is a package without a boundary refused, or may it wait for its boundary?

## What no suite covers

- **Linux and Windows:** the authors ran the suites on macOS. CI runs them on Linux.
- **The macOS sandbox:** CI skips the tests that need it.
- **The compiled binary:** the variable `ACCEPTANCE_BINARY` runs a suite against it, but no gate step sets the variable.
- **Real agents and the real archgate:** the suites use stand-ins. The gate runs the real archgate on this repository.
- **The questions of `init` and `slot init` in a terminal.**
- **The cleanup after a merge:** an agent does it from a skill, so only an eval can show that it leaves other work alone.
- **The source of the generated texts of `init`:** the case `render/success/renders` states each generated text once, and the other cases compare with it. The step `parity-init` holds only a part of these texts, because its allowed differences accept any text of a file they name.

## Expected approvals

These planned changes turn locked tests red on purpose. Each needs one approval.

| Change | What it touches |
| --- | --- |
| one config file, `hancrafted.config.yaml` | the names in the shared helper, the helper of the `init` suite, and the config files of all conformance cases |
| exit codes of ticket 70 | the frozen case `rejected-config/file__config-unreadable`, and possibly the call without a command |
| the command `evals` | one constant in the helper of the `eval` suite |
