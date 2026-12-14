# Setup and update knowledge

This file collects what setting up or updating a repo with `hancrafted` needed beyond the binary. Unit U6i compiles it into the `hancrafted-setup` skill. Every U6 unit appends an entry when it meets a situation, and never edits an earlier one.

## Entry shape

Each entry is a level-3 heading naming the situation, then these fields:

- **Seen in:** the repo and unit, such as `refine-dogfood, U6e`.
- **Signal:** what the binary printed or the agent observed, with the exact output line when there is one.
- **Mechanical:** yes when the binary handles it alone, no when it needs judgment.
- **What to do:** the steps that resolved it, with the commands.
- **Why:** the reason the binary cannot decide it, or the rule that decides it.

## Entries

### A file the user fixed by hand after init conflicts with a newly shipped file

- **Seen in:** refine-dogfood, U6c-4
- **Signal:** `update --check` reports `conflict unknown evals/harness/metadata.pure.ts`; the file was added by hand after the init commit.
- **Mechanical:** no
- **What to do:** compare the hand fix with the shipped file. When the shipped file covers the fix, run `hancrafted update --force=<path>`. When the hand fix must stay, run `--keep=<path>`.
- **Why:** the binary has no base for a file it never wrote, so it cannot tell a fix from an edit.

### A tool-owned config the user edited

- **Seen in:** refine-dogfood, U6c-4
- **Signal:** `conflict edited .fallowrc.json`
- **Mechanical:** no
- **What to do:** read the diff. Move the user's change to its supported home (for `.fallowrc.json`, the zones in harness.config.json, then `npm run gen:fallowrc`), then `--force=<path>`. When no supported home exists, `--keep=<path>` and record why.
- **Why:** an edited tool-owned file is never replaced silently.

### A new template key in a seeded file

- **Seen in:** U6c design Q7, operator decision 2026-12-14
- **Signal:** the update diff shows a key the template has and the seeded file lacks.
- **Mechanical:** no
- **What to do:** decide whether the repo wants the key. Add it by hand with a value that fits the repo, or run `--force=<path>` when the file is still close to the template.
- **Why:** update never adds keys to a seeded file, since it cannot tell a deleted key from a new one.

### An older repo whose saved integrations predate a module split

- **Seen in:** U6d review, assigned to U6c-5
- **Signal:** `delete file:.github/workflows/nightly.yml` on a repo whose saved integrations name `github-ci`.
- **Mechanical:** yes once U6c-5 lands, since update migrates the saved choice
- **What to do:** before U6c-5, run `--keep=.github/workflows/nightly.yml` and add `nightly` to `integrations` in harness.config.json.
- **Why:** the split turned one saved choice into two.

### A repo whose example suite still has the flat cases layout

- **Seen in:** U6e-sync review F2, unit U6e. refine-dogfood has no example suite, so `update --check` there only reports `create file:evals/skills/example/cases/example/example.json`; the flat case below was not run against an older repo.
- **Signal:** an init before this change left `evals/skills/example/cases/example.json` and `tests: file://cases/*.json` in `evals/skills/example/promptfooconfig.yaml`; the template now ships `cases/example/example.json` and `tests: file://cases/*/*.json`.
- **Mechanical:** no
- **What to do:** move the case file with `git mv evals/skills/example/cases/example.json evals/skills/example/cases/example/example.json` (make the folder first), then run `hancrafted update --check` and resolve the config line with `--force=evals/skills/example/promptfooconfig.yaml` when the file still matches the template, or edit `tests:` to `file://cases/*/*.json` and `--keep` it. A suite with other flat case files moves each one to `cases/<suite>/<suite>.json` the same way, where `<suite>` is the case's `metadata.suite`.
- **Why:** update cannot move a file the user may have edited, and the glob and the folder must change together or promptfoo finds no tests.

### The skills installer skips a skill that is already installed

- **Seen in:** refine-dogfood scratch clone, U6c-5
- **Signal:** `npx --yes skills@1.9.1 experimental_install --agent claude-code` prints `32 skills already installed (use --force to reinstall)` after update rewrote a changed skills-lock.json entry; the installed folder keeps the old content.
- **Mechanical:** yes, since update adds `--force` to the install when a lock entry changed (`effect skills experimental_install --force`) and runs it plain when only a folder is missing
- **What to do:** when installing by hand after editing skills-lock.json, run `npx --yes skills@1.9.1 experimental_install --agent claude-code --force`, then `hancrafted update --check`.
- **Why:** the installer restores by folder presence, not by lock entry, so a plain run never picks up a changed ref. A forced run reinstalls every locked skill and was identical to the committed tree on the dogfood clone.

### A skill folder the user edited blocks a reinstall

- **Seen in:** U6c-5 tests
- **Signal:** `conflict edited skill:cleanup` followed by `the installed folder .agents/skills/cleanup differs from what the install wrote`
- **Mechanical:** no
- **What to do:** move the edit to a skill of the repo's own (a folder outside the curated set), or accept losing it and run `hancrafted update --force=skills-lock.json`. To keep the pinned lock entries as they are, run `--keep=skills-lock.json`.
- **Why:** a forced install rewrites every locked skill, so an edit under .agents/skills would be lost silently. The tree digest is recorded at install, and a manifest from before U6c-5 has none, so its first update adopts the folders as the tool's.

### A dev dependency spec the binary ships

