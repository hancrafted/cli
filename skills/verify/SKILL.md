---
name: verify
description: Drives the hancrafted CLI of this repository the way a user does, in an isolated scratch project with its own HOME, git config and slot state, and keeps the command, its output, its exit code and every file it touched as evidence. Use when a change to a command must be proven on the real CLI, when an Acceptance suite case should be reproduced by hand, or when a command behaves in a way that no test explains.
---

# Verify

## Overview

Runs `hancrafted` from the source of this checkout (or a compiled binary) against a throwaway project, one command at a time, through [`scripts/drive.sh`](scripts/drive.sh). Each command leaves a numbered evidence folder that survives cleanup, so a claim about the CLI points at a file and not at a memory of a terminal.

## When to Use

- A change to `markdown`, `init`, `update`, `adr`, `verify`, `slot` or `eval` needs proof on the real command line.
- A case of an Acceptance suite fails or looks wrong, and you want to replay its input and watch the command.
- A command touched files, git state or HOME that it should not have, and you need to see exactly which.
- The compiled binary must behave like the source (`DRIVE_BINARY`).
- NOT for running the gate on this repository: that is `npm run gate` or `node packages/cli/src/main.ts verify quick`.
- NOT for a live eval with a real agent: follow [`evals/README.md`](../../evals/README.md).

## Human gates

- Before a journey that publishes or reaches an account: `init` or `update` with the `skills`, `github-ci` or `agent-docs` integrations call `npx skills`, `npm` and `gh`. The run never passes `GH_TOKEN` or your HOME, so `gh` stays logged out, but ask before you give it credentials.
- Before you drive this checkout itself instead of a scratch project: a command that writes would change the working tree you are working in.

## Launch

### 1. Choose what to drive

The CLI is short-lived: there is no server to start. Drive the source by default, `node packages/cli/src/main.ts` from this checkout, as `AGENTS.md` asks. Node must satisfy `engines` in `package.json` (`>=24 <25 || >=26`, `.nvmrc` says 26). Another Node may come first on PATH, so put the right one first for every call:

```sh
export PATH="/opt/homebrew/opt/node@26/bin:$PATH"   # or: nvm use
npm ci                                              # once, when node_modules is missing
```

To drive the compiled binary instead, build it and name it with an absolute path:

```sh
npm run build:bin                                   # needs bun; writes dist/hancrafted
export DRIVE_BINARY="$PWD/dist/hancrafted"
```

_Done when:_ `node --version` prints v24 or v26 or later, or `DRIVE_BINARY` names a built file.

## Doctor

### 2. Check that the checkout is worth driving

```sh
skills/verify/scripts/drive.sh doctor
```

It is read-only. It checks the entry point, the Node version against `engines`, `node_modules`, git, that `--version` prints the source version from `packages/cli/src/lib/version.pure.ts`, and, with `DRIVE_BINARY`, that the binary prints the same version and is newer than every file under `packages/*/src/`. It also counts runs whose scratch is still on disk. Run it again whenever a result looks odd.

_Done when:_ it exits 0 and every line starts with `ok`.

## Drive

### 3. Start a run

```sh
id=$(skills/verify/scripts/drive.sh new <label>)    # label: lowercase, digits, hyphens
```

A run is two folders:

- scratch, `$TMPDIR/hancrafted-verify-<id>/`, which holds `project/` (the current folder of every command) and `home/` (`HOME`, `XDG_CONFIG_HOME`, `XDG_CACHE_HOME`, `HANCRAFTED_STATE_DIRECTORY=home/state` and a global git config with `init.defaultBranch=main` and a test identity)
- evidence, `.scratch/verify/<id>/` in this checkout, which git ignores

The project lives outside this checkout on purpose: a command there never finds this repository's `harness.config.json` or git. Several runs can exist side by side; they share nothing but the npm and network outside.

_Done when:_ `drive.sh path "$id" project` prints an empty folder that exists.

### 4. Seed the project

Use the seed data of the Acceptance suites before you invent your own. `seed` applies a shared project or the `input:` of a case with the same code the suites use (`tooling/acceptance/layers.ts`):

```sh
skills/verify/scripts/drive.sh seed "$id" packages/adr/acceptance/cases/edge/sync-keeps-archgate-settings
skills/verify/scripts/drive.sh seed "$id" packages/markdown/acceptance/projects/indexed
```

For a case it runs `git init` (unless `git: false`), then prints the command, the exit code and any `env:` the case expects. It does not run a case's `setup:`, which is code in `support/setups.ts`: it names it, and you do its steps with `exec`. Anything else you need goes through `exec`, which runs in `project/` with the isolated environment and records nothing:

```sh
skills/verify/scripts/drive.sh exec "$id" -- sh -c 'git add -A && git commit -qm first && git switch -qc topic'
```

