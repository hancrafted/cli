# Setup

Project setup (the Maintainer, once per repo) and User setup (a Refiner, first Session). Project setup may use Node; User setup uses bash only.

## Contents

- Project setup
- User setup
- Home migration

## Project setup

Run it when `docs/refine/README.md` is missing. Every write below lands in one reviewable change, after the Maintainer's yes at step 1.

### 1. Confirm the Maintainer and the Tracker contract

Ask who the Maintainer is. Check that `docs/agents/issue-tracker.md` exists: refine depends on it for fetching a Source and publishing. When it is missing, tell the Maintainer to write it first and stop. Then list every write steps 2 to 5 will make (each file and each line) and wait for the Maintainer's yes before writing any.

_Done when:_ the Maintainer is named, `docs/agents/issue-tracker.md` is read and the Maintainer said yes to the listed writes.

### 2. Write the skill home

Copy the seeds into `docs/refine/`: `assets/README.md`, `assets/workflow.yml`, `assets/TEMPLATE-MAP.md`. In the README, set `generated.by` to `refine@<version>` (the `metadata.version` in `SKILL.md`) and keep the freshness interval the seed states. Ask the Maintainer for the base branch and write it into the Workflow file.

_Done when:_ `docs/refine/README.md`, `workflow.yml` and `TEMPLATE-MAP.md` exist and the README's `generated.by` names this version.

### 3. Write the repo hygiene entries

Append each line that is missing, never duplicating:

- `.gitignore`: `.scratch/`, `.worktrees/` (Preflight checks out there) and `docs/refine/local/`
- `.gitattributes`: `*.sh text eol=lf` (CRLF checkouts break bash scripts)

_Done when:_ `grep -x` finds each of the four lines in its file.

### 4. Write the domain home README

When `docs/agents/README.md` is missing, write it listing only what refine reads there: the Tracker contract, the glossary and the templates. Nothing about the grilling format goes in `docs/agents/`. When it exists, add only the missing refine lines.

_Done when:_ `docs/agents/README.md` exists and names those three things.

### 5. Fill the Template map

Look for the project's own ticket templates (`docs/agents/templates/`, `.github/ISSUE_TEMPLATE/`, a wiki export the Maintainer names). Per use case, ask the Maintainer for the signals that choose it, the tracker issue type and the parent rule; write one Template map entry. A project template becomes a Template path (repo-relative; the shipped `assets/` paths resolve in the installed skill folder); with none, the entry points to the shipped `assets/SPEC.md` or `assets/BUG.md`. Show the filled map back and correct it on request.

_Done when:_ every Template map entry carries signals, Template path, issue type and parent rule, and each Template path resolves to a file (project paths from the repo root, `assets/` paths in the skill folder).

### 6. Gate: install the bound skills

For each skill the Workflow file binds, run `bash scripts/invocable.sh <skill>`. For `missing`, ask the Maintainer before installing; on yes, copy the full skill folder into both `.agents/skills/` and `.claude/skills/` (full copies, no symlinks: Windows without admin rights cannot create them). Never edit an installed skill.

_Done when:_ `invocable.sh` prints `invocable` or `user-only` for every bound skill.

### 7. Offer the Teaching reference

Ask the Maintainer whether Phases should point at the Teaching reference. On yes, set `override: references/teaching.md` on the Phases they name in the Workflow file (Intent and Explore by default). On no, leave vanilla as it is.

_Done when:_ the Workflow file carries the Override the Maintainer chose, or none.

## User setup

Run it when `docs/refine/local/` is missing, in bash and nothing else: the Refiner never runs git, Node or npx.

### 1. Create the user home

Run `mkdir -p docs/refine/local`. When `docs/refine/local/` is not covered by `.gitignore`, tell the Refiner to ask the Maintainer to run Project setup again, and write nothing there.

_Done when:_ `docs/refine/local/` exists and `git check-ignore docs/refine/local/` prints it.

## Home migration

Run it at the start of a Session when `generated.by` in `docs/refine/README.md` differs from this skill's version.

### 1. Compare and add

Diff the seeds in `assets/` against the home. Add each key or Template map field the seeds have and the home lacks, with the seed's default. Never overwrite a value the Maintainer wrote. Tell the Refiner what changed, in a sentence.

_Done when:_ each seed key exists in the home and the Maintainer's values are unchanged.

### 2. Record the version

Set `generated.by` to this version and refresh `stale_after` by the README's interval.

_Done when:_ `generated.by` equals this skill's version.
