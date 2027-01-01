---
title: Change this repository
description: Which file is the source of each generated one, what to run after a change to a document, an ADR, a skill, a zone or a vision, and how the live check of the visions works.
type: product
---

# Change this repository

The gate fails when a generated file is out of date, and names the command that writes it.

| You change | Then |
| --- | --- |
| a document: add, move or describe it | run `hancrafted markdown index`, then `npm run gen:agents` |
| a vision, a principle, a playbook, a glossary or an ADR: add, remove or describe it | run `npm run gen:agents` |
| a shipped ADR | edit it in `packages/adr/packs/`, run `hancrafted adr sync`, then `npm run gen:agents` |
| `zoneGlobs` or `packageGlob` in `harness.config.json` | run `npm run gen:fallowrc` |
| an asset that the binary carries, below `packages/adr/packs/`, `packages/evals/assets/`, `packages/host/assets/` or `packages/init/assets/`: add or remove it | run `npm run gen:embedded` |
| a file of the grader kit, listed in `packages/evals/evals/harness/grader-kit.json` | run `npm run gen:grader-kit`, then `npm run gen:embedded` when you added or removed it |
| a package, a dependency edge, a port or a command | read ARCH-001 to ARCH-003, ARCH-017 and ARCH-018 first |

In this repository, `hancrafted` means `node packages/cli/src/main.ts`.

## Documents

Before you write a document, run `hancrafted markdown query <path>` for its required fields. `"governance": "invisible"` means that no rule covers the path. A new folder needs entries in `markdown-harness.config.yaml`, and a new domain also in `docsGlobs` of `harness.config.json`. HDOC-001 to HDOC-005 hold the conventions.

## Decisions

The repository records decisions in two ways, and the frontmatter `type` tells them apart.

- An ADR has `type: adr` and is in [`.archgate/adrs/`](../../.archgate/index.md). It constrains how the code is built. `npx archgate check` enforces the ADRs that have a `.rules.ts` file.
- A decision record has `type: product-decision` or `type: technical-decision` and is in the `decision-records/` folder of its domain. It says why something was decided, and no rule enforces it. A citation such as design-ADR 0012 means the record of the markdown domain whose file name starts with that number.

Create or edit an ADR with the `archgate:adr-author` skill. Decisions of this repository use the `ARCH` and `MD` domains. The ADRs of all other domains are copies of `packages/adr/packs/`, and `adr sync --check` in the gate fails a hand edit. Because this repository tracks the pack sources, `hancrafted update` leaves these copies, their `.claude/rules` links and the pack domains in `.archgate/config.json` to `adr sync`. The `HDOC` pack is `unreleased` in `packs.json`: the binary does not carry it, so only this repository, run from its own source, can name it under `adr.packs` in `hancrafted.config.yaml`.

Every ADR with `paths:` has a symlink in `.claude/rules/`, so Claude Code loads it when you read a file that it governs.

## Skills

The source of a skill of this repository is `skills/<name>/`, and the principles and playbooks have a folder of their own there. `.agents/skills/` and `.claude/skills/` hold only relative symlinks to those folders, so edit the source. The eval suites are in `evals/skills/<name>/`: run one from the root with `hancrafted evals <name>`. A skill that belongs to a package is in `packages/<name>/skills/`, such as `markdown-harness` in `markdown`. `sample-skill` is test data: only the tests of the eval harness install it, from `packages/evals/evals/harness/testing/skills/`.

## Gate and exemptions

`npm run gate` runs tsc, oxlint, oxfmt, fallow, knip, archgate, the document checks (`check:docs`), vitest, the binary build and its smoke test.

`harness.config.json` holds the Package folders for the import check, the zones and their allowed edges, and any exemption. An exemption names the unit that removes it in `adrExemptionUnits`, and that unit must be open in `.audit/hancrafted-monorepo.todo.md` (ARCH-025 accepted-shortcuts). The audit log `.audit/hancrafted-monorepo.tsv` records why. `.fallowrc.json` is generated from the zones. List a narrower zone before a broader one, since fallow takes the first zone that matches.

The code rules of the packs are a plugin for oxlint. Edit it in `packages/adr/packs/oxlint-plugin/`, list a new file in `packs.json` and run `hancrafted adr sync`, because lint runs the copy in `.archgate/oxlint-plugin/`. Its tests are in `packages/adr/src/oxlint-plugin/`. When a rules file leaves the packs for the plugin, list it in `retiredRules` of `packs.json` with the sha256 digest of each released text, so that `hancrafted adr sync` can tell an edited file from a shipped one. Its settings are in `settings.hancrafted` of `.oxlintrc.json`: `governedFiles`, `testDataFiles`, `publicApiFiles` and `packageFolders`. When you add or move a package, change `packageFolders` there and `packageGlob` in `harness.config.json`. An override that switches a rule of the plugin off holds a comment with its reason and a link to an issue (ARCH-025 accepted-shortcuts).

CI runs the whole slow lane on every pull request that changes code, in a job of its own through the plan `slow`. The jobs `unit` and `acceptance` run in several parts, and every part takes its share of the test files from `CI_SHARD`. To change the number of parts, change only the list `part` in `ci.yml`. On your machine, a push runs only the slow tests that your change affects, so run `npm run test:slow` when you want all of them.

## Acceptance suites

The Acceptance suite of a package is in `packages/<name>/acceptance/`, and that of a tooling folder is in `tooling/<name>/acceptance/`. The helper that starts the CLI for every suite is `tooling/acceptance/hancrafted.ts`. A suite imports the package by its name or runs its command, and lint refuses an import from `src/`.