The project `this repository` cannot be seeded; clone the checkout instead with `exec "$id" -- git clone --quiet "$PWD" .`.

_Done when:_ the project holds what the journey needs, checked with `ls` or `git -C "$(drive.sh path "$id" project)" log`.

### 5. Run the command

```sh
skills/verify/scripts/drive.sh run "$id" -- <hancrafted arguments>
skills/verify/scripts/drive.sh run "$id" --in sub/folder --stdin answers.txt -- init
```

`run` prints the exit code, the number of changes and the evidence folder, and exits with the command's exit code. Arguments are what you would type after `hancrafted`. The journeys for each command are in the [feature map](features/README.md): drive every entry point it lists for the feature you are proving, not only the easiest one.

_Done when:_ the evidence folder of the step exists with `exit.txt`.

## Evidence

### 6. Judge the evidence

Every `run` writes `.scratch/verify/<id>/<NN>-<arguments>/`:

| File | Holds |
| --- | --- |
| `command.txt` | the exact command line and its folder |
| `stdout.txt`, `stderr.txt`, `exit.txt` | what the command printed and its exit code |
| `files-before.txt`, `files-after.txt` | a git hash of every file and link in the scratch, `project/`, `home/` and anything beside them; `.git`, `node_modules` and npm's `_cacache` are left out |
| `git-before.txt`, `git-after.txt` | branch, last commits, status and local config of `project/` |
| `changes.txt` | `created`, `changed` and `deleted` paths, and the git lines that differ |

`run.txt` beside the steps names the commit of this checkout, how many of its files were uncommitted, the Node version and what was driven.

The standards of proof:

- Drive the command a user types. Never call a package function or a test helper in its place.
- Prove the action and its result: the exit code, the output and `changes.txt`. A command that should write nothing has an empty `changes.txt`.
- Check side effects outside `project/`: a path under `./home/` or beside `project/` means the command wrote to HOME, the state folder or another folder.
- Compare with the case when you replayed one: `diff <case>/stdout.txt <step>/stdout.txt`, where `{{any}}` and `{{project}}` in the case stand for open text and the project folder. For the files, compare each file under the case's `output/` with the one in the project.
- Trust a `--dry-run` or `--check` only after `changes.txt` shows that it wrote nothing. `init --dry-run` writes nothing, but `init` without it runs `npm`.
- Stand-ins only where a suite already uses them: the `verify` cases put stand-in tools in `node_modules/.bin`. They prove the plan and the order of checks, not oxlint or vitest themselves.

_Done when:_ every claim in your report names a file in an evidence folder.

## Cleanup

### 7. Remove the scratch and keep the evidence

```sh
skills/verify/scripts/drive.sh cleanup "$id"
skills/verify/scripts/drive.sh list                  # every run: "scratch present" or "evidence only"
```

`cleanup` deletes only a scratch folder that carries the marker of that run, and never the evidence. The CLI starts no process that outlives the command, so nothing is killed; if you started something yourself, stop that process by its PID, never by name. Delete `.scratch/verify/<id>/` only after the claim it proves has been accepted.

_Done when:_ `list` shows the run as `evidence only`.

## Helpers

[`scripts/drive.sh`](scripts/drive.sh) is the only helper. `drive.sh help` prints its usage. It needs bash, git and, except with `DRIVE_BINARY`, a supported Node. It runs on macOS and Linux.

| Command | Does |
| --- | --- |
| `doctor` | the read-only health check of step 2 |
| `new [label]` | creates a run and prints its id |
| `seed <id> <folder>` | copies a case's input or a shared project into the project |
| `exec <id> -- <command>` | runs a setup command in the project, isolated, without evidence |
| `run <id> [--in <dir>] [--stdin <file>] -- <arguments>` | runs hancrafted and records a step |
| `path <id> project\|home\|evidence` | prints a folder of the run |
| `list` | lists every run |
| `cleanup <id>` | deletes the scratch and keeps the evidence |

## Red Flags

- You ran `hancrafted` without `drive.sh run`, or in this checkout, and now cite its output as proof.
- `changes.txt` lists paths under `./home/` that you did not expect, and the report does not mention them.
- `doctor` failed and you drove anyway.
- You edited a case's expected files, or weakened a journey in the feature map, to make a run pass.
- You proved one entry point of a feature while the feature map lists more.

## Verification

- [ ] `drive.sh doctor` exited 0 before the first run.
- [ ] Each claim names a step folder under `.scratch/verify/<id>/` with `exit.txt`, `stdout.txt` and `changes.txt`.
- [ ] Each journey of the feature in the [feature map](features/README.md) ran, or the report says which did not and why.
- [ ] `drive.sh list` shows every run of this task as `evidence only`.
- [ ] A new journey, entry point or gotcha you met is written into the feature map.

### 8. Learn

After a correction or a failed step, run `/learnings` when it is available; otherwise skip.
