---
title: What the first Acceptance suites hold and leave open
description: The bugs found while nine Acceptance suites recorded today's behaviour, the behaviour that no suite covers, and the points that the Maintainer decides. Open it before you change an approved case or write a test for a gap.
type: report
date: 2026-12-31
---

# What the first Acceptance suites hold and leave open

Nine Acceptance suites record what users of this repository can rely on before the refactoring that [ticket 98](https://github.com/hancrafted/cli/issues/98) plans. Each case is a folder with the input, the command and the exact output, so that a person can approve it without reading test code. Each suite had one author and one independent reviewer. Both broke the source on purpose and checked that a case turned red. A case that touches a known bug or an open decision says so in a comment at the top of its `case.yaml`.

## Result

| Suite | Cases | Main content |
| --- | --- | --- |
| `packages/adr/` | 73 | sync, packs, check |
| `packages/cli/` | 24 | choice of a command, help, arguments, exit codes |
| `packages/eval/` | 68 | offline runs with stand-ins, report, judge, export |
| `packages/host/` | 73 | how agents and judges start and answer, isolated runs |
| `packages/init/` | 129 | setup and update, the files of the user, the generated texts |
| `packages/markdown/` | 92 | each subcommand, beside the 169 older conformance cases |
| `packages/slots/` | 59 | `slot status`, `slot init`, test steps that share the pool |
| `packages/verify/` | 143 | plans, hooks, pass stamp, kind of change |
| `tooling/` | 195 | boundaries, documents, agent guide, gate steps, acceptance lock, release |

Some behaviour stays in test code, because no folder can state it: a signal during a run, two commands in a row, an open pipe, processes that race, and the real adapters of `host`.

The first version of every suite was too loose, although each break of its author turned a case red. The reviewers' own breaks led to 62 findings that had to be closed. Four kinds came back in most suites: a stand-in that ignores unknown arguments and so hides a narrowed check, an action that deletes a user's file, a check that passes over nothing, and a wrong setting that is ignored in silence.

A later review by another model planted more faults and found three that no case caught, and a bug in the acceptance lock ([ticket 119](https://github.com/hancrafted/cli/issues/119)). All four have a case or a test now. A second review found cases that no test ran, another way past the lock and two unsafe updates that no case caught ([ticket 125](https://github.com/hancrafted/cli/issues/125)). They are covered too. More faults of this kind can exist, so the unit tests stay during the refactoring.

## Bugs in today's code

No case records these as correct without a comment.

| Part | Bug |
| --- | --- |
| adr | When `harness.config.json` cannot be read, `adr sync` exits with 0 and deletes an installed optional pack. With `--pack` it replaces the whole file. |
| adr | When `.archgate/config.json` cannot be read, `adr sync` exits with 0 and overwrites the domains and the settings of the project. |
| adr | The help says that `adr check --base` judges only changed files. The real archgate 0.62.0 also reports a violation in an unchanged file. |
| adr | When archgate is killed or cannot start, `adr check` exits with 3 and prints no reason. |
| adr | After a rule crashed, `adr check` points to "the rules above", and no rule stands there. |
| adr | A misspelt `adrPacks` key, or a missing `harness.config.json`, makes `adr sync` delete an installed pack and exit with 0. |
| adr | `adr sync --pack` changes a nested `adrPacks` list when one stands before the real key. |
| adr | In a subfolder, `adr check` says that archgate is not installed. |
| verify | When a commit renames a code file into a documents folder, the pre-commit hook leaves out the type check and the tests. |
| verify | A check that is skipped and a test report that is missing count as passed. |
| eval | A case whose fixture folder is missing runs in an empty workspace and can pass. |
| eval | The warning about uncommitted edits looks at the name of the suite and not at the skill that the provider names. |
| eval | `eval --regrade` prints "no CLI call" and still calls the judge, which can cost money. |
| eval | `eval export` without Phoenix names a script that a user's project does not have. |
| init | `init` says that it does not touch `.archgate/`, and then writes ADRs there. |
| init | `update` that drops the skills leaves the empty folder `.agents/skills`. |
| init | The help says that `--keep` runs no command, but `npm install` runs. |
| init | `init` can miss Ctrl+C during its last command and exit with 0 or 3 instead of 130. |
| slots | A minimum above the capacity gets a smaller lease, against ARCH-005 machine-wide-slot-pool. |
| host | The memory adapters differ from the real ones in 17 cases. A path through a linked folder is not found, and a write onto a folder replaces it with a file. |
| host | The assets of a source tree list files outside their root for the path `../`. |
| markdown | A rule for a dot folder checks no file and passes, and an approval dated 31 February passes. |
| markdown | `frontmatter index` prints only the usage, although the help promises a line that names what would have worked. |
| markdown | `check` prints only the usage, and no reason, for a link out of the root or a folder that it cannot read. |
| markdown | With a nested config, the hook names a path relative to that config and not the file that the agent read. |
| cli | `markdown -h` exits with 2, and `-h` of every other command exits with 0. |

## Decisions for the Maintainer

1. Should `version` and `--help` still work when the project config is broken? They do today, and no test records it.
2. Which exit code has a call without a command? Today it is 0, and a test records it. The table of [ticket 70](https://github.com/hancrafted/cli/issues/70) allows 2.
3. Does the slot pool refuse a minimum above the capacity, or does ARCH-005 machine-wide-slot-pool change?
4. Does `verify mutation` stay green when fallow itself fails? The documents say so, and a test records it.
5. Does `init render` stay? Its only known reader is the skill `harness-update`.
6. Is a package without a boundary refused, or may it wait for its boundary? Today it is refused, and a case records it.
7. `eval --regrade` with a real agent in the config needs `EVALS_LIVE=1`, although no agent runs. The README shows the command without it. Which one is right?
8. `init --check` exits with 0 when changes are due, and `update --check` exits with 1. Is that wanted?
9. The README of `init` says that a fast test over 3 s fails the run. `verify all` only warns. Which one holds?
10. The project config accepts `slots: true`, and no document names it. Document it or remove it?
11. `markdown assess` answers PROCEED for a file that does not exist, and the help does not say so. Is it wanted?
12. The help of `markdown` links to the old repository. Which address belongs there?
13. `adr sync` replaces a shipped ADR that the project edited, and deletes an ADR of an earlier release even when it was edited. The output does not say that edits are lost. Is that wanted?
14. Which exit code has `adr check` after a rule crashed? Today it is 1, and ticket 70 does not name one.

## What no suite covers

- **Linux and Windows:** the authors ran the suites on macOS. CI runs them on Linux.
- **The macOS sandbox:** CI skips the tests that need it.
- **The compiled binary, in part:** CI repeats the suites of `adr`, `cli`, `eval`, `init` and `markdown` with it. The other suites and the local gate use the source.
- **A missing last newline** in a case with `lines: in any order` ([ticket 124](https://github.com/hancrafted/cli/issues/124)).
- **Real agents and the real archgate:** the suites use stand-ins. The gate runs the real archgate on this repository.
- **The questions of `init` and `slot init` in a terminal.**
- **The cleanup after a merge:** an agent does it from a skill, so only an eval can show that it leaves other work alone.
- **The source of the generated texts of `init`:** the case `render/success/renders` states each generated text once, and the other cases compare with it. The step `parity-init` holds only a part of these texts, because its allowed differences accept any text of a file they name.

## Expected approvals

These planned changes turn locked tests red on purpose. Each needs one approval.

| Change | What it touches |
| --- | --- |
| one config file, `hancrafted.config.yaml` | the config files and texts of most suites, and all conformance cases |
| exit codes of ticket 70 | cases of `adr`, `eval`, `markdown`, `slots` and `verify` that state 1 or 3 for a wrong config |
| a new command, such as `eject` or `evals` | the general help, once, in the case `help` of `cli` |
| a new option of a markdown subcommand | the usage text, once in `support/usage.txt` and once in the help case |
| a new step of the gate | the cases `commands-of-…` and `plan-…` of `tooling/gate/` |
| a changed template of `init` | the case `render/success/renders` |
| moving `scripts/` to `tooling/<name>/` | the cases of `tooling/gate/` that name the commands |