Each case is a folder in `acceptance/cases/<success|failure|edge>/`, or in `acceptance/cases/<group>/<success|failure|edge>/` when a suite has groups. A case in any other folder fails the suite. The core in `tooling/acceptance/` runs the cases. Run all cases with `npm run test:acceptance`; the step `acceptance` runs them in the gate, before a push and in a CI job of its own, through the plan `acceptance`. `hancrafted update` does not change `.github/workflows/ci.yml`, because the jobs `slow` and `acceptance` and the parts are not in its template.

- `case.yaml` holds the title, the command and the exit code. It can also name a setup from `support/setups.ts`, shared projects, files to copy from the repository, links and removed files. The project `this repository` is a copy of the whole checkout.
- `stdin.txt` holds the standard input.
- `input/` holds the files of the project before the command.
- `output/` holds only the files that the command creates or changes. Without it, the command must change nothing.
- `stdout.txt` and `stderr.txt` hold the exact text. Without the file, the command must print nothing there. `{{project}}` stands for the folder of the project, and `{{any}}` for text that a case leaves open. With `lines: in any order`, the order of the printed lines does not count.

A suite can define more words in `support/`, for a value that a person cannot check, such as the name of a commit. In the suite of `verify`, `{{topic}}` is the short name of the commit on the branch `topic`, and `{{main in full}}` is the full name of the one on `main`. A case that uses a word that nobody defines fails.

In the suite of `verify`, `input/then/` holds what happens to the project after its first commit, such as a later commit, another branch or a staged file. The setup that `case.yaml` names applies these steps before the command. `output/observed/` shows what no file of the project shows after the command, such as the checks that ran, the last commit and what the remote received. `checks-that-ran.txt` is sorted, because checks of one phase run at the same time. A case about the order has `checks-in-order.txt` in its place.

The cases of `host` have a form of their own, because `host` has no command. Their `case.yaml` holds the title and one call: `run` starts an agent, `ask` asks a judge, and `traits` asks what `host` knows about an agent. `settings`, `files` and `ends` add the settings of the user, the files in the folder of the agent and the way its process ends. `agent-stdout.txt` and `agent-stderr.txt` hold what the agent prints. `expected.yaml` holds the start of the process, the answer or the error. In a start, `missing from the shell` lists the variables that the agent does not get. The shell is the same for every case, in `support/shell.ts` and `support/agent-cases.ts`. A key or a file that the group does not read fails the suite.

A test for behaviour that does not exist yet starts with `it.fails`. It turns red as soon as the behaviour exists, and then you remove `.fails`.

The gate compares the case folders with the tests that Vitest collects. Name the runner `<group>.acceptance.test.ts`, or `<package>.acceptance.test.ts` for a suite without groups. Keep the folder name at the start of the test title, followed by `: ` and the title from `case.yaml`. The block, runner and folder name must identify one case.

CI runs every suite from source. It also runs the suites of `adr`, `cli`, `evals`, `init` and `markdown` against the binary built from the same commit. To repeat both runs locally, run `npm run build:bin`, then `ACCEPTANCE_ALSO_RUN_BINARY="$PWD/dist/hancrafted" npm run test:acceptance`. Use `-- --project binary` to run only the second set. The cases use a noninteractive terminal so that colour codes do not change the expected output.

The step `acceptance-lock` compares each file of a suite with the branch that the pull request targets. It treats the conformance cases in `packages/<name>/fixtures/conformance/` in the same way. It accepts a new case, a new shared project, a new test file, a new helper in `support/`, a `.fails` that is removed from a test file, and a suite that moved as a whole to a new `acceptance/` folder. It refuses every other change, also a new file in a case or a shared project that the target branch has, and a new test in an existing file. So put a new test in a new file. When a change is needed, ask the Maintainer first. Then add the entry that the check prints to `scripts/acceptance-changes.json`, with a link to the approval in `approvedIn`. An entry counts only in the pull request that adds it.

A reviewer must check what the step cannot see:

- who wrote the linked approval
- a change to a helper outside the suite, to a Vitest config, to `harness.config.json` or to the check itself
- a pull request whose target branch changed after CI ran: run CI again

## What a subagent receives

| Subagent | What it starts with |
| --- | --- |
| Claude Code `Explore` and `Plan`, and every one of GitHub Copilot except `general-purpose` | the visions and the principles, through a start hook that runs `scripts/subagent-context.ts` |
| Antigravity `browser` and `image-generator` | nothing of this repository |
| any other | `AGENTS.md`, which tells it to read the visions and the principles |

The hooks run only when the session started in the root of a trusted checkout and Node runs TypeScript. Claude Code gives a subagent only a preview of a hook text above 10,000 characters, so each file has a hook of its own. `npm run gen:agents` refuses a longer file, and a file in `docs/vision/` that a hook does not name: add a new one to `.claude/settings.json` and `.github/hooks/subagent-context.json` first.

`npm run check:visions-live -- <agent harness>...` checks this with real agents, three times each. Commit first, because an agent with an ordinary task works in a copy of the last commit. A file counts as read only when every line of its text, without the frontmatter and blank lines, reached the agent. The check does not see whether the agent read it before the work.

| Option | What it checks | Run it after a change to |
| --- | --- | --- |
| none | an agent with an ordinary task reads each file in `docs/vision/` | `AGENTS.md` or `docs/vision/` |
| `--check subagent` | a subagent received the files or reads them | the same, or the start hooks |
| `--check document` | an agent finds a fact that only one document holds | an index |

It uses paid requests, and Claude only when the user asks for it.

## Commits

The `.husky/commit-msg` hook runs the gate of the `commit` skill. It requires a Conventional Commits header, a Keep a Changelog body and a `Source:` trailer. The history is published as is.
