---
type: docs
title: 'hancrafted init'
description: 'Project README — what the harness installs, how to run the CLI, and how the Integrations and governance fit together.'
---

# hancrafted init

An interactive CLI that installs a standard dev-tooling **harness** in a new
Node/TypeScript project, so you stop re-deriving the same boilerplate by hand.

One command stands up [archgate](https://www.npmjs.com/package/archgate), oxlint
(type-aware), oxfmt, TypeScript 7, Vitest 5, Knip, Husky, and a Trivy CI scan, wires the `verify` scripts and git
hooks, and applies everything in a single pass.

- **One binary** — `hancrafted init` is a subcommand of the `hancrafted` binary; nothing is installed from npm to run it.
- **Pick what you want** — a multiselect of nine integrations, each with its own sub-options.
- **Never overwrites** — init refuses a working tree with uncommitted changes, and refuses a plan that would replace a file, a script, a JSON value, a workflow or a skills-lock entry the project already has. Your `package.json` only gains the scripts it lacks. `--keep=<path>` keeps what the project has instead.
- **All or nothing** — when a step fails, init puts the project back as it was, so you fix the cause and run it again.
- **Preview first** — `--dry-run` prints the full plan and touches nothing.
- **Scriptable** — `--yes` skips every prompt and applies the full harness with defaults.

---

## Requirements

- The **`hancrafted`** binary on your `PATH` (a release has one for macOS on Apple silicon and one for Linux x64). Nothing else is installed to run it.
- **Node.js** 24+ and **npm** in the project (the tool assumes npm for installs and hooks).
- **git** — run init in a git repository whose working tree is clean (everything committed), or in an empty folder, where init runs `git init`. Anywhere else it stops before any change.

---

## How to use

### 1. Run it in your project

From the root of the project you want to set up:

```bash
hancrafted init
```

If the directory has no `package.json`, the tool creates a minimal one for you first —
you don't need to run `npm init`.

### 2. Choose your integrations

The first question offers the **full harness (recommended)**: every integration below with its
recommended sub-options, and no further questions. Choose "Choose integrations and options"
instead to get a multiselect with **all of them preselected**; use the arrow keys +
<kbd>Space</kbd> to deselect any you don't want:

| Integration                                                                        | What it sets up                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **archgate** — deterministic ADR governance                                        | The harness ADR packs in the reserved `H*` domains, with their rules and the bundle manifest, under `.archgate/`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| **oxlint** — type-aware linting                                                    | `.oxlintrc.json` with the clean-code rules + `oxlint-tsgolint` for type-aware rules                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| **oxfmt** — formatting with import sorting                                         | `.oxfmtrc.json` (import sorting built in, no plugin)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| **vitest** — testing                                                               | A minimal Vitest 5 `vitest.config.ts` (v8 coverage available)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| **knip** — unused files, deps & exports                                            | A `knip.json` + the `knip` script, joined into `verify`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| **mutation** — mutation testing (fallow)                                           | The `test:mutation` script, `fallow-type-aware` (same version as fallow) and `vite` as devDependencies, `vitest.mutation.config.ts`; the nightly gate job joins `nightly.yml`                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| **markdown** — frontmatter governance for agent-maintained docs            | The section `markdown` of `hancrafted.config.yaml` (written once) for `docs/decision-records/`, `docs/agents/`, `.archgate/adrs/` and `GLOSSARY.md`, + the `check:docs` script (which also runs `hancrafted markdown check --each skills`: every `skills/<name>/` that carries its own `hancrafted.config.yaml` is governed by it; the config belongs to the skill and `update` never touches it), joined into `verify` and `verify:commit`. Other paths stay ungoverned.                                                                                                                                                                                                                                                                                                                                                                                                  |
| **agent docs** — docs/agents, AGENTS.md rules, CODING_STANDARDS.md, tracker labels | The `docs/agents/*` docs the engineering skills read (issue tracker, triage labels, domain, voice grilling), a managed block in `AGENTS.md` (rules + the decision-records and glossary override; your text around it stays), a `CLAUDE.md` that imports `AGENTS.md` (written once), `CODING_STANDARDS.md` listing the installed harness ADRs (with archgate), and the triage + `wayfinder:*` labels created with `gh`. When `gh` cannot reach the tracker, the summary prints the `gh label create` commands.                                                                                                      |
| **verify** — local CI plans run by the binary                                      | The `verify*` scripts; `vitest.slow.config.ts` and `vitest.timeout-scale.ts`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| **husky** — git hooks + commit verification                                        | Git hooks that call the `verify` plans                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| **skills** — curated agent skills, drive set up                                    | A commit-pinned `skills-lock.json` restored into `.agents/skills` (`commit`, `to-review`, `cleanup`, `drive`, `learnings`, `markdown-harness` and the stable Matt Pocock set; the Matt Pocock plugin is not enabled), `yaml` as a dev dependency, `.worktrees/` and `/.scratch/` in `.gitignore`, `docs/drive/*` from `drive setup`, and `.husky/commit-msg` from the `commit` skill's `setup-husky`. Needs network access and `sh` (Git Bash on Windows).                                                                                                                                                                                  |
| **github-ci** — CI and nightly workflows (GitHub Actions)                          | `.github/workflows/ci.yml` (jobs `static`, `unit`, `build`, `gate`; push to the base branch and every PR; older runs of a branch cancel, a run of the default branch never does; `node_modules` and the archgate binary cached; the build job runs only when `package.json` has a `build` script) and `nightly.yml` (the whole slow lane and the test budget; files a `needs-triage` issue when it fails). The workflows call the `verify static`, `verify unit` and `verify nightly` plans, so the harness package is a devDependency. Every step is one command or a Node script, never POSIX shell. |
| **trivy** — vulnerability scanning (CI)                                            | A `.github/workflows/security.yml` Trivy scan (PR + weekly)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| **evals** — promptfoo skill evals | `promptfoo` pinned to `~0.128.0`, an `eval` script, gitignore lines for `evals/.promptfoo/` and `evals/skills/*/results/`, the grader kit in `evals/harness/` (tool-owned, replaced by init and update), an `example` skill and suite, and fallow and knip settings that accept `evals/`, `skills/` and promptfoo |

### 3. Answer each integration's sub-options

Selected integrations then prompt you, one after another:

- **archgate** — which optional ADR packs to add. The core pack (`HADR`, `HCODE`, `HDEP`, `HTEST`) is always installed; the module-structure pack `HMOD` is off by default.
- **oxlint** — a pre-checked multiselect of five clean-code rules — `complexity`, `max-lines-per-function`, `max-params`, `max-depth`, `max-lines`. <kbd>Enter</kbd> accepts all; deselect any you don't want. Type-aware rules run through `oxlint --type-aware` (once, in `verify`); lint-staged runs oxlint without them.
- **oxfmt** — no sub-options. Import sorting is always on.
- **husky** — which hooks to install: **pre-commit** and **pre-push** are on by default. The `commit-msg` hook belongs to the `commit` skill (see **skills**). Each hook's managed block exits with its own check's code when that check fails, so a line after the block cannot hide a failure. When git runs the hook with plain `sh` (`core.hooksPath` set to `.husky`), the block also exits when the line just before it failed; under husky's own runner (`sh -e`) a failing plain command has already stopped the hook, but a check written as `cmd && x` above the block has not, since `-e` ignores a failure inside an `&&` list: write such a check as `cmd` alone or `cmd || exit $?`. A setup line just above the block, such as `[ -n "$CI" ] && exit 0`, must therefore exit 0 under plain `sh`: end it with `|| true`, or put it in an `if`. `.gitattributes` gets `.husky/* text eol=lf`, so a Windows checkout keeps the hooks runnable. With **verify**, pre-commit runs `hancrafted verify commit --from-hook` and pre-push `hancrafted verify push --from-hook`, which checks the pushed commit, not the working tree. Without it, pre-commit runs lint-staged when **oxlint** or **oxfmt** is chosen, and gets no block otherwise; pre-push gets no block. `.lintstagedrc.json` and the `lint-staged` dev dependency ship only with **oxlint** or **oxfmt**, since lint-staged has nothing to run without them and refuses an empty configuration. `update` deletes the empty `.lintstagedrc.json` an older init wrote, unless you edited it, and prints `no longer shipped: lint-staged; if nothing else uses it, remove with \`npm uninstall lint-staged\``. With **knip**, `npm run knip` reports `lint-staged` as an unused dev dependency until you run that `npm uninstall`, since `update` never uninstalls a package. `verify commit` skips its lint-staged step when lint-staged is installed and finds no configuration in the places lint-staged searches. A hook whose tool is not installed skips it with a message and never downloads it. The skip also writes a marker, `hancrafted/skipped/<hook>` under the git directory of that worktree (`git rev-parse --git-path`), the first skip only; `verify` warns on stderr and `update` prints a note while it exists, with the same exit codes. A later run of the hook with the tool present and the check passing removes it; a failing check keeps it, and a manual `verify commit` does not clear it.

### 4. Review the plan and confirm

Before anything is written, the tool prints a summary of every file it will write,
overwrite, merge, append, and install — then asks you to confirm. Nothing happens until
you say yes.

### Preview without changing anything

```bash
hancrafted init --dry-run
```

`--dry-run` runs the prompts and prints the full plan, then exits **without touching the
project**. `hancrafted init --check [--integrations=<ids>] [--keep=<paths>]` previews the same plan with no prompt, on any tree; it prints conflicts in update's format and exits 1 when one stands.

### Non-interactive mode

```bash
hancrafted init --yes
```

`--yes` skips every prompt — the integrations multiselect and each integration's
sub-options — and applies the full preset: every integration,
the core ADR pack only (the optional HMOD pack presumes a module layout, so it stays opt-in), all five oxlint clean-code rules, husky's `pre-commit` + `pre-push` hooks. It still prints the plan
summary before applying, but never blocks for input. Combine with `--dry-run` to
preview the default plan non-interactively without applying it. Without `--yes` init needs a
terminal to ask in: with no terminal it exits 2 and asks for `--yes`, `--dry-run` included.

### On an existing repository

init never damages what is already there. It judges the plan with the rules `hancrafted update` uses (one decision table, `update/decide.pure.ts`), with a base of nothing, since no run of the tool has written the project before:

- **A clean tree first.** With uncommitted changes, init stops before any change. Commit or
  stash them, then run it again. A folder git does not hold, such as one a parent repository
  ignores, counts as a plain folder: init runs there only when it is empty. `init --check` writes nothing, so it runs on any tree.
- **Every differing part is a conflict.** A tool config, workflow (`.github/workflows/*.yml`), `package.json` script, JSON value, managed block, `skills-lock.json` entry (`conflict unknown skill:<name>`) or installed skill folder that exists with other content is listed in update's format (`conflict unknown file:knip.json`, then its diff) and init exits 1 with nothing changed. A JSON value of another type where the plan nests an object or lists items is `conflict reshaped`, named once with the file and pointer. Move the file aside, edit the value back, or keep it (below). Seed files (`tsconfig.json`, `.nvmrc`, `skills-lock.json`) that already exist are kept as they are. `hancrafted.config.yaml` is never replaced: init adds the choices below `init`, `adr.packs` and `verify.gitHooks` that are missing, with the comments and every other line as they were, and the plan names the keys. The two placeholders `npm init` writes count as absent: the test script `echo "Error: no test specified" && exit 1`, and `"type": "commonjs"` when the project holds no `.js` file.
- **Paths init will not write through.** A folder or other non-file at a path the plan writes, a symbolic link at a path the plan edits (`package.json is a symbolic link`), and a file a command would rewrite (`docs/drive/binding.yml exists and \`node\` would rewrite it`) stop init and are named. A dangling symbolic link at a seed path counts as the seed being there.
- **`--keep=<path>[,<path>...]`.** Keeps what the project has at a tool-owned path: every tool part of that path is recorded `kept` in the manifest, and a later `update` leaves it as yours until `update --force=<path>`. `--keep=package.json` keeps all its tool parts at once (scripts, dev dependency ranges), so a pinned tool such as `archgate`, `fallow` or `promptfoo` is not added though its config is written. A path no tool part owns is exit 2, and no keep takes a symbolic link, a folder or a git setting. With a keep, init writes through update's writer: `update`'s files, `npm install`, `npm run prepare` below the repository root when core.hooksPath is not yet the folder's `.husky/_`, the skills install and the labels, and **none of the plan's other commands** (`npx husky`, `drive setup`, `git config core.commentChar ;`; the line-ending pass runs only over the skill folders the install restores), so a repo that keeps parts gets its hooks from the project's own `prepare` script. The run ends with a `skipped:` list: each command it did not run (an effect that ran, `npm run prepare` included, is not listed), and an `npm install --save-dev` line for each pinned dev dependency a kept `package.json` left out, ready to run by hand. `--check` with a keep prints the same list. Without a keep, init writes as before and runs them. init has no `--force`: overwriting a project's own file is an operator decision, taken by moving the file aside first.
- **Code rules that nothing checks.** The code rules of the ADR packs are a plugin for oxlint. When `--keep=.oxlintrc.json` holds a config that leaves them off, init prints a `note:` with the rules and the entries to add, as JSON to paste. `hancrafted update` and `hancrafted adr sync` print it too, also in a project with no config of oxlint. They read `.oxlintrc.json` and `.oxlintrc.jsonc`. They do not run `oxlint.config.ts`, `oxlint.config.mts` or the config of Vite+, and search only its text for the rules.
- **Git hooks the project has.** With husky, `npx husky` (and npm's `prepare` script) sets `core.hooksPath` to `.husky/_` in the repository's own git config. When the repository's own `core.hooksPath` already names another folder, init stops with `conflict hooks core.hooksPath`, since git would stop running the hooks there. Move those hooks into `.husky/` and run `git config --local --unset core.hooksPath`, or leave husky out with `--integrations`. `./.husky/_`, `.husky/_/` and the absolute path of the repository's `.husky/_` count as husky's own folder. A `.husky` value is husky 8's: upgrade husky to 9, then run init again. A `core.hooksPath` from the global or system git config is not the project's, so it is no conflict: init prints a note that git will not run the hooks there in this repository once husky sets its own, and the exit code is unchanged. When init runs in a folder below the repository root, git still runs hooks from the root, so init writes husky's subfolder pattern: the `prepare` script is `cd .. && husky <folder>/.husky` (one `..` per level, `cd ../.. && husky a/b/.husky` two levels down), it runs `npm run prepare` instead of `npx husky`, and each hook block starts with `cd "$(git rev-parse --show-toplevel)"/<folder>`, so `hancrafted verify commit|push --from-hook` runs in the folder and finds its `hancrafted.config.yaml`. `core.hooksPath` is then `<folder>/.husky/_`. The `cd` stays in effect for any line the project writes after the managed block in the same hook file: put such lines before the block, or start them with a `cd` of their own. `update` in a folder an older binary set up (prepare `husky`) writes the pattern and runs `npm run prepare` there (`effect npm run prepare`), so `core.hooksPath` is set; `update --check` exits 1 until it runs, since the script changes. A folder whose `core.hooksPath` is unset (a fresh clone after `npm ci --ignore-scripts`, or `HUSKY=0`) never fails `update --check`: it prints `note: hooks are not installed in <folder>; run npm run prepare there` and exits 0, and a plain `update` runs the effect unless `HUSKY=0` is set. `init render` plans for a folder of its own: its `prepare` is `husky` and its `facts.gitFolder` is empty. A repository holds one `core.hooksPath`: a root that already runs husky (`.husky/_` or husky 8's `.husky`) is a conflict from a subfolder (`core.hooksPath is .husky/_ in this repository, the husky folder of its root; ... and husky in <folder> would point git at <folder>/.husky/_ and stop them`). So is a root that declares husky while the repository's own `core.hooksPath` is unset (a fresh clone, even with a global or system value) or is the folder's own `<folder>/.husky/_`: a `.husky` folder at the root, or a root `prepare` script that runs husky as a command (`husky`, `npx husky`, `node_modules/.bin/husky`, after `&&`, `||`, `;` or `|`; not `echo husky`), gives `the root of this repository declares husky with the folder .husky and the prepare script "husky"; git runs the hooks of one husky folder per repository, so once npm install runs husky at the root it points core.hooksPath at .husky/_ ...`, naming the folder the root's `prepare` installs (`husky install` names husky 8's and husky 9's), since each `npm install` would point `core.hooksPath` at its own folder and stop the other's hooks. A root `prepare` that runs husky for the folder itself (`husky <folder>/.husky`) is no conflict, and `update` does not report a declared root. A folder name holding a quote, `$`, a backtick or a backslash (`conflict hooks folder`). Leave husky out with `--integrations` in either case.
- **Git's comment character.** With skills, init runs `git config core.commentChar ;` when git's comment string starts with `#`, since git would strip the commit skill's Markdown headings from a commit message. When the repository's own `core.commentChar` or `core.commentString` starts with `#`, init stops with `conflict comment <key>`: unset it or set it to `;`, then run init again. A `#` from the global or system git config is no conflict; init sets `;` in the repository.
- **Dev dependencies the project has.** init installs only the dev dependencies the judge adds: a range the project already has for an unpinned tool, such as `"typescript": "^5.4.0"`, stays, with or without a keep.
- **`--integrations=<id>[,<id>...]`.** Installs only these integrations, with no prompt (sub-options take the `--yes` defaults), so an existing repo with ESLint and Prettier can take, say, `verify` and `markdown` without the oxlint and oxfmt configs.
- **An existing toolchain stays.** An ESLint config, `typescript-eslint` or a `.archgate/` folder no longer stops init; init prints a `note:` that it leaves each as it is. Removing a retired toolchain stays a hand step.
- **Line endings, BOM and indent stay.** An in-file edit of `package.json`, a JSON file, `.gitignore`, `.npmrc` or `AGENTS.md` keeps the file's BOM, its line ending and its indent. The line-ending pass after the skills install folds CRLF only in skill folders the run installed.
- **A failure is undone.** When an install or a command fails, init removes the files it
  created, restores the files it changed, and puts back `.git/config`, so the tree is as
  it was and a re-run works.
- **A manifest of what init wrote.** `.hancrafted/manifest.json` holds one digest per part init wrote, never content. It lets `hancrafted update` tell an older template from an edit. `hancrafted.config.yaml` keeps the setup choices: `init.integrations`, `init.lintRules`, `adr.packs` and `verify.gitHooks`.
- **An own config stays yours.** In a `hancrafted.config.yaml` that exists, init and update only set `hancraftedVersion` and add what was never there: `init.integrations`, `init.lintRules`, `verify.gitHooks`, and the section `markdown` with the starter rules when that integration is chosen. Your values and comments stay, also with `update --force`. When an own section `markdown` has no rules for what the skill `learnings` writes, a note names the lines to add.
- **A project that is set up stops init.** When `hancrafted.config.yaml` and the manifest both exist, the message points to `hancrafted update`. With a manifest and no `hancrafted.config.yaml`, as in a project of an older release, init writes the config and brings its parts up to date. It refuses a manifest that it cannot read, writes nothing and names the file to set aside. A repo whose `hancrafted.config.yaml` was written by hand has no manifest; `hancrafted update --adopt` records it.
- **A package.json that is not a JSON object** (invalid JSON, an array, `null`) is `conflict reshaped` with exit 1, before any plan prints.

---

## What gets written

| Path                                                                                                 | When the path already exists                                                                                                                                            |
| ---------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `.oxlintrc.json`, `.oxfmtrc.json`, `vitest.config.ts`, `knip.json`, `.lintstagedrc.json`, `.husky/commit-msg` | init **stops** unless the content is already the same                                                                                                           |
| `package.json`                                                                                       | **Merged**: missing scripts are added, `type` and `engines` set when absent; a different existing value stops init unless `--keep=package.json`                       |
| `.gitignore`                                                                                         | **Appended** (missing entries only); never overwritten                                                                                                                  |
| `tsconfig.json`                                                                                      | Written **only if absent**; never overwritten                                                                                                                           |
| `.archgate/*`                                                                                        | judged like every other tool file: a file that exists with other content stops init; the project's own ADRs stay                                                       |

### Scripts added to `package.json`

Only the scripts for the integrations you selected are added. The `verify*` scripts call the
`verify` subcommand of the installed harness package; no verify source is copied into your project:

| Script          | Provided by      | Command                                                                                                                     |
| --------------- | ---------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `test`          | vitest           | `vitest run`                                                                                                                |
| `test:watch`    | vitest           | `vitest watch`                                                                                                              |
| `lint`          | oxlint           | `oxlint --type-aware .`                                                                                                     |
| `format`        | oxfmt            | `oxfmt .`                                                                                                                   |
| `format:check`  | oxfmt            | `oxfmt --check .`                                                                                                           |
| `knip`          | knip             | `knip`                                                                                                                      |
| `check:docs`    | markdown | `hancrafted markdown check && hancrafted markdown check --root .archgate --config .archgate/hancrafted.config.yaml` (the second run only with archgate) |
| `verify`        | verify           | `hancrafted verify all` (see below)                                                                           |
| `verify:quick`  | verify           | `hancrafted verify quick`                                                                                        |
| `verify:commit` | verify           | `hancrafted verify commit`                                                                                       |
| `verify:push`   | verify           | `hancrafted verify push`                                                                                         |
| `prepare`       | husky            | `husky` (wires hooks on install)                                                                                            |

### The `verify` subcommand (local CI for several agents)

`hancrafted verify [quick|commit|all|push|static|unit|slow|nightly|build] [--dry-run | --skippable]` runs a plan of checks. A step
whose script or tool the project lacks is skipped and named, never failed. tsc is also skipped and
named when it has nothing to check: git lists no `.ts`, `.mts`, `.cts` or `.tsx` file, and either no
`tsconfig.json` exists in the folder or above it, or `tsc --listFilesOnly` reports only TS18003, as in
a fresh init repository. Pre-commit runs `commit`, pre-push runs `push`.

| Plan      | Steps                                                                                                                                                                                                                                                                                            |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `quick`   | oxlint, format check, tsc, tests for changed files                                                                                                                                                                                                                                               |
| `commit`  | preflight, lint-staged, archgate, `check:docs`, tsc, tests for changed files                                                                                                                                                                                                                     |
| `all`     | preflight, archgate, `check:docs`, format, then oxlint (type-aware), tsc, the whole fast suite, knip, boundaries                                                                                                                                                                                 |
| `push`    | `all`, then the slow lane (`vitest.slow.config.ts`) for code changed since the merge-base with the default branch, the `test:mutation` script when it exists, the build script and then the build lane (`vitest.build.config.ts`) when a push to the default branch or a build input needs it |
| `static`  | the CI `static` job: archgate, `check:docs`, format, then oxlint, tsc, knip, boundaries (no tests, no preflight)                                                                                                                                                                                 |
| `unit`    | the CI `unit` job: the whole fast suite, with the budget                                                                                                                                                                                                                                         |
| `slow` | the whole slow lane, when a step in `verify.steps` names this plan; init adds no such step and no CI job for it |
| `build`   | the CI `build` job, after `npm run build`: the build lane (`*.build.test.ts`, `vitest.build.config.ts`; none is fine)                                                                                                                                                                            |
| `acceptance` | the Acceptance suites, when a step in `verify.steps` names this plan; init adds no such step and no CI job for it |
| `nightly` | the nightly job: the whole slow lane (none is fine) beside the fast suite for the budget                                                                                                                                                                                                         |

- **Lanes.** A change is docs-only when every changed path matches `project.documentFiles` in `hancrafted.config.yaml`; other Markdown, such as an ADR, counts as code because tests may read it. A docs-only change runs just the docs lane in the `commit`, `push`, `static`, `unit`, `slow`, `build` and `acceptance` plans: archgate, `check:docs` and format where the plan has them, plus lint-staged in `commit`. `unit`, `slow`, `build` and `acceptance` have no docs-lane step unless `verify.steps` adds one. init seeds `project.documentFiles` with `*.md` and `docs/**/*.md`, plus `.agents/skills/**/*.md` with the skills integration and `skills/**/*.md` with the evals integration. Remove a pattern when one of your tests reads Markdown it matches.
- **Skipped CI jobs.** On a pull request the `changes` job of `ci.yml` runs `hancrafted verify <plan> --skippable` for `unit` and `build`. It prints `skip` when the change is docs-only and the plan has no step left, and `run` otherwise. The `unit` or `build` job does not start on `skip`. The `gate` job accepts a skipped job only on that answer; if the `changes` job fails, every job runs. `static` always runs.
- **CPU leases.** Test steps run under a CPU lease. The machine-wide pool that shares leases between agents in several worktrees is on by default (`slots.enabled: false` in `hancrafted.config.yaml` or `HANCRAFTED_SLOTS=off` turns it off). A slot profile sets how many slots the machine has and how many each step asks for: `shared` (default) leaves a quarter of the cores outside the pool for a human, and `agents` uses all but one. The profile is a setting of the user, not of the project: `slots.profile` and `slots.profiles` in `~/.config/hancrafted/hancrafted.config.yaml` choose or change it for every repository, `hancrafted slot init` writes the choice, and `HANCRAFTED_SLOT_PROFILE` overrides it for one command. The generated vitest configs multiply their timeouts by `HANCRAFTED_TIMEOUT_SCALE`, which verify sets from the machine load.
- **Long pushes.** Git opens the SSH connection before it runs the pre-push hook, and GitHub closed a connection that stayed idle for 7 minutes in a test on 25 December 2026 (5 minutes survived). A push whose hook runs longer can then fail although the checks passed. The run leaves a pass stamp, so a second `git push` of the same commit goes through without a rerun. To avoid the failure, run `hancrafted verify push` before `git push`, or keep the connection open with `git config --global core.sshCommand "ssh -o ServerAliveInterval=30 -o ServerAliveCountMax=10"`; with these options an idle connection survived 30 minutes.
- **Build lock.** Two verify runs in one folder never run a phase that holds a step with `outputFiles` at the same time: such a phase takes a lock keyed by the folder the steps run in (under `<stateDirectory>/verify-locks/`), and a second run prints one `○ … waiting for pid <n> (<plan> <steps>) …` line and waits, it never fails because of the lock. A holder that exits, fails or is killed releases it; one whose process is gone is taken over with a `⚠` line. Separate worktrees, and the temporary worktrees of the git hooks, never wait on each other. `--dry-run` and `--status` take no lock.
- **Preflight.** Fails with a fix on a symlinked or missing `node_modules`, missing husky hooks, `core.bare=true`, `core.symlinks=false`, or `.claude/rules` entries that are not real links.
- **Budget.** A fast test over 3 s fails the run and is named (`verify.testBudgetMilliseconds` in `hancrafted.config.yaml`); move it to `*.slow.test.ts`.
- **Config.** Keys of `hancrafted.config.yaml`: `project.baseBranch` (the branch pull requests merge into; `init` and `update` read it first and otherwise detect `origin/HEAD`, then `init.defaultBranch`, then `main`; a value git does not accept as a branch name, or one that starts with `origin/` or `refs/`, stops them and `init render` with exit 2), `verify.build` (`script` and `inputFiles`), `verify.testBudgetMilliseconds`, `verify.steps` (a map from the name of a step to `{ command, args?, lane, runsIn: [{ plan, phase, args? }], outputFiles?, showOutput? }`; `showOutput: true` prints the step's output when it passes too, as for a warning it prints and exits 0; paths under the root, no `..`; a step that exits 0 without a file it names in `outputFiles`, leaves one older than its start (so the step must rewrite each output on every run, even when nothing changed), or loses one before its phase ends runs once more under a `⚠ outputs retry:` warning, counted on the PASS line and annotated in GitHub Actions, and fails naming the file if it is still missing or old), `verify.mutation.minScorePercent` (nightly gate, default 60), `verify.mutation.timeBudgetSeconds` (pre-push cap, default 300), `init.ciBinary` (`{ command, path }`, read by `init` and `update` when they render the CI workflows, see Distribution).

### The `mutation` subcommand

`typescript-ai-harness mutation [--gate]` (the `test:mutation` script) runs `fallow mutation` with the type filter
(`--type-aware --typecheck`, so mutants that do not compile are not counted as survivors).

- **Pre-push (no flag, advisory).** Mutates the code changed since the merge-base with the default branch, stops starting mutants after the cap (default 300 s) and reports. It never blocks the push: a low score, the cap and a failing tool are all reported only. It does not run in PR CI.
- **Nightly (`--gate`).** Mutates the whole codebase with no cap and exits 1 under `verify.mutation.minScorePercent`. A failure files the nightly issue.
- **Shared cache.** fallow keys each mutant result by the mutated code and the tests, so the cache is kept in the git common directory (`harness-cache/fallow`), which every worktree shares: the second worktree reuses the results of the first. In CI the cache is `.fallow/`, restored by the nightly job.
- **Mutation.** `hancrafted verify mutation` runs the advisory pass, `--gate` the hard nightly gate. It runs under a CPU lease like a test step. A pre-push run that waits past its cap gives up and does not block.

**trivy** stays out of `verify`: it's a standalone binary (no npm install), so it ships as a
CI-only `.github/workflows/security.yml` scan rather than a local script.

Formatting/autofix is scoped to staged files (fast); correctness always runs on the whole
repo (so a staged change can never commit a red tree).

---

## Known limits

- **Distribution.** The `hancrafted` binary, built with `bun build --compile` from the monorepo. The harness it installs pins the binary version in `hancrafted.config.yaml` (`hancraftedVersion`), and the generated CI downloads the linux-x64 binary at that version from the GitHub release (a network error, an attempt longer than 90 seconds, HTTP 429 or HTTP 5xx is tried again after 2, 5 and 15 seconds, each with a `::warning::`, before the step fails naming the address and the cause), checks it against the `.sha256` file the same release publishes, and fails the step on a mismatch or a missing sum before it writes the binary. A repo that builds the binary itself sets `init.ciBinary` in `hancrafted.config.yaml`: `{ command: <one-line shell command>, path: <repo-relative file the command writes> }` (no absolute path, no `..`). Every rendered workflow (ci, nightly, eval) then gets a `binary` job that sets up node, installs dependencies, sets up bun (`oven-sh/setup-bun` pinned by commit SHA, bun 1.3.14), runs the command and uploads the file as the `hancrafted-binary` artifact; the other jobs need it, download it and install it through `HANCRAFTED_BINARY`, and no job downloads a release. The command must leave a linux-x64 binary, as the runner is ubuntu-latest. Without the key the jobs download the release at `hancraftedVersion`. A bad `init.ciBinary` stops `update` with exit 2. `ci.yml` stays a tool file, so adding or removing the key makes `update` replace it.
- **Existing projects.** A recorded manifest stops init and points to `hancrafted update`. Another toolchain is left in place; the project's own files are judged as above. Bringing ADRs of the project into the HADR shape, removing ESLint or Prettier, and settling what the new gates flag remain hand steps.
- **Known limits.** 0.3.3 supports GitHub (or no remote), npm, husky and Node `>=24 <25 || >=26`,
  on macOS and Linux. No release has a Windows binary yet
  ([platforms](../../docs/decision-records/0002-platforms-with-a-release.md)). pnpm, yarn, bun, GitLab and Bitbucket stop with a message. The
  skills setup needs network access and `sh`. TypeScript 7 is the default;
  a project with a tool that needs the compiler API (ts-jest, typedoc, vue-tsc, Angular, Next,
  tsup `dts`) gets TypeScript 6 and a notice. HMOD (module structure) is opt-in.
- **Harness ADR packs.** The archgate integration copies the harness ADRs from this repo's
  core bundle. They live in reserved domains — `HADR-` (ADRs), `HCODE-` (code), `HDEP-`
  (dependencies), `HTEST-` (tests) and the optional `HMOD-` (module structure) — so they never
  clash with your own `GEN-`, `ARCH-` or `FE-` ADRs. Each ADR is a `.md`, plus a `.rules.ts` and
  `.rules.test.ts` when it has rules. init writes exactly what `hancrafted adr sync` would, so
  `hancrafted adr sync --check` passes right after it; later pack changes reach the project
  through `adr sync`. Project values, such as the zones, come
  from `hancrafted.config.yaml`, which is written once. The values for the code rules are in `settings.hancrafted` of `.oxlintrc.json`.
- **archgate version.** init pins the `archgate` dev dependency at `~0.62.0`. hancrafted needs
  archgate 0.52.0 or newer, the first release with `--output`. The npm `archgate` shim runs the
  binary cached in `~/.archgate/bin`, not the version this project pins, so run
  `archgate --version` to see which binary a project really uses.
- **Pre-push mutation.** Without a merge-base with the default branch, the pre-push mutation run
  mutates everything, bounded by `verify.mutation.timeBudgetSeconds`.
- Deferred: an adaptation skill that fits the generic templates to a project's actual layout,
  and full Keep-a-Changelog commit-body validation.

## Update an existing project

`hancrafted update` brings a repo init made up to date; `hancrafted update --adopt` records a repo whose `hancrafted.config.yaml` was written by hand. `hancrafted init render <dir>` renders the greenfield harness for a project into
`<dir>/target/`, with an ownership report in `<dir>/report.json`, for a manual comparison.

`update` reads only what the current release writes. It exits 2, changes nothing and names the way out in these cases:

| The project has | The way out |
| --- | --- |
| no `.hancrafted/manifest.json` | `hancrafted update --adopt` |
| a manifest whose schema is not 1 | copy the skills that you edited out of `.agents/skills`, because `init` puts back the installed text without a question; set aside only `.hancrafted/manifest.json`, commit and run `hancrafted init` |
| a `skills-lock.json` of version 1 | copy the skills that you edited out of `.agents/skills`, run the `npx skills@1.9.1` command that the answer prints, and commit |
| a `skills-lock.json` of any other version, or one that cannot be read | bring the last version 2 back from the git history, or set the file aside when there is none, and commit |

The lock counts only when the config has the `skills` integration, or had it and `update` still has to remove its skills. The removal needs version 2 too, because only its hashes show which skills you edited.

---

## Development

This package is a workspace of the `hancrafted` monorepo; see `AGENTS.md` at its root. The plan builders (`src/integrations`) are pure and return an `Action[]`. `src/apply` runs the actions over the `Fs` and `Proc` ports, and `src/prompt` is the only code that asks questions. `hancrafted init render <dir>` renders the harness without side effects, and `scripts/parity-init.ts` compares that render with the one `typescript-ai-harness` made, every difference listed with its reason in `scripts/parity-init.allowlist.json`.

## License

MIT
