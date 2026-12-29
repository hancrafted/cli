# Setup

Project setup (the Maintainer, once per repo), User setup (a Refiner, first Session) and Home migration (the Maintainer, after a refine upgrade). Project setup may use Node; User setup uses bash only. `bash <this skill's folder>/scripts/home.sh`, run from the repo root, prints which one is due. The home is `docs/agents/skill-home/refine/`.

Contents:

- [Project setup](#project-setup)
- [User setup](#user-setup)
- [Home migration](#home-migration)

## Project setup

Run it when `home.sh` prints `State: setup`. Every write below lands in one reviewable change, after the Maintainer's yes at step 1.

### 1. Confirm the Maintainer and the Tracker contract

Ask who the Maintainer is. Check that `docs/agents/issue-tracker.md` exists: refine depends on it for fetching a Source and publishing. When it is missing, tell the Maintainer to write it first and stop. Then list every write steps 2 to 5 will make (each file and each line) and wait for the Maintainer's yes before writing any.

_Done when:_ the Maintainer is named, `docs/agents/issue-tracker.md` is read and the Maintainer said yes to the listed writes.

### 2. Write the skill home

Copy the seeds into the home: `assets/AGENTS.md`, `assets/workflow.yml`, `assets/TEMPLATE-MAP.md`. In `AGENTS.md`, set `generated.by` to `refine@<version>` (the `metadata.version` in `SKILL.md`) and keep the freshness interval the seed states. Ask the Maintainer for the base branch and the artifact language and write them into the Workflow file. Project prose goes under `overrides/`, project Templates under `templates/`; every path the Workflow file names is home-relative.

_Done when:_ the home holds `AGENTS.md`, `workflow.yml` and `TEMPLATE-MAP.md`, `AGENTS.md`'s `generated.by` names this version, and `bash <this skill's folder>/scripts/paths.sh docs/agents/skill-home/refine` prints `Paths: ok`.

### 3. Write the repo hygiene entries

Append each line that is missing, never duplicating:

- `.gitignore`: `.scratch/`, `.worktrees/` (Preflight checks out there) and `docs/agents/skill-home/refine/local/`
- `.gitattributes`: `*.sh text eol=lf` (CRLF checkouts break bash scripts)

_Done when:_ `grep -x` finds each of the four lines in its file.

### 4. Write the domain home README

When `docs/agents/README.md` is missing, write it listing only what refine reads there: the Tracker contract, the glossary and the templates. Nothing about the grilling format goes there. When it exists, add only the missing refine lines.

_Done when:_ `docs/agents/README.md` exists and names those three things.

### 5. Fill the Template map

Look for the project's own ticket templates (`docs/agents/templates/`, `.github/ISSUE_TEMPLATE/`, a wiki export the Maintainer names). Ask the Maintainer which workflows the project runs (the seed has Bug, Feature and Change Request) and, per workflow, its signals, whether Intent is skipped and its extra Must-haves. Ask which ticket types the tracker takes and, per type, its Template, issue type, parent rule and the workflows it serves. A project Template is copied under `templates/` or named by a home-relative path; with none, the type points to the shipped `assets/SPEC.md` or `assets/BUG.md`. Show the filled map back and correct it on request.

_Done when:_ every workflow is served by at least one ticket type (`bash <this skill's folder>/scripts/serves.sh` exits 0 for one pair per workflow), and each Template path resolves (`assets/` in the skill folder, any other path in the home).

### 6. Gate: install the bound skills

For each skill the Workflow file binds, run `bash <this skill's folder>/scripts/invocable.sh <skill>`. For `missing`, ask the Maintainer before installing; on yes, copy the full skill folder into both `.agents/skills/` and `.claude/skills/` (full copies, no symlinks: Windows without admin rights cannot create them). Never edit an installed skill.

_Done when:_ `invocable.sh` prints `invocable` or `user-only` for every bound skill.

### 7. Choose the Teaching parts and recommendations

Ask the Maintainer which [Teaching parts](teaching.md) apply (`tips`, `correct-me`, `principles`, or none) and whether recommendations start on or off. Write `teaching:` and `recommend:` into the Workflow file.

_Done when:_ the Workflow file carries `teaching:` and `recommend:` as the Maintainer chose.

## User setup

Run it when `home.sh` prints `State: user-setup` or `State: move-local`, in bash and nothing else: the Refiner never runs git, Node or npx.

### 1. Create or move the user home

For `move-local` (the Maintainer moved the home, and the old `docs/refine/local/` is still in this clone), or when the `Next:` line of `user-setup` names an `mv` command, run the `mv` command `home.sh` printed. Otherwise run `mkdir -p "<folder>"` with the folder the `Next:` line names: in a linked git worktree it is in the main checkout, so the files survive when the worktree is removed. When the folder is not covered by `.gitignore` (the check below prints nothing), undo it (`rmdir`, or the `mv` reversed), tell the Refiner to ask the Maintainer to run Home migration or Project setup again, and write nothing there.

_Done when:_ the folder exists and `git -C "<folder>" check-ignore .` prints `.`.

## Home migration

Run it only when the Maintainer invokes `/refine migrate` (`migrate` is a reserved first argument), never at the start of a Session: a Session prints the `Note:` line and goes on. Start with `home.sh --migrate`, which prints `State: migrate` for any `generated.by` difference. It applies when `home.sh` prints `State: move` (a refine 0.2.0 home at `docs/refine/`) or `State: migrate` (`generated.by` differs from this skill's version, which only `--migrate` reports, or `workflow.yml` still has `roles:`). On `State: conflict` (both `docs/refine/` and the new home exist), ask the Maintainer which home holds the current values, have them merge by hand and stop; nothing moves. Every value the Maintainer wrote stays byte-identical; only paths, file locations, the `roles:` key rename (step 2b) and missing keys change.

### 1. List the changes and ask

List every move, rename, rewritten path and added key the steps below make, and wait for the Maintainer's yes. A Refiner who is not the Maintainer is told to ask the Maintainer, and nothing is written.

_Done when:_ the Maintainer said yes to the listed changes.

### 2. Move a 0.2.0 home

For `State: move` only:

1. `mkdir -p docs/agents/skill-home && git mv docs/refine docs/agents/skill-home/refine` (an untracked `local/` moves with the folder).
2. `git mv` the contract `README.md` to `AGENTS.md`, and a project `grilling-format.md` to `overrides/grilling-format.md`; set `grilling_format: overrides/grilling-format.md`.
3. Rewrite each path into the old home as the same file's home-relative path: `docs/refine/overrides/explore.md` becomes `overrides/explore.md`, in `workflow.yml`, the Template map and every Override.
4. For a Phase's `override: references/teaching.md`, show the line and the proposed replacement, one top-level `teaching: [correct-me, principles]`, in step 1's list; replace it only on the Maintainer's yes. On no, leave it: `paths.sh` reports it, and the Maintainer resolves it before the next Session.
5. Replace `docs/refine/local/` in `.gitignore` with `docs/agents/skill-home/refine/local/`.

_Done when:_ `docs/refine/` is gone, `git status` shows renames into the home, and `.gitignore` names the new `local/`.

### 2b. Rename `roles:`

When `workflow.yml` has a top-level `roles:` key (written before 0.4.0), rename it to `concerns:` in step 1's list and on the Maintainer's yes only. Keys and lists under it stay unchanged: a project's own role keys are kept as they are. Tell the Maintainer that the default `product` and `engineering` concerns come from `assets/workflow.yml`, and that the project's mapping wins.

_Done when:_ `workflow.yml` has no top-level `roles:` and `home.sh` no longer prints `State: migrate` for it.

### 3. Split a 0.2.0 Template map

When the Template map has no `## Workflows` section, split each entry: its name, signals and extra Must-haves become a workflow (Intent `skip` for a Bug entry, else `interview`); its use case, Template path, issue type, parent rule and domain guidance become a ticket type, whose `Serves:` lists every entry that used it. Entries with the same issue type and Template merge into one ticket type, keeping each parent rule; name each type for its issue type, or ask the Maintainer when issue types do not tell the types apart. Show the split map to the Maintainer before writing it.

_Done when:_ the map has Workflows and Ticket types sections, every old field value appears once in the new map, and `serves.sh` exits 0 for one pair per workflow.

### 4. Add new keys

Diff the seeds in `assets/` against the home. Add each key or Template map field the seeds have and the home lacks, with the seed's default (`models:`, `recommend:`, `teaching:`, `language:` for a 0.2.0 home). Never add a key under `concerns:`, and never add `concerns:` while `roles:` exists (step 2b renames it). Never overwrite a value the Maintainer wrote.

_Done when:_ each seed key exists in the home and the Maintainer's values are unchanged.

### 5. Record the version

Set `generated.by` to this version and refresh `stale_after` by `AGENTS.md`'s interval. Tell the Refiner what changed, in a sentence.

_Done when:_ `home.sh` prints `State: ready` or `State: user-setup`, and `bash <this skill's folder>/scripts/paths.sh docs/agents/skill-home/refine` prints `Paths: ok`.