- **Seen in:** U6c-5 design decision (dev-dependency rule)
- **Signal:** `replace json:package.json#/devDependencies/fallow` with `effect npm install --save-dev fallow@~3.51.0`, or `conflict edited json:package.json#/devDependencies/fallow`
- **Mechanical:** yes for a range the tool last wrote; no for one the user changed
- **What to do:** a user-chosen range is kept with `--keep=package.json` (it also keeps the scripts), or taken back with `--force=package.json`. A loose dependency such as husky or typescript@7 is added once at the version npm picks and never replaced, and a removal of it is respected (`kept removed json:package.json#/devDependencies/husky`).
- **Why:** an exact spec such as fallow@3.51.0 is not npm's choice: init saves it as `~3.51.0` under save-prefix `~`, so it is tool-owned and bumped by update. A spec with no version or only a major is npm's pick, so the user owns the range.

### A dev dependency the binary no longer ships

- **Seen in:** U6c-5 tests
- **Signal:** `no longer shipped: knip; remove with `npm uninstall knip``
- **Mechanical:** no
- **What to do:** run `npm uninstall knip` when no code imports it, or leave it. The line prints once; the record is dropped.
- **Why:** user code may import the package, so update never uninstalls.

### Saved integrations from before the nightly split

- **Seen in:** U6c-5, repo made by a binary before the CI module split
- **Signal:** `migrated integrations: added nightly, which github-ci wrote as .github/workflows/nightly.yml before the split`
- **Mechanical:** yes; update adds `nightly` after `github-ci` in the saved integrations and keeps nightly.yml
- **What to do:** commit the harness.config.json change with the rest of the update. Drop `nightly` from the saved integrations afterwards to retire the workflow on purpose.
- **Why:** the split turned one saved choice into two, and a missing `nightly` would otherwise read as the user dropping it.

### The tracker labels could not be created by gh

- **Seen in:** refine-dogfood scratch clone, U6c-5
- **Signal:** `effect labels ensure (gh)` then `warning: Could not create the issue-tracker labels with gh (not authenticated, or no GitHub remote).` with the `gh label create` commands
- **Mechanical:** no
- **What to do:** run the printed `gh label create` commands in a repo with a GitHub remote. Update does not repeat them.
- **Why:** GitHub cannot be observed offline, so the manifest records the digest of the label set once update has tried; the digest changes only when the shipped set does.

### Union entries of a manifest that predates union records

- **Seen in:** U6c review, U6c-5 fix
- **Signal:** `kept removed line:.gitignore#coverage/` on the first update after the binary changed, though no one removed the line that day
- **Mechanical:** yes
- **What to do:** nothing when the removal was intended. Run `--force=.gitignore` to put the line back.
- **Why:** a manifest with no union record reads union entries from the init commit, so an entry present then and absent now counts as removed by the user.

### A retired skill leaves its agent link

- **Seen in:** U6c-5
- **Signal:** `delete skill:<name>` and `effect remove .agents/skills/<name>`
- **Mechanical:** yes; update removes the folder and the `.claude/skills/<name>` link that points at it
- **What to do:** commit the deletions. A link for the same skill in another agent folder (not `.claude/skills`) is left, so remove it by hand.
- **Why:** the installer links each skill into the agent folder, and a dangling link breaks the agent's skill scan.

### An installed skill folder the user edited, when the skills install is due

- **Seen in:** U6c-5 review fix (F1), refine-dogfood scratch clones
- **Signal:** `conflict edited folder:.agents/skills/<name>` with `the skills install would put back the version skills-lock.json pins; --force=.agents/skills/<name> takes it`, beside `effect skills experimental_install`
- **Mechanical:** no
- **What to do:** decide what the edit is. An edit to keep: copy the folder to a skill of your own under `skills/<name>` (or a new name) and drop or rename its skills-lock.json entry, then run update again. An edit to drop: run `update --force=.agents/skills/<name>`. A bare `--force` does not take a folder.
- **Why:** skills@1.9.1 `experimental_install` restores every folder whose hash differs from the lock's `computedHash`, curated or not, and it cannot skip one. Update refuses the whole run rather than let the installer revert the edit. When no install is due the edited folder is left alone.

### The tracker labels could not be created by gh (revised)

- **Seen in:** U6c-5 review fix (F4)
- **Signal:** `warning: Could not create the issue-tracker labels with gh ...` on update; `warning: the tracker labels are not created yet (gh could not create them); update retries them with gh` on `--check`
- **Mechanical:** no
- **What to do:** run the printed `gh label create` commands in a repo with a GitHub remote, or authenticate gh and run update again. `--check` exits 0 on this warning alone.
- **Why:** the manifest records `{"pending": digest}` until gh confirms the labels, so every update retries; a repo with no GitHub remote keeps the warning and a gh call per update, never a failing `--check`. This replaces the U6c-5 entry above, which said update does not repeat them.

### A skill folder that holds binary files, or a skills-lock.json entry with an old-style hash

- **Seen in:** U6c-5 review fix (F1), refine-dogfood `to-review` (PNG files)
- **Signal:** `conflict edited folder:.agents/skills/<name>` for a folder nobody edited
- **Mechanical:** no
- **What to do:** run `npx skills experimental_install` once by hand, or run `update --force=.agents/skills/<name>`, so the folder and its lock hash agree. Then report the folder, since update hashes bytes the way skills@1.9.1 does and should not raise this.
- **Why:** update compares the folder with the lock entry's `computedHash` byte for byte. A lock written by an older skills CLI, or a folder it cannot read, reads as modified, which is the safe direction: update refuses instead of letting the installer overwrite it.
