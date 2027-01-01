---
title: Setup and update knowledge
description: 'Every situation in which `hancrafted init` or `hancrafted update` needed a judgment: the signal, what to do and why. Append an entry when you meet a new one, and set `date`.'
type: report
date: 2027-01-01
---

# Setup and update knowledge

This file collects what setting up or updating a repo with `hancrafted` needed beyond the binary. Unit U6i compiled it into the `hancrafted-setup` skill, which was deleted on 2026-12-30. Every U6 unit appends an entry when it meets a situation, and never edits an earlier one.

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
- **Signal:** `no longer shipped: knip; if nothing else uses it, remove with `npm uninstall knip`` (before U6ad: `no longer shipped: knip; remove with ...`)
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

### init on an existing repo meets a file the harness would write that already differs

- **Seen in:** U6c-7 (init-safety and conflicts tests), for U6h
- **Signal:** `init never replaces what a project already has, and these would be replaced:` then `  - knip.json exists`, `  - .claude/rules/<adr>.md exists`, or `  - docs/drive/binding.yml exists and \`node\` would rewrite it`; exit 1, nothing changed
- **Mechanical:** no
- **What to do:** read the existing file against the shipped one (`hancrafted init render` prints it). When the shipped file covers what the project has, move the project's file aside and rerun init. When the project's file must stay, rename it, run init, then `hancrafted update --keep=<path>`. A tool config that holds settings (knip, oxlint, tsconfig) goes to its supported home first (for `.fallowrc.json`, the zones in harness.config.json).
- **Why:** init judges with `decide` and no base, so every differing existing tool file is `conflict unknown`. It has no record of who wrote the file, so it cannot tell a fix from an edit.

### init on an existing repo meets a package.json script or value that differs

- **Seen in:** U6c-7, for U6h
- **Signal:** `package.json: script "test" is "jest", init would set "vitest run"` or `package.json: type is "commonjs", init would set "module"`; the same shape for `.claude/settings.json` keys
- **Mechanical:** no
- **What to do:** decide which side wins. To take the harness script, delete the project's script and rerun init. To keep it, rename the project's script (the harness verbs `verify`, `test`, `lint`, `build` are named by the plan) and make the new name call the old one. `type: commonjs` with JavaScript files in the project means the project is CommonJS on purpose: convert it first or stop.
- **Why:** the only known bases are npm's own placeholders (`type: commonjs` and `main: index.js` when no JavaScript file exists, and the failing `test` script). Anything else is the project's choice and init never replaces it.

### init on an existing repo has a path that is not plain text, or a marker it half matches

- **Seen in:** U6c-7, for U6h
- **Signal:** `<path> exists` for a directory, a binary file or a link elsewhere at a harness path; `managed block: ... unpaired "# harness:begin" / "# harness:end" markers`, or `duplicate ... block markers`, in `.husky/*`, `AGENTS.md` or `CLAUDE.md`
- **Mechanical:** no
- **What to do:** move the directory or file aside. For markers, fix the file by hand so `# harness:begin` and `# harness:end` (or the html pair) each stand alone on a line exactly once, or remove both. A named block (`# harness:begin <name>`) is another block and is left alone.
- **Why:** init matches a marker only as a whole line, so a longer marker line is not ours. A half-written pair of ours means a past run was cut short, and the binary will not guess which text is the block.

### init on an existing repo has devDependencies or skills-lock entries of its own

- **Seen in:** U6c-7, for U6h
- **Signal:** none; init prints no conflict and `npm install` runs
- **Mechanical:** no
- **What to do:** after init, read `package.json` devDependencies and `skills-lock.json` against `hancrafted init render`. Resolve a range the project pinned differently (npm keeps the project's pin only when the spec is satisfied) and remove a duplicate tool such as eslint on purpose, not by init.
- **Why:** dev dependencies and skill entries are not judged as conflicts (`install` and the skills installer decide), so a differing pin is silent. A future init-on-existing flow (U6h) must list them.

### Correction: the signal for a marker init half matches

- **Seen in:** U6c-7 fix round, for U6h
- **Signal:** `init: .npmrc: unpaired "# harness:begin" / "# harness:end" markers` with exit 3, or `init: .npmrc: duplicate "# harness:begin" block markers, refusing to guess which block is ours` with exit 3. Both print under `--dry-run` too. The earlier entry "init on an existing repo has a path that is not plain text, or a marker it half matches" gave the signal as `managed block: ...` and named only `.husky/*`, `AGENTS.md` and `CLAUDE.md`; the line starts with `init: <path>:` and `.npmrc` gets it as well.
- **Mechanical:** no
- **What to do:** as in that entry: fix the pair by hand so each marker stands alone on its line exactly once, or remove both, commit, and rerun init.
- **Why:** exit 3 is init's error exit, not its conflict exit 1, so a wrapper that reads only exit 1 as "conflicts to resolve" treats this as a crash.

### init on an existing repo has a JSON value of another type where the plan nests or lists

- **Seen in:** U6c-7 fix round, for U6h
- **Signal:** `package.json: engines is "node >= 18", init would set {"node":">=24 <25 || >=26"}`, or `.claude/settings.json: permissions.allow is "Bash(make *)", init would set [...]`, or `.claude/settings.json: permissions is "ask", init would set {"allow":[...],"deny":[...]}`; exit 1, nothing written
- **Mechanical:** no
- **What to do:** turn the project's value into the shape the plan uses and keep its meaning: `"engines": "node >= 18"` becomes `"engines": { "node": ">= 18" }` (then judge the node range against the harness one, which init names next run as a differing value); a string `allow` becomes a one-item list; `"permissions": "ask"` becomes `"permissions": { "defaultMode": "default" }` or whatever mode the project meant. Commit and rerun init.
- **Why:** the line names the shallowest key whose type differs; merging under it would drop the project's value, and the binary cannot know what a free-form string meant in the other shape.

### init on an existing repo has a managed block of its own with other text

- **Seen in:** U6c-7 fix round, for U6h
- **Signal:** `.npmrc: the harness:begin..harness:end block holds other text, init would replace it`; exit 1
- **Mechanical:** no
- **What to do:** the project already carries an unnamed harness block, most likely from an earlier init or a copied file. Compare its body with `hancrafted init render` for that file. When the project's lines matter, move them out of the block (above or below the markers), delete the block, commit, and rerun init; init then writes its block beside them.
- **Why:** the binary has no base for a block in a repo it never recorded, so it cannot tell its own older body from the project's edit. The old init (before U6c-7) replaced such a block silently.

### init on an existing repo has a harness.config.json already

- **Seen in:** U6c-7 fix round, for U6h
- **Signal:** none; init exits 0 and leaves the file byte for byte, an older `hancraftedVersion` included
- **Mechanical:** no
- **What to do:** after init, read harness.config.json against `hancrafted init render`: add the keys the new binary expects (`adrPacks`, the setup choices) and set `hancraftedVersion`, or run `hancrafted update` and resolve what it reports.
- **Why:** harness.config.json is a seed: init writes it only when it is missing and judges nothing inside an existing one, since the project owns it.
### A real folder at .claude/skills/<name> of a skill the install restores

- **Seen in:** refine-dogfood repro S1c, U6c-5 second review fix
- **Signal:** `conflict edited folder:.claude/skills/<name>` then `    the skills install would delete it to put a link there; --force=.claude/skills/<name> takes it`
- **Mechanical:** no
- **What to do:** decide whether the copy is the user's own skill. To keep it, move it to a new name (`.claude/skills/<name>-mine`) and commit, then run update. To let the install replace it with the link to `.agents/skills/<name>`, run `update --force=.claude/skills/<name>`. A bare `--force` does not take it.
- **Why:** skills@1.9.1 `createSymlink` removes whatever stands at `.claude/skills/<name>` when it restores that skill. A real folder there was made by hand, since the installer only makes links, and update cannot tell whether it holds work.

### A real folder of a node_modules skill entry the sync would replace

- **Seen in:** U6c-5 second review fix (unit tests; refine-dogfood has no node_modules entry)
- **Signal:** `conflict edited folder:.agents/skills/<name>` with `the skills install would delete it to put a link there`, for an entry whose `sourceType` is `node_modules`
- **Mechanical:** no
- **What to do:** the folder differs from the hash the lock recorded at sync time. Move the edits out (a new skill name), or take it with `update --force=.agents/skills/<name>`. If the package that provided the skill is gone from node_modules, the install also drops the entry from `skills-lock.json`; run `npm install` first when that is not wanted.
- **Why:** every `skills experimental_install` with a node_modules entry runs `experimental_sync`, which links `.agents/skills/<name>` into node_modules and deletes a real folder there, and prunes an entry whose package is gone.

### skills-lock.json is still version 1 when an install is due

- **Seen in:** U6c-5 second review fix (base issue: a v1 lock read every folder as modified)
- **Signal:** `conflict unmigrated file:skills-lock.json` then `    skills-lock.json is version 1, so update cannot tell an edited skill folder from an installed one; run npx skills@1.9.1 experimental_install once ...`
- **Mechanical:** no
- **What to do:** first look for hand edits under `.agents/skills`: `git log --oneline -- .agents/skills` against the commit that installed them. Move any edited folder aside, then run `npx --yes skills@1.9.1 experimental_install --agent claude-code`, commit the migrated lock and the restored folders, put the edits back as a skill of their own, and run update. No `--force` takes this conflict.
- **Why:** a version 1 `computedHash` is the legacy hash. skills@1.9.1 migrates it on its own first install: a folder matching the legacy hash gets the new hash, any other gets an empty hash and is restored. update does not reimplement the legacy hash, so it cannot tell which folders the migration would restore.

### A curated skill the user uninstalled

- **Seen in:** refine-dogfood repro S3, U6c-5 second review fix
- **Signal:** `conflict deleted skill:<name>` on the first update after the user removed the lock entry and the folder
- **Mechanical:** no
- **What to do:** to keep it uninstalled, run `update --keep=skills-lock.json` once and commit; later updates list `kept skill:<name>` and start no install for it. To get it back, run `update --force`.
- **Why:** the removal is the user's choice, recorded per entry; the folder is due only while its entry is in the lock update writes.

### A skill folder that lost its SKILL.md but still holds files

- **Seen in:** U6c-5 second review fix (reviewer repro S4 variant)
- **Signal:** `conflict edited folder:.agents/skills/<name>` for a folder with no `SKILL.md` (or one that is a dangling link)
- **Mechanical:** no
- **What to do:** move the files that are the user's out of the folder and commit, then run update; or take the folder with `--force=.agents/skills/<name>`.
- **Why:** skills@1.9.1 reads the folder as missing and its restore deletes it whole. update calls it modified, so the files are never deleted silently. A `SKILL.md` that is a link out of the folder counts as present, as the real tool reads it, and the folder is then modified.

### npm writes ~ for the dev dependencies the binary installs, whatever the user config says

- **Seen in:** U6c-5 second review fix (finding 7)
- **Signal:** none; `npm install --save-dev --save-exact=false --save-prefix=~ ...` in the install line
- **Mechanical:** yes
- **What to do:** nothing. A user who wants an exact pin writes it in package.json after the install; update keeps a range the user changed (`kept`).
- **Why:** HDEP-002 holds every dependency to `~x.y.z` or exact and makes the project `.npmrc` set `save-prefix=~`, which the binary writes before the first install. The flags make the user's own npm config (`save-exact=true`, or `save-prefix=^` in `~/.npmrc`) unable to turn npm's pick into a caret the project's own rule rejects, for the specs without a version (husky, typescript@7) as for the pinned ones.

### skills-lock.json is still version 1 when an install is due (revised)

- **Seen in:** U6c-5 third review fix (reviewer repro N3); replaces the entry of the same name above
- **Signal:** `conflict edited folder:.agents/skills/<name>` for the folders the user edited, and no other folder line, while the lock says `"version": 1`
- **Mechanical:** no
- **What to do:** treat it like an edited folder under version 2: keep the edit as a skill of its own and commit, or take the folder with `update --force=.agents/skills/<name>`. The install then migrates the lock to version 2. Do not run `npx skills@1.9.1 experimental_install` by hand first: it restores every edited folder without asking.
- **Why:** update now reads each folder under a version 1 lock by the legacy hash skills@1.9.1 migrates it with, so it finds exactly the folders the migration would restore.

### A skill whose lock key is not its folder name

- **Seen in:** U6c-5 third review fix (reviewer repro N2: `npx skills add` of a skill named `Deploy Helper`)
- **Signal:** a lock key with capitals, spaces or other characters, and its folder at `.agents/skills/<lowercase-hyphen name>` or `.claude/skills/<lowercase-hyphen name>`; a conflict line names that folder, not the key
- **Mechanical:** no
- **What to do:** use the path the conflict line prints in `--force=`; the lock key is never a path.
- **Why:** skills@1.9.1 installs a key in `sanitizeName(key)`: lowercase, every run of characters other than a-z, 0-9, `.` and `_` as one `-`, no leading or trailing `.` or `-`. Keys that differ only in case share a folder, so update does not prune a folder another key still installs.

### A .claude/skills/<name> link that points at a folder of the user's own

- **Seen in:** U6c-5 third review fix (reviewer repro N1)
- **Signal:** `conflict edited folder:.claude/skills/<name>` where `.claude/skills/<name>` is a link, not a folder
- **Mechanical:** no
- **What to do:** to keep pointing the agent at your own folder, uninstall the skill from the lock (`--keep=skills-lock.json` keeps the removal) or keep the folder under another name. To let the install link it back, run `update --force=.claude/skills/<name>`; the folder the link pointed at is left as it is.
- **Why:** the install replaces anything at `.claude/skills/<name>` that does not resolve to `.agents/skills/<name>`. Only the link is lost, but the user set it up on purpose, so update asks first.

### npm writes ~ for the dev dependencies the binary installs, whatever the user config says (revised)

- **Seen in:** U6c-5 third review fix (finding 7); corrects the Why of the entry of the same name above
- **Signal:** none; `npm install --save-dev --save-exact=false --save-prefix=~ ...` in the install line
- **Mechanical:** yes
- **What to do:** nothing, as before.
- **Why:** two reasons, one per flag. `--save-prefix=~` makes a spec without a version (husky, typescript@7) land as `~x.y.z`, which HDEP-002 asks for, not the user's `^`. `--save-exact=false` keeps a pinned range spec as the range: with `save-exact=true` npm writes the resolved version over `~x.y.z`, every later update reads that as changed and installs again, and update never converges.

### update --force --keep=skills-lock.json under a version 1 lock refuses a .claude/skills copy

- **Seen in:** U6c-5 fourth review fix (reviewer repro N4g)
- **Signal:** `conflict edited folder:.claude/skills/<name>` from `update --force --keep=skills-lock.json` while `skills-lock.json` says `"version": 1`, for a skill whose `.agents/skills/<name>` you never edited
- **Mechanical:** no
- **What to do:** run `update --keep=skills-lock.json` without the bare `--force`: the lock stays version 1 and the install restores only missing folders. Or move your copy into a skill of its own, or take it with `--force=.claude/skills/<name>`.
- **Why:** the bare `--force` takes the seed to version 2 while `--keep` holds every entry with its version 1 (legacy) hash. skills@1.9.1 reads a legacy hash in a version 2 lock as a mismatch and restores the folder, which replaces whatever stands at `.claude/skills/<name>`. Update judges each folder against the lock it is about to write, so it names the copy first.

### A version 1 skill folder reads as edited in one shell and not in another

- **Seen in:** U6c-5 fourth review fix (finding 2)
- **Signal:** `conflict edited folder:.agents/skills/<name>` under a version 1 lock for a folder you never touched, whose file names hold letters outside a to z (å, ä, ö, ı, ch), and the conflict comes and goes with `LC_ALL`, `LC_MESSAGES` or `LANG`
- **Mechanical:** no
- **What to do:** run update with the locale the skill was installed under, for example `LANG=sv_SE.UTF-8 hancrafted update`; once the lock is version 2 the locale no longer matters.
- **Why:** the version 1 hash sorts file paths with node's `localeCompare`, and node takes its locale from the first of `LC_ALL`, `LC_MESSAGES` and `LANG` that is set. The skills installer and update both read the folder that way, so the same folder hashes differently in two locales. A malformed `LANG` (one with spaces, for example) can crash node itself (exit 139), and then the install fails and update puts the tree back.

### A JSON file that is not an object, or does not parse

- **Seen in:** U6c-6 review (fix round 4, added scope 2)
- **Signal:** `conflict reshaped` on every part of one file, each with `<file>: the root holds <value>, not an object` or `<file> is not valid JSON; update writes into it only once it parses`
- **Mechanical:** no
- **What to do:** edit the file back to a JSON object, then run update. `--keep=<file>` also clears it, but holds every tool part of the file (22 records for package.json) until `--force=<file>` takes them back.
- **Why:** update writes below a JSON root only into an object. No `--force` can write into an array, a string or text that does not parse, so every mode exits 1 instead of crashing with exit 3.

### A plant run prints put back: <file>

- **Seen in:** U6c-5 fourth review fix (finding 3)
- **Signal:** `put back: <file>, an untracked file the plant or its check changed` on stderr during a planted-reds run
- **Mechanical:** yes
- **What to do:** nothing; the file holds what it held before the plant. If the line repeats for a file you are editing, finish the edit before running plants.
- **Why:** plant.sh copies every untracked file before a plant and puts back any that the plant or its check changed or removed, since the revert itself only touches tracked files and files the plant added.

### Two conflicts need two paths in one flag

- **Seen in:** refine-dogfood scratch clone, U6e rehearsal
- **Signal:** `update --force=.fallowrc.json --force=evals/harness/metadata.pure.ts` prints `replace file:evals/harness/metadata.pure.ts`, `conflict edited file:.fallowrc.json` and `nothing was changed`: only the last `--force=` counts.
- **Mechanical:** no
- **What to do:** name every path in one flag, comma-separated: `hancrafted update --force=.fallowrc.json,evals/harness/metadata.pure.ts`. The same holds for `--keep=`.
- **Why:** the usage line takes `--force[=<path>[,<path>...]]`; a repeated flag replaces the earlier value without a warning (defect F21 of the U6e rehearsal).

### A hand-vendored kit file whose shipped version drops functions

- **Seen in:** refine-dogfood scratch clone, U6e rehearsal
- **Signal:** `conflict unknown file:evals/harness/metadata.pure.ts` with a diff that removes `runMetadata`, `changedFiles` and `runFailure` and imports `./tool-call.types.ts` instead of `./ports.ts`.
- **Mechanical:** no
- **What to do:** `grep -rnE "runMetadata|changedFiles|runFailure" evals skills`. When only the file itself names them, take it with `--force=<path>`, then delete the vendored `evals/harness/ports.ts` once nothing imports it.
- **Why:** the binary has no base for a file it never wrote, so it cannot tell whether user code calls what the shipped file leaves out.

### The skills .gitignore line hides a suite's fixture sessions

- **Seen in:** refine-dogfood scratch clone, U6e rehearsal
- **Signal:** a commit that adds evals/skills/refine fails in the hook's snapshot with 24 `fixtures.test.ts` failures (`phase.sh reads its Session at Phase ...`); `git check-ignore -v` on a fixture file prints `.gitignore:6:.scratch/`.
- **Mechanical:** no
- **What to do:** add `!evals/skills/*/fixtures/*/.scratch/` to .gitignore and commit it before the suite. Update keeps the line; a third update changes nothing.
- **Why:** init's skills integration writes `.scratch/` with no leading slash for the refine work area at the root, so git also ignores every fixture folder of that name (defect F19 of the U6e rehearsal).

### Rubric live tests copied from packages/eval

- **Seen in:** refine-dogfood scratch clone, U6e rehearsal
- **Signal:** `verify push` fails in knip and boundaries with 4 unresolved imports of `../../../../../harness/testing/rubric-judge.ts` from `graders/llm-judge/*/rubric.live.test.ts`.
- **Mechanical:** no
- **What to do:** `git rm evals/skills/refine/graders/llm-judge/*/rubric.live.test.ts`; keep rubric.md and examples/, which the eval reads.
- **Why:** the helper stages a judge shim against the cli checkout through workspace packages, and no kit ships it; the tests run only under EVALS_LIVE.

### Run refine offline before a paid run

- **Seen in:** refine-dogfood scratch clone, U6e rehearsal
- **Signal:** `hancrafted eval refine` exits 1 with `set EVALS_LIVE=1 to opt in`.
- **Mechanical:** yes once a stand-in exists
- **What to do:** copy `scripts/claude-stand-in.mjs` from the cli repo to `.scratch/claude-stub.mjs`, make it executable, and per case run `echo <id> > .scratch/case-id; EVALS_CLAUDE_BIN=$PWD/.scratch/claude-stub.mjs hancrafted eval refine -- --filter-providers '^claude$' --filter-metadata id=<id>`. Each case should pass pass^3 on its known-good round; `STUB_ROUND=bad` should fail it. Read the report rows, not the exit alone.
- **Why:** a stand-in proves the provider paths, fixtures and graders without spending runs. `hancrafted eval` exits 0 when the filters select no row (defect F22), so a typo in a filter looks green.

### The example skill update writes is ungoverned

- **Seen in:** refine-dogfood scratch clone, U6e rehearsal
- **Signal:** `hancrafted markdown check --each skills` exits 0 and lists `"ungoverned": ["skills/example"]`.
- **Mechanical:** no
- **What to do:** nothing for the gate. To govern it, give skills/example its own markdown-harness.config.yaml. Removing the example was not tried in U6e; update reports a deleted tool file as a conflict, so expect to settle it with `--keep=<path>`.
- **Why:** update never writes a per-skill markdown config (design-ADR 0012), and the example ships without one.

### An older init's unanchored .scratch/ line in .gitignore

- **Seen in:** a frozen init (current-92d8c980) updated by the U6k binary, scratch dir; refine-dogfood carries the same line with its F19 `!` line
- **Signal:** `hancrafted update --check` exits 1 with `create line:.gitignore#/.scratch/`; after `update`, `.gitignore` holds both `.scratch/` and `/.scratch/`, and `git check-ignore -v evals/skills/<skill>/fixtures/<case>/.scratch/...` still prints `.gitignore:<n>:.scratch/`.
- **Mechanical:** no
- **What to do:** run `hancrafted update` and commit, then delete the old `.scratch/` line by hand and commit. `update --check` stays 0 and prints nothing about the old line. A repo that added `!evals/skills/*/fixtures/*/.scratch/` (F19) can drop that line once the old one is gone. Check with `git check-ignore -v` on a fixture file (exit 1) and on `.scratch/<file>` at the root (exit 0).
- **Why:** a `.gitignore` line is a union part, which update adds and never removes (ARCH-008, "union cannot shrink"); the old line may be one the user relies on, so the binary cannot tell it may go.

### A repeated --force=<path>, or a bare --force beside one

- **Seen in:** refine-dogfood scratch clone (U6e F21); fixed in U6k
- **Signal:** with the U6k binary, `update --force=a --force=b` takes both paths, as `--force=a,b` does. `update --force --force=a` exits 2 with `update: a bare --force and --force=<path> cannot be given together`.
- **Mechanical:** yes
- **What to do:** repeat `--force=<path>` or use the comma form. To take tool conflicts and also a union entry, kept part or skill folder on some path, name every conflicting path in `--force=`: a named path takes its tool conflicts too, and update writes nothing while any conflict stands, so `--force=<path>` alone first does not work.
- **Why:** a bare `--force` and `--force=<path>` reach different refusals (ARCH-009 §1), and before U6k the last one silently dropped the other.

### hancrafted eval exits 1 when the filters select no row

- **Seen in:** fake-cli suite, U6k (U6e F22)
- **Signal:** `hancrafted eval <skill> -- --filter-metadata id=NO-SUCH-CASE` prints `no results in this run.` in the report, then `no row ran: the filters passed to promptfoo selected no case, so this run checks nothing; check the --filter-* values` on stderr, exit 1.
- **Mechanical:** yes
- **What to do:** fix the `--filter-*` value. A run with rows still needs its row count read against the suite (cases × repeats × providers), since a filter that selects some but not all rows still exits 0 when they pass.
- **Why:** a run that checks nothing is not a pass; 1 is the code eval returns for a run that did not pass.

## refine Project setup and the anchored .scratch line (U6k review)

- Situation: init now writes `/.scratch/` (anchored), so eval fixtures that hold a `.scratch/` folder stay tracked. refine's Project setup once appended an unanchored `.scratch/` when `grep -x` did not find that exact line, which undid the anchor.
- What to do: refine setup now writes `/.scratch/`. In a repo that already holds the old unanchored `.scratch/` line, delete it by hand after `update` has added `/.scratch/`; update never removes a `.gitignore` line (union cannot shrink). A `!` line added as a hand fix (refine-dogfood F19) can go once the old line is gone.
### A repo with a hand-written harness.config.json and no manifest

- **Seen in:** U6g, scratch clone of the cli repo
- **Signal:** `hancrafted update` on a repo with no `.hancrafted/manifest.json` and a config nobody generated would read the first commit that holds `harness.config.json` as init's output (ARCH-011), so hand-written files read as shipped text and are replaced silently.
- **Mechanical:** no
- **What to do:** run `hancrafted update --adopt` on a clean tree. It reads no git history and writes nothing; it prints `match`, `differs` or `missing` per part with the diff under each `differs`, and after each `differs` or `missing` key what the recording run does: `answer with --keep=<path> or --force=<path>` for a part that needs an answer, `a seed, left as yours and not recorded`, `created`, or `conflict edited folder:<path>, answer with --force=<path>` for a hand-written skill folder. The last line ends `; A to answer`. Answer each `answer with` line: `update --adopt --keep=<path>,...` for each part you own, `--force=<path>` for each one to replace with the shipped text. With `0 to answer`, `update --adopt --force` records the manifest. Commit the result; the next `update` is plain.
- **Don't:** use `update --adopt --force=.none` to list the parts to answer. It refuses only when some tool part differs; with nothing to answer it is an ordinary write run, so it creates the missing parts, runs npm and gh, and records the manifest (U6g fix round, probe P6: exit 0, 3 files written). Read the `answer with` lines of the bare report instead.
- **Why:** a differing seed is left as yours and never recorded; a missing part is created by the recording run, except a tool part on a path `--keep` names, which is recorded `kept` and not created; a `--keep` on `package.json` holds every tool part of that file (ARCH-009), so scripts and dev dependencies the binary would add there are not added. A dev dependency present at a range of your own is recorded as present, so removing it later reads as yours and update does not install it again.

### Real npm runs during an adopt

- **Seen in:** U6g scratch proof
- **Signal:** the recording run prints `effect npm install --save-dev vite@latest husky@latest lint-staged@latest` and installs them.
- **Mechanical:** yes
- **What to do:** run the adopt on a clean tree you can discard, review `git diff package.json package-lock.json`, and keep the dev dependencies the shipped hooks and lint-staged config need.
- **Why:** a dev dependency the repo lacks is a missing union part, and the effect follows state (ARCH-012 §1.4).

### A manifest an adopt recorded before the U6g fix round

- **Seen in:** U6g fix round, review probe P1 on a scratch clone of the cli repo
- **Signal:** the manifest holds fewer `union` records than the parts the binary ships (10 of 17 in the cli repo); after the user removes a dev dependency the adopt found at their own range, `update --check` exits 1 with `create json:package.json#/devDependencies/<name>` and `effect npm install --save-dev <name>@...`.
- **Mechanical:** yes
- **What to do:** run a plain `hancrafted update` with a binary from the fix round on, on a clean tree, before removing anything. It prints `record .hancrafted/manifest.json`, records every present union part by its shipped digest, and exits 0; commit the manifest. If a dev dependency was already removed and is about to be installed again, put it back first, run the update, then remove it; the next `update --check` reads `kept removed`.
- **Why:** an adopt has no base, and before the fix a present union part with no base was left unrecorded, so a later removal read as never added. ARCH-013 §4.2 records it as init does, in every update.

### The bare adopt report says which parts need an answer

- **Seen in:** U6g fix round, review probes P2 and P6
- **Signal:** the last report line ends `; A to answer`; each line that needs one says `answer with --keep=<path> or --force=<path>`, or `answer with --force=<folder>` for a hand-written skill folder (`conflict edited folder:<folder>`).
- **Mechanical:** yes
- **What to do:** collect the paths from the `answer with` lines and decide each: keep it as yours or take the shipped text. A hand-written skill folder takes only `--force=<folder>`, which replaces it, so move a skill of your own to another name first. With `0 to answer`, run `update --adopt --force`.
- **Why:** `differs` alone mixes seeds, which update leaves, with tool parts, which it refuses; the note reads the decision a write run with no flags would make.

### Where the union presence record is decided

- **Seen in:** U6g closing review
- **Signal:** an older entry or note points at ARCH-013 §4.2 for the rule that any update records a present union part by its shipped digest.
- **Mechanical:** no
- **What to do:** read the rule as Proposed Amendment 4 in ARCH-013, which adds it to ARCH-006 §2.1 when the operator accepts ARCH-013. ARCH-013 §4.2 now only points there. The behavior is unchanged.
- **Why:** an every-update rule is not an adopt decision, and ARCH-006 §2.1 as accepted allows no digest of text other than the shipped text, so the presence marker belongs in ARCH-006.

### Reading answer notes and block notes in an adopt report

- **Seen in:** U6g closing review, probe P2 and the adopt proof
- **Signal:** a skill line reads `missing skill:<name>; conflict edited folder:<folder>; answer with --force=<folder>`; a block line reads `missing block:<file>#...; created, a block in <file>, unless --keep=<file> holds its file`.
- **Mechanical:** yes
- **What to do:** count `; answer with --` notes, not lines: one skill line can hold two folder notes, and the `A to answer` count matches the notes. A `created, a block in <file>` part is written into a file that is already there and is yours around the block; `--keep=<file>` stops it.
- **Why:** before the closing round a skill line used `, answer with`, so a count of `; answer with` lines missed it, and a block report did not say that the file already exists.

### `update --adopt --check` is a usage error, with or without --keep or --force

- **Seen in:** U6g closing review
- **Signal:** `update: --adopt takes no --check: a bare --adopt already writes nothing, and --keep or --force make it a write run`, exit 2.
- **Mechanical:** yes
- **What to do:** drop `--check`. Run a bare `update --adopt` to see the report, then the run with your answers.
- **Why:** a bare adopt is already a dry run, and an adopt with answers records the manifest, so no adopt has a check mode.

### Adopting a repo with a hand-written harness.config.json: declare the whole integration list

- **Seen in:** U6f rehearsal on a scratch clone of this repo
- **Signal:** `update --adopt --keep=<paths>` exits 2 with `--keep names <paths>` for files the keep list was derived from, after you added `"integrations": ["github-ci"]` alone.
- **Mechanical:** no
- **What to do:** a declared `integrations` list replaces the inference from the tree. Run a bare `update --adopt` first and read `inferred integrations: ...`. Then judge each inferred integration by what it would write (see the entries below on husky, agent-docs and fallow), and write the list you keep plus the one you add into `harness.config.json` before the keep run.
- **Why:** with only `github-ci` declared, no oxlint, vitest or knip part exists, so every keep path for them names nothing. Inferred is not the same as wanted: an integration can be detected from a tool the repo uses in its own way.

### A clone of the repo reads origin/HEAD as the base branch

- **Seen in:** U6f rehearsal
- **Signal:** the shipped `.github/workflows/ci.yml` triggers on a feature branch name, and the bare adopt report shows `baseBranch` differing in the shipped `harness.config.json` seed.
- **Mechanical:** yes
- **What to do:** detection takes the base branch from `refs/remotes/origin/HEAD`, else `init.defaultBranch`, else `main`; it never reads the declared `baseBranch`. In a scratch clone run `git remote set-head origin -d` (or set it to the real default branch) before the adopt, and check `on.push.branches` in the written workflow.
- **Why:** `git clone` of a local worktree points origin/HEAD at the worktree's branch. A todo unit tracks reading the declared `baseBranch` first.

### Declaring husky on a repo whose hooks already run a check

- **Seen in:** U6f, first attempt, found in independent review; fixed in U6m and U6n
- **Signal:** `.husky/pre-commit` ends in a `# harness:begin checks` block whose first line does not read the status of the line before it (`hancrafted_status=$?; case $- in ...`), placed after the repo's own check line, and a commit that fails that check is no longer refused. Or `.husky/pre-push` holds `npx tsc --noEmit`, and a clean push fails on an unrelated untracked file.
- **Mechanical:** yes
- **What to do:** run `hancrafted update` with a binary that has U6m and U6n. It replaces an unedited block (`replace block:.husky/pre-commit#checks`) and, when `verify` is not declared, deletes the old pre-push block (`delete block:.husky/pre-push#checks`). A block you edited is a conflict; take the shipped text with `--force=.husky/<hook>`. Then prove it in a scratch clone: a commit that stages a type error exits non-zero, and so does a push of a failing commit to a bare remote.
- **Why:** when git runs the hook file itself (core.hooksPath set to `.husky`), it runs it with `/bin/sh` and no `-e`, so the exit code is the last command's. The block now opens with a guard that, unless the shell runs with `-e`, exits with the status of the line before it, and each of its commands ends in `|| exit $?`. Under husky's runner (`sh -e`) the guard stands aside, since a failing plain command has already stopped the hook and a `cond && cmd` setup line that returns 1 must not. The same rule means a check written as `cmd && x` above the block is not caught under `sh -e`: write it as `cmd` alone or `cmd || exit $?`. On a Windows checkout made before `.husky/* text eol=lf` was added, the hooks stay CRLF and exit 2 until they are checked out again: run `git add --renormalize .husky`, or `git rm --cached -r .husky && git checkout -- .husky`. `set -e` inside the block would not help, since the earlier line has already run. A setup line just above the block must exit 0 under plain `sh`.

### Declaring husky on a repo that runs verify from its own hook lines

- **Seen in:** U6m and U6n dogfood on a scratch clone of the cli repo
- **Signal:** with `husky` declared and `verify` not, `update` creates `.lintstagedrc.json` and a pre-commit block that runs lint-staged, and one commit log shows lint-staged twice: `✔ lint-staged` inside `verify:commit`, then `Running tasks for staged files` from the block. With `knip.json` and `package.json` kept, a push then fails `knip` with `Unused devDependencies` naming `husky`.
- **Mechanical:** no
- **What to do:** leave `husky` out of `integrations`, and keep `"huskyHooks": []`, while the hook lines run verify themselves. Declare `verify` and `husky` together only when the hooks may call `hancrafted` from PATH.
- **Why:** `verify commit` runs lint-staged itself once `.lintstagedrc.json` exists, and without `verify` the shipped pre-commit block is lint-staged.

### agent-docs is inferred on a repo that writes its own agent docs

- **Seen in:** U6f, first attempt
- **Signal:** `inferred integrations: ... agent-docs ...`; the adopt writes `docs/agents/*`, `CODING_STANDARDS.md` and a `labels` record, and warns `the tracker labels are not created yet`.
- **Mechanical:** no
- **What to do:** read the written docs against `AGENTS.md`. When they contradict it, leave `agent-docs` out of `integrations`. With it declared, the next `update` run with an authenticated `gh` creates the tracker labels on the repo's GitHub remote, a public write for a public repo.
- **Why:** the binary cannot tell whether the repo's own agent guide already covers what agent-docs ships.

### fallow with the hmod pack writes files a hand-written fallow config never reads

- **Seen in:** U6f
- **Signal:** the bare adopt reports `missing file:harness-hmod.rulepack.json` and `missing file:.fallowrc.classifiers.json` while `.fallowrc.json` is kept.
- **Mechanical:** no
- **What to do:** check whether the kept `.fallowrc.json` names `./harness-hmod.rulepack.json` in `rulePacks` and whether the `boundaries` script runs `--config .fallowrc.classifiers.json`. When neither does, leave `fallow` out of `integrations`.
- **Why:** both files are read only by the shipped `.fallowrc.json` and `boundaries` script, so with those kept they are dead files.

### An integration ships a dev dependency with no version

- **Seen in:** U6f
- **Signal:** `missing json:package.json#/devDependencies/vite; created` in the bare report, and the keep run's effects line runs `npm install --save-dev ... vite`.
- **Mechanical:** no
- **What to do:** when the lockfile already resolves the package, add it to `devDependencies` at `~<the locked version>` and run `npm install --package-lock-only` before the adopt. The part then matches and the adopt runs no npm. Check `git diff package-lock.json` changes no `version` field.
- **Why:** a spec with no version is a union part installed at the version npm picks, which is the newest release, and that moves the lockfile.

### CI should run the binary built from the commit, not the pinned release

- **Seen in:** U6p, the cli repo (no release asset exists, and the release is last version's `verify`)
- **Signal:** the generated workflows install `hancrafted` from `releases/download/v<hancraftedVersion>/hancrafted-linux-x64`, so CI checks the repo with an older binary, or fails with HTTP 404 while no release exists.
- **Mechanical:** no
- **What to do:** add `"ciBinary": { "command": "<one-line shell command>", "path": "<repo-relative file>" }` to `harness.config.json`, where the command builds a linux-x64 hancrafted at the path (this repo: `npm run -s build:bin:linux-x64`, `dist/hancrafted-linux-x64`), then run `hancrafted update`. ci.yml, nightly.yml and eval.yml gain a `binary` job (node, bun 1.3.14 through a SHA-pinned `oven-sh/setup-bun`, the command, an artifact upload) and every other job downloads the artifact and installs it through `HANCRAFTED_BINARY`. Remove the key and run `update` to go back to the release download. The path must be relative with no `..`, the command one line; a bad key stops `update` with exit 2 naming `"ciBinary"`. The command must run on the runner after `npm ci` and produce an ELF x86-64 file.
- **Why:** the binary cannot know how a repo builds itself, so the operator declares it; the key is a user choice kept in `harness.config.json`, while the workflow files stay tool parts that `update` replaces. Also since U6p the build job always runs (with no `buildScript` and no build-plan step it passes and prints only `✔ verify:build: PASS`), so an adopter with a `build:bin`-style script and no `build` script now gets its build lane in CI.

### Two `bun build --compile` steps in one verify phase can write each other's binary

- **Seen in:** the cli repo, U6l (bun 1.3.14, darwin arm64)
- **Signal:** a build step passes but leaves no binary, or leaves a corrupt binary, with mode 0777 or even the other target's size (here a 92752752-byte Mach-O `dist/hancrafted` beside a failed linux step that printed `Error initializing ELF file: error.InvalidElfFile` and `failed to get path for fd: FileNotFound`); a rerun passes.
- **Mechanical:** no
- **What to do:** put each `bun build --compile` step of a plan in its own phase, and keep a check that fails when one phase holds two (this repo: the `no two bun compiles in one phase` test in `packages/cli/src/lib/repo-plans.test.ts`). Running each compile from its own working directory also removes the race, but bun then embeds other relative module paths, so the binary changes.
- **Why:** bun writes the compile to a temp file in the working directory named `.<hex wall-clock time>-<per-process counter>.bun-build`. The counter starts at 0 in every process and the macOS clock has microsecond steps, so two compiles that reach that call in the same microsecond pick the same name. The second `clonefile()` then fails with EEXIST, bun opens the existing file without `O_EXCL`, both processes write one inode, and the first rename takes it. No bun flag moves the temp file. A repro of 16 concurrent compiles per round broke 12 of 480 outputs, against 0 of 480 run one at a time and 0 of 320 run concurrently in separate folders.

### init on an existing repo: judge first, keep what the project owns, then write

- **Seen in:** U6h, scratch clone of the skills repo (ESLint, Prettier, archgate, `tools/verify`, a committed `.agents/skills`, three workflows, a `skills-lock.json` of 32 entries)
- **Signal:** `hancrafted init --check --integrations=verify,markdown-harness,skills,github-ci,nightly,trivy` prints `note: ESLint config at eslint.config.mjs stays as it is`, then `init never replaces what a project already has, and these conflicts stand:` and one `conflict unknown <part>` block with a diff per part (27 `skill:<name>`, `file:.github/workflows/ci.yml`, `file:.github/workflows/nightly.yml`, `json:package.json#/scripts/check:docs`, `.../verify`, `.../verify:commit`); exit 1, nothing written. This replaces the signal lines of the six earlier "init on an existing repo" entries (`knip.json exists`, `package.json: script "test" is ...`, `<path> exists`): the conflicts now read like update's.
- **Mechanical:** no
- **What to do:** run `init --check` with the integrations the repo wants (`--integrations=` takes ids, so a repo that keeps ESLint and Prettier leaves out oxlint and oxfmt), read each conflict, then run `init --integrations=<ids> --keep=<paths>` with a comma list: `--keep=skills-lock.json,.github/workflows/ci.yml,.github/workflows/nightly.yml,package.json` was the whole list for the skills clone. Commit the result (init leaves the tree dirty by design), then `hancrafted update --check` (exit 0) and `hancrafted verify push`.
- **Why:** init judges with update's decision table and a base of nothing, so every differing part is `unknown`. `--keep` records a part as kept, as update does; init has no `--force`, since replacing a project's own workflow is the operator's call.

### init --keep runs none of the plan's commands

- **Seen in:** U6h
- **Signal:** after `init --keep=...` there is no `.husky/_`, no `docs/drive/*` and the skills install did not run beyond what update's effects do; `harness.config.json`, `.hancrafted/manifest.json` and the created parts are written.
- **Mechanical:** no
- **What to do:** run `npm install` (its `prepare` script runs husky when the project has one), and run `drive setup` or `npx husky` by hand when the project wants them. An init with no `--keep` runs every command as before.
- **Why:** a keep sends the proposal to update's writer, which has effects (npm install of dev dependencies, the skills install, labels) and no command step.

### Scratch clones keep the repo's own hooks

- **Seen in:** U6h
- **Signal:** `git commit` in a scratch clone of a husky repo runs that repo's `verify:commit` (minutes), and `--no-verify` is refused by this session's guard.
- **Mechanical:** yes
- **What to do:** in the scratch clone only, `git config core.hooksPath /dev/null`, then commit. The harness hooks are not what the rehearsal proves; `hancrafted verify push` is.
- **Why:** `npm ci` runs `prepare`, which points `core.hooksPath` at `.husky/_`.

### `markdown check --each skills` fails in the skills repo before and after init

- **Seen in:** U6h, skills clone at 4b5b1af
- **Signal:** `hancrafted markdown check --each skills` exits 1; the run for `skills/learnings` says `"governsNothing": true` (`skills/to-review` exits 0, five skills list as `ungoverned`).
- **Mechanical:** no
- **What to do:** nothing in init. The exit is the same on the untouched commit. The cause is `skills/learnings/markdown-harness.config.yaml`, which governs the learnings stores under `docs/agents/skill-home/learnings/<skill>`, not a file in the skill. Renaming it clears the exit (measured: exit 0 on a copy), but SKL-001 `skill-allowed-layout` then fails archgate, and six other files (package.json `check:docs`, drive's setup tests, learnings' SKILL.md and write.pure.ts) name the old path. Options: (a) `--each` stops failing a skill config that governs nothing; (b) the store config moves under `assets/` and its callers follow; (c) the skills repo keeps the exit and drops `--each` from its gate.
- **Why:** the per-skill rule of design-ADR 0012 reads every `skills/<name>/markdown-harness.config.yaml` as the skill's own, and a store config in that name is not.

### A skills-lock.json that pins other commits conflicts per skill

- **Seen in:** U6h, skills clone (32 entries, `markdown-harness` among them)
- **Signal:** `conflict unknown skill:<name>` for each entry that differs from what the binary pins, `missing`/`create` for the curated ones the repo lacks (`cleanup`, `commit`, `drive`, `learnings`, `to-review` are the repo's own local skills).
- **Mechanical:** no
- **What to do:** `--keep=skills-lock.json` keeps every entry as the project pins it; the repo's own lock and `.agents/skills` stay and no install runs (`0 effect(s)`). Take a pinned skill by deleting its entry first, so init writes the shipped one.
- **Why:** skill entries are tool parts judged by the installed hash; a repo that pins another commit cannot be told apart from an edit.

### init on a repo that already has its own CI, scripts and pinned skills needs an explicit --integrations and --keep

- **Seen in:** U6h, skills clone at 4b5b1af
- **Signal:** `init --check` exits 1 listing `conflict unknown` for every skill the lock pins differently, `.github/workflows/ci.yml`, `.github/workflows/nightly.yml` and the `check:docs`, `verify` and `verify:commit` scripts. With `--integrations` unset, `init --yes` also wants every integration (vitest, knip, oxlint config and more) and conflicts on their files.
- **Mechanical:** no
- **What to do:** choose the integrations the repo lacks (`--integrations=markdown-harness,verify,skills,github-ci,nightly,trivy`), run `init --check` with the same list, and name each conflicting file in `--keep`. The run ends with 12 changes, 0 effects, 0 conflicts. Run `npm ci` after any `git reset` in the clone: `verify push` refuses a stale node_modules.
- **Why:** init has no `--force`; replacing an adopter's own workflow or script is the operator's call, and keep is the only way through.

### A local core.hooksPath set to /dev/null in a scratch clone stops a later init with husky

- **Seen in:** U6i review
- **Signal:** after `git config core.hooksPath /dev/null` in a clone, as "Scratch clones keep the repo's own hooks" advised, `init` with `husky` prints `conflict hooks core.hooksPath`, since the value is repo-local and is not `.husky/_`.
- **Mechanical:** no
- **What to do:** never set `core.hooksPath` in the clone, and let the repo's own hooks run on each commit; the rehearsal then proves they pass. Where a value is already set, run `git config --local --unset core.hooksPath` before init. This replaces the hooks advice of "Scratch clones keep the repo's own hooks".
- **Why:** the hooksPath refusal (`packages/init/src/command/hooks-path.pure.ts`) reads any repo-local value other than husky's own as the project's hooks.

### Correction: init reports a half or doubled marker pair as a conflict with exit 1

- **Seen in:** U6i second fix round (measured on a scratch repo with the U6h binary)
- **Signal:** `conflict unknown block:.npmrc#`, whose diff's current side is `(cannot be read: .npmrc: unpaired "# harness:begin" / "# harness:end" markers)` or `(cannot be read: .npmrc: duplicate "# harness:begin" block markers, refusing to guess which block is ours)`, exit 1, under `--check` as well. Since U6h judges init through update's decision table, the line is no longer `init: <path>: ...` with exit 3, as "Correction: the signal for a marker init half matches" said.
- **Mechanical:** no
- **What to do:** as before: fix the pair by hand so each marker stands alone on its line exactly once, or remove both, commit, and rerun init.
- **Why:** a wrapper that read exit 3 as this case now sees an ordinary conflict exit; the fix by hand is unchanged.

### init in a subfolder of a repository whose root runs husky conflicts on core.hooksPath

- **Seen in:** U6w review
- **Signal:** init with `husky`, run in `<folder>` below the repository root whose `core.hooksPath` is the root's `.husky/_`, prints `conflict hooks core.hooksPath` with `core.hooksPath is .husky/_ in this repository, the husky folder of its root; your hooks run from <root>/.husky/_, and init in <folder> would write hooks git never runs`, exit 1.
- **Mechanical:** no
- **What to do:** leave `husky` out of `--integrations=` and keep the root's hooks. Do not unset `core.hooksPath`: git runs every hook of the repository from it, so unsetting it stops the root's hooks.
- **Why:** git runs hooks from the root of the working tree. Init below the root would write `prepare: husky` and hook blocks into `<folder>/.husky`, which git never runs, and husky 9.1.7 run there exits with ".git can't be found". U6y tracks writing husky's subfolder pattern or refusing husky below the root.

### init with husky in a subfolder writes husky's subfolder pattern, and a root that runs husky still conflicts

- **Seen in:** U6y
- **Signal:** `init` with `husky` in `<folder>` below the repository root runs `npm run prepare` (not `npx husky`) and writes `"prepare": "cd .. && husky <folder>/.husky"`, one `..` per level (`cd ../.. && husky a/b/.husky`), and every hook block starts with `cd "$(git rev-parse --show-toplevel)"/<folder> || exit 1`. `git config core.hooksPath` then reads `<folder>/.husky/_`. A root that already runs husky still prints `conflict hooks core.hooksPath` with `core.hooksPath is .husky/_ in this repository, the husky folder of its root; your hooks run from <root>/.husky/_, and husky in <folder> would point git at <folder>/.husky/_ and stop them`, now also for husky 8's `.husky`. A folder name with a quote, `$`, a backtick or a backslash prints `conflict hooks folder`.
- **Mechanical:** yes for the subfolder pattern; no for the two conflicts
- **What to do:** after init in the subfolder run `npm install` there (its `prepare` script moves to the root and runs husky), then commit from the root and from the folder: the hook runs `hancrafted verify commit --from-hook` in the folder. For the root-husky conflict leave `husky` out of `--integrations=` and keep the root's hooks; do not unset `core.hooksPath`, the root's hooks run from it and a repository holds one value. For `conflict hooks folder` rename the folder or leave husky out. `update` in the folder carries the same prepare script and blocks, and `update --check` is 0. A folder an older binary set up (prepare `husky`, no `cd` in the blocks, `core.hooksPath` unset) gets the pattern from `update`, which prints `effect npm run prepare` and runs it in the folder, so `core.hooksPath` reads `<folder>/.husky/_` afterwards; `update --check` exits 1 on it until then, since the `prepare` script changes. The prepare effect follows git's state, not what the run wrote: update plans `npm run prepare` whenever the folder's prepare script is the folder pattern and `core.hooksPath` is unset (or inherited from a global config and not the folder's own `.husky/_`), so a deleted `core.hooksPath` is restored by the next plain `update`; it plans nothing once `core.hooksPath` is set, when a local `core.hooksPath` names another folder, and never at the root. Hooks-install state alone never changes `update --check`: with only that effect due it prints `note: hooks are not installed in <folder>; run npm run prepare there` and exits 0, so a fresh clone after `npm ci --ignore-scripts` or `HUSKY=0 npm ci` passes the check. With `HUSKY=0` in the environment update plans no `npm run prepare` and prints `note: hooks are not installed in <folder> because HUSKY=0 is set; run npm run prepare there`; when the effect ran and `core.hooksPath` is still not `<folder>/.husky/_`, update prints `note: npm run prepare ran, but core.hooksPath is still not <folder>/.husky/_, so the hooks in <folder> will not run; ...` and exits 0. A run with `--keep=package.json` on such a folder keeps the old `prepare` script `husky` (or the missing one: `note: package.json has no prepare script, so the hooks in this folder will not run; set it to ...`, and init lists no `npm run prepare` as skipped), which cannot set the hooks folder from below the root, so the hooks stay off; update prints `note: package.json keeps the prepare script "husky", ... the hooks in this folder will not run; set it to "cd .. && husky <folder>/.husky" and run npm run prepare`, and the way out is `update --force=package.json` (or editing the script by hand), then `npm run prepare`. `hancrafted init render <dir>` plans for a folder of its own, so its report shows `prepare: husky`, `npx husky` and `facts.gitFolder` empty: a project below the root that differs from the render only there has no difference to resolve. The `cd` of a hook block stays in effect for every line the project writes after the managed block in the same hook file; put such lines before the block, or start them with a `cd` of their own.
- **Why:** git runs hooks from the root of the working tree, and husky 9.1.7 run in the folder exits with ".git can't be found" and rejects a path with `..`, so `cd .. && husky <folder>/.husky` is husky's documented pattern. The hook cd matters because verify reads `harness.config.json` and runs its steps in the folder it starts in; `verify --from-hook` now runs them in the folder of its temporary worktree, and finds a relative `core.hooksPath` from the repository root. This replaces the Signal and Why of "init in a subfolder of a repository whose root runs husky conflicts on core.hooksPath": its advice for a root that runs husky stands, its reason (init would write hooks git never runs) does not.

### init with husky and neither oxlint nor oxfmt wrote an empty .lintstagedrc.json that fails every commit

- **Seen in:** U6aa
- **Signal:** a repo set up by binary 0.2.0 with `--integrations=husky,verify` (or `husky` alone) and neither `oxlint` nor `oxfmt` has `.lintstagedrc.json` reading `{}` and `lint-staged` in `devDependencies`; every commit stops in the verify step `lint-staged` with `Configuration should not be empty` (exit 1). Without the file, lint-staged 17 exits 1 with `could not find any valid configuration`.
- **Mechanical:** yes
- **What to do:** run `hancrafted update`: it prints `delete file:.lintstagedrc.json` (and, without verify, `delete block:.husky/pre-commit#checks`), then `no longer shipped: lint-staged; if nothing else uses it, remove with \`npm uninstall lint-staged\``; run that command when nothing else uses lint-staged (a `.lintstagedrc.json` kept with `--keep` still does) and commit; until then `npm run knip` in a repo with `knip` reports `Unused devDependencies` `lint-staged`, since knip.json no longer lists it. `update --check` then exits 0. A `.lintstagedrc.json` the user filled in is `conflict` and update deletes nothing: keep it with `--keep=.lintstagedrc.json`. Choosing `oxlint` or `oxfmt` later brings the config and the dependency back. `verify commit` now skips lint-staged with `lint-staged is not installed or has no configuration` when it is installed and lint-staged 17.7's own search finds no configuration (a config file or a `lint-staged` key in `package.json`, `package.yaml` or `package.yml`, at any depth git lists from the folder, or in the nearest folder above that has one), so a repo that keeps the binary still commits.
- **Why:** lint-staged runs the oxlint and oxfmt fixers and nothing else, so without them init has no task to give it; lint-staged refuses both an empty and a missing configuration. Update never uninstalls a dependency it stopped shipping (ARCH-010), so verify has to tolerate the leftover binary.

### init in a subfolder of a clone whose root declares husky but has not installed it conflicts on core.hooksPath

- **Seen in:** U6ab
- **Signal:** init with `husky`, run in `<folder>` below the repository root while the repository's own `core.hooksPath` is unset (a fresh clone before `npm install`; a global or system value does not count) or is `<folder>/.husky/_`, where the root has a `.husky` folder or a root `package.json` `prepare` script that runs husky as a command, prints `conflict hooks core.hooksPath` with `the root of this repository declares husky with the folder .husky and the prepare script "husky"; git runs the hooks of one husky folder per repository, so once npm install runs husky at the root it points core.hooksPath at .husky/_ and stops the hooks in <folder>/.husky, and npm install in <folder> points it back at <folder>/.husky/_ and stops the root's`, naming only what the root has, and exits 1. Binary 0.2.0 printed no conflict there.
- **Mechanical:** no
- **What to do:** leave `husky` out of `--integrations=` and keep the root's hooks. A root `prepare` of `husky <folder>/.husky` already runs husky for the folder: init reports no conflict. Any other local `core.hooksPath` keeps the conflicts of "init with husky in a subfolder writes husky's subfolder pattern, and a root that runs husky still conflicts". `update` does not report a declared root.
- **Why:** a repository holds one `core.hooksPath`, and every `npm install` that runs husky resets it to that package's folder. Reading only `core.hooksPath` missed a root that had not installed yet.

### verify ran archgate in a repo that never chose archgate and refused every commit

- **Seen in:** U6ad
- **Signal:** with `archgate` installed machine-wide (such as `~/.archgate/bin`) and no `.archgate/adrs` folder in the repo or any folder above it, every commit stops in the verify step `archgate` with `No .archgate/ directory found` (exit 1). A bare `.archgate/` without `adrs/` gives the same error. A binary with U6ad prints `○ archgate skipped (archgate is not installed or has no .archgate/adrs folder here or above)` and the commit passes. The same unit reworded the retired dependency line to `no longer shipped: <name>; if nothing else uses it, remove with \`npm uninstall <name>\``.
- **Mechanical:** yes
- **What to do:** nothing on a binary with U6ad. On an older binary, take archgate off `PATH` for the commit or create the project with `archgate init`. Before `npm uninstall` of a retired dependency, check that no code, kept config or conflicting config still uses it.
- **Why:** verify chose each tool step by its binary alone, and archgate walks up from its folder to the first `.archgate/adrs` folder and fails when there is none. The archgate steps now also need that folder, found the way archgate finds it. A kept or conflicting config can still need a dependency update stopped shipping, so the report no longer tells the user to remove it unconditionally.

### update rewrites the generated workflows to actions pinned by commit SHA

- **Seen in:** U6t
- **Signal:** on a repo whose workflows still carry tag text such as `uses: actions/checkout@v7`, `hancrafted update` prints `replace file:.github/workflows/ci.yml` (and `nightly.yml`, `security.yml`, `eval.yml` for the integrations it has), and each `uses:` line changes from a tag such as `actions/checkout@v7` to `actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1`; nothing else in the files changes. With `dependabot`, update also prints `replace file:.github/dependabot.yml`: the shipped config gains an `ignore` block for minor and patch releases and a comment saying the actions are pinned by commit SHA. A workflow edited by hand is `conflict edited file:.github/workflows/<file>` with the pins in its diff, and `update --check` exits 1.
- **Mechanical:** yes for a workflow the tool last wrote; no for an edited one
- **What to do:** commit the replaced workflows with the manifest; `update --check` then exits 0. For an edited workflow, take the shipped text with `--force=.github/workflows/<file>` and redo the edit, or keep yours with `--keep=.github/workflows/<file>` and pin its actions by hand. With `dependabot`, the shipped config ignores minor and patch releases because `update` bumps the pins within a major; dependabot opens a pull request only for a new major, and a merged one edits a tool-owned workflow, so the next update reports it the same way.
- **Why:** a tag can be moved, so a compromised action repository reached every adopter's CI; a full commit SHA cannot be moved. The workflows are tool-owned parts, so update carries the new text like any other shipped change.

### vite and vitest ship at ranges, and a locked version stays where it is

- **Seen in:** U6r
- **Signal:** init or update with `vitest` or `mutation` runs `npm i -D ... vite@<locked version>` where it ran a bare `vite`, and plans `vitest@>=5.1.2 <5.2.0`, `@vitest/coverage-v8@>=5.1.2 <5.2.0` and `vite@^6.4.0 || ^7.0.0 || ^8.0.0`. A vite the root `package.json` declares outside that range prints `keep   vite <version> (package-lock.json) is outside ^6.4.0 || ^7.0.0 || ^8.0.0, the range hancrafted ships; it is left as is. Run npm install -D "vite@^6.4.0 || ^7.0.0 || ^8.0.0" to move it.` in `init`, `init --check`, `update` and `update --check`, which still exits 0. Binary 0.2.0 installed bare `vite` and moved a vite locked only as vitest's peer to the newest release (8.0.0 to 8.4.4).
- **Mechanical:** yes for a version inside the range; no for the keep note
- **What to do:** nothing for a vite the lock holds inside the range: the run adds it at that version and `git diff package-lock.json` changes no `version` field, so the `~<locked version>` pin of "An integration ships a dev dependency with no version" is no longer needed for vite, vitest or coverage-v8. For the keep note, move vite into the range with the printed command when the repo uses vitest 5, or leave `vitest` and `mutation` out. A vite outside the range that is only transitive (nobody's root field declares it) gets the range installed, and npm nests the old one under its dependent. A vite the root declares in any field inside the range is not installed at all, so it stays in its field. `@vitest/coverage-v8` is installed at the vitest version the run leaves, so a repo that keeps vitest 5.1.1 gets coverage-v8 5.1.1 and npm resolves its exact peer. In an npm workspace member the lock is read at the workspace root. A declared TypeScript outside `7` prints no keep note.
- **Why:** npm resolves an explicit range to its newest match, so shipping a range alone still moved the lock; the install step now reads `package-lock.json` and pins a ranged add-only spec to the version it holds inside the range (ARCH-010 §1.2). A spec in the repo's own `package.json` still follows its own range rules: HDEP-002 allows only `~x.y.z` or an exact pin, which is why this repository keeps `"vite": "~8.4.2"`, and npm saves `~<resolved>` in an adopter for the same reason.

### The declared baseBranch wins over origin/HEAD

- **Seen in:** U6o
- **Signal:** in a clone whose `origin/HEAD` names a feature branch, such as `feature/x`, and whose `harness.config.json` declares `"baseBranch": "main"`, binary 0.2.0 `update --adopt` ships `branches: ['feature/x']` in `.github/workflows/ci.yml`, `"baseBranch": "origin/feature/x"` in `.archgate/config.json` and `"baseBranch": "feature/x"` in the seed. A binary with U6o ships `main` in all three. A declared value that is not a branch name stops init, `init render` and update with exit 2 and `harness.config.json sets baseBranch to <value>, which git does not accept as a branch name. Set it to the branch pull requests merge into, or remove the key to detect one. Nothing was changed.` That covers values `git check-ref-format --branch` rejects (`""`, blanks, `bad..name`, a number) and `@{-1}`, which git accepts but rewrites to the branch checked out before, so its answer differs from the value. A declared value git accepts that starts `origin/` or `refs/`, such as `origin/main` or `refs/heads/main`, would ship `branches: ['origin/main']` and archgate `origin/origin/main`, so CI never runs on main; it stops with exit 2 and `harness.config.json sets baseBranch to <value>, which names a ref, not a branch. Set it to the branch name alone, such as "main". Nothing was changed.`
- **Mechanical:** yes
- **What to do:** declare `baseBranch` as the branch name pull requests merge into, without `origin/` or `refs/heads/`. The `git remote set-head origin -d` step of "A clone of the repo reads origin/HEAD as the base branch" is still needed when `harness.config.json` declares no `baseBranch`, since detection then reads `origin/HEAD`, else `init.defaultBranch`, else `main`; on a binary without U6o it is always needed. For the exit 2, fix or remove the key.
- **Why:** detect took the base branch from `refs/remotes/origin/HEAD` and never read `harness.config.json`, while verify already preferred the declared value, so init and update could ship a branch verify never used. Detection now reads the declared value first and asks `git check-ref-format --branch` whether it is a branch name; a malformed value is a repository the tool cannot read, which ARCH-012 §2 maps to exit 2.

### a hook that skips a missing tool leaves a marker that verify and update report

- **Seen in:** U6s
- **Signal:** a commit or push through a husky hook whose tool is off `PATH` (`hancrafted`) or missing from `node_modules/.bin` (`lint-staged`) still prints `<tool> is not installed, so this hook skips: <command>` and exits 0, and now also writes the file `hancrafted/skipped/<hook>` under that worktree's git directory (`git rev-parse --git-path hancrafted/skipped/pre-commit`) with the lines `hook=`, `tool=`, `command=`, `skipped_at=` and `head=`, where `head` is the commit before the unchecked ones: `HEAD` for a pre-commit skip, the remote-tracking tip `@{push}` for a pre-push skip (empty when the branch has no upstream, then the sentence says `commits` with no range). A marker that exists but cannot be read (a directory, no permission) is reported too: `the <hook> hook left a marker at <path> that could not be read (<code>); delete it`. While it exists, `hancrafted verify <plan>` prints `warning: the <hook> hook skipped <command> on <time> because <tool> was not installed, so commits since <head> went unchecked; the next <commit|push> with <tool> installed clears it, or delete <path>` on stderr before it runs, and `hancrafted update` and `update --check` print the same sentence after `note: `. No exit code changes.
- **Mechanical:** no
- **What to do:** run the skipped check by hand on the commits since `head` (`git log <head>..<tip>`; with no `head`, on the commits you pushed), put the tool where the hook's PATH reaches it (a GUI git client or a hook shell often has a shorter PATH than your terminal), and make one commit or push through the hook: a passing run removes the marker, a failing one keeps it. `hancrafted verify commit` run by hand does not remove it, because only the hook proves its own PATH reaches the tool. A repo with husky and lint-staged but no verify warns through `update` only. Hooks an older binary wrote gain the marker when `update` rewrites the block (an edited block conflicts: take `--force=.husky/<hook>`).
- **Why:** the skip keeps a commit from failing over a missing tool, and CI is the only other check until the release binary ships, so a skip that leaves no trace goes unseen. The first skip wins so `head` still marks the oldest unchecked commit, and each worktree has its own marker because its `node_modules` and its hook PATH are its own.

### Installing the binary with install.sh, and a failed sum check in the generated CI install step

- **Seen in:** U7a
- **Signal:** on macOS on Apple silicon, `curl -fsSL https://github.com/hancrafted/cli/releases/latest/download/install.sh | sh` (or `| sh -s -- <version>`) downloads `hancrafted-darwin-arm64` and its `.sha256`, compares the sums and installs `~/.local/bin/hancrafted`; a mismatch prints `sha256 mismatch for hancrafted-darwin-arm64` and exits 1 with nothing installed, and any other platform is refused before a download. In the CI that init writes, the `Install hancrafted` step fails with `::error::hancrafted-linux-x64 from <url> does not match its published SHA-256 sum (expected <sum>, got <sum>)`, or with `::error::hancrafted-linux-x64.sha256 at <url> does not start with a SHA-256 sum`, or with `hancrafted v<version> publishes no sha256 sum for hancrafted-linux-x64 at <url>.sha256 (HTTP <status>). Do not bypass the check.`. `::error::GitHub answered HTTP <status> for <url>. That is an outage or a rate limit, not a missing release: re-run the job.` follows a 5xx or 429, and `has no release asset at <url>` means `hancraftedVersion` names no published release. The step writes no binary in any of these.
- **Mechanical:** no
- **What to do:** do not bypass the check, and do not set `HANCRAFTED_BINARY` to a file you did not build to get past it. Re-run the job once: a truncated or corrupted download passes the second time. When it fails again, open the release for `hancraftedVersion` and check that it is published with `hancrafted-linux-x64` and `hancrafted-linux-x64.sha256`, then run `gh attestation verify hancrafted-linux-x64 --repo hancrafted/cli` on the asset. A failed attestation or a sum that differs from the one on the release means the asset was replaced: stop and tell the operator. On a laptop, `install.sh` is the one command; it needs `curl` and `shasum` or `sha256sum`, and `~/.local/bin` on `PATH` (it prints the `export PATH=` line to add and edits no profile).
- **Why:** the CI step used to write whatever the release URL served and run it. It now takes the sum from the same release, computes the sha256 of the bytes it fetched before writing them, and exits 1 on any doubt. A sum file on the same release protects against a corrupted or proxied download, and with immutable releases on against a replaced asset; the attestation covers the rest.

### The generated CI build job has no bun when ciBinary builds with bun

- **Seen in:** U7b
- **Signal:** with `ciBinary` set in `harness.config.json`, the `build` job of the generated `.github/workflows/ci.yml` fails in its `Build and build tests` step with `sh: 1: bun: not found` and `✖ verify:build: FAIL in <step>`, where `<step>` is a build-plan step that runs bun, such as an `extraVerifySteps` entry for `bun build --compile`. The `binary` job of the same run passes, because it sets up bun. Binary 0.2.0 and earlier write the `build` job with node only.
- **Mechanical:** yes
- **What to do:** run `hancrafted update` with binary 0.3.0 or later and commit `ci.yml` and `.hancrafted/manifest.json` together. With `ciBinary` set, its `build` job runs the `binary` job's `Set up bun` step, pinned by commit SHA, before `hancrafted verify build`. No binary before 0.3.0 was released, so there is no older binary to work around. Do not hand-edit `ci.yml` or `--keep` it for this: a kept file stays kept, a plain update and `update --check` both exit 0 with the old `build` job in place, and `--force=.github/workflows/ci.yml` leaves the record kept when the file's bytes already match the render (decide.pure.ts returns none before it reads the force; open as U7c). If `ci.yml` is already kept, run `update --force=.github/workflows/ci.yml` with 0.3.0: a kept file that differs from the 0.3.0 render is replaced and its record returns to tool; a kept file that already equals it keeps the bun step but stays kept until U7c. A force with the older binary does not help: it leaves an unedited kept file kept. Never drop a bun build step from the `build` plan to get past this; that removes the check. Without `ciBinary` the `build` job is unchanged and sets up no bun.
- **Why:** `ciBinary` means the repo builds hancrafted with bun, and only the `binary` job set bun up. The `build` job runs the repo's build plan, so a build step that needs bun failed on the runner while it passed on a laptop with bun on `PATH`. The `build` job now sets up the same bun as the `binary` job when `ciBinary` is set.

### The Security workflow fails on cross-spawn 7.0.6 that promptfoo 0.127.0 pulls in

- **Seen in:** U7a, fixed in U7d
- **Signal:** on a repo that binary 0.3.0 or earlier set up with the `eval` integration, the `trivy` job of `.github/workflows/security.yml` fails in its `Trivy gate (HIGH / CRITICAL — fail)` step on the first pull request. Trivy lists `cross-spawn` 7.0.6 in `package-lock.json` with CVE-2026-137199 (CRITICAL) and CVE-2026-137197 and CVE-2026-137198 (HIGH), fixed in 7.1.x. `npm audit` reports `3 critical severity vulnerabilities` at `node_modules/@opencode-ai/sdk/node_modules/cross-spawn`, through `promptfoo  0.121.9 - 0.127.0`. `package.json` holds `"promptfoo": "~0.127.0"`.
- **Mechanical:** yes
- **What to do:** run `hancrafted update` with binary 0.3.1 or later. It prints `replace json:package.json#/devDependencies/promptfoo` and `effect npm install --save-dev promptfoo@~0.128.0`, and replaces `evals/harness/README.md`; commit `package.json`, `package-lock.json`, `evals/harness/README.md` and `.hancrafted/manifest.json` together. When you cannot update yet, run `npm install --save-dev promptfoo@~0.128.0` by hand and commit `package.json` and `package-lock.json`. With the hand fix, `hancrafted eval` on 0.3.0 warns that promptfoo 0.128.0 is installed but it is built against 0.127.0 and tells you to run `npm install --save-dev promptfoo@0.127.0`. Ignore that command: it puts the vulnerable 0.127.0 back. The evals still run on 0.128.0. Update on 0.3.0 prints `conflict edited json:package.json#/devDependencies/promptfoo` (shipped `"~0.127.0"`), or `conflict unknown` on that line when the manifest holds no record of promptfoo, as the first-manifest init leaves it. Leave that conflict, and do not run `hancrafted update --force` or `--force=package.json` with 0.3.0: either puts 0.127.0 back. Binary 0.3.1 ships `"~0.128.0"`, sees the line equals what it ships and records it with no conflict. Do not add an npm `overrides` entry for `cross-spawn` and do not add a Trivy ignore for these CVEs.
- **Why:** promptfoo 0.127.0 lists `@opencode-ai/sdk` `^1.19.6` as an optional dependency, which npm installs, and that sdk pins `cross-spawn` to exactly `7.0.6`. promptfoo 0.128.0 makes `@opencode-ai/sdk` an optional peer dependency, which npm does not install, and depends on `cross-spawn` `^8.0.0` itself. `npm audit` on a lock of promptfoo 0.128.0 alone finds 0 vulnerabilities, and the Trivy gate passes on it. An override would force a cross-spawn the sdk does not declare and add a part to every adopter's `package.json`; an ignore weakens the scan.

### The generated Install hancrafted step fails on one network error with a bare fetch failed

- **Seen in:** U7a, fixed in U7e
- **Signal:** the `Install hancrafted` step of a workflow that binary 0.3.0 or earlier wrote fails with `::error::fetch failed` and nothing else, about 10 seconds after it starts (Node's connect timeout). Other jobs of the same run install the same binary.
- **Mechanical:** yes
- **What to do:** re-run the job. Then run `hancrafted update` with binary 0.3.1 or later and commit the workflows and `.hancrafted/manifest.json` together. The new step tries a network error, an attempt longer than 90 seconds, HTTP 429 and HTTP 5xx again after 2, 5 and 15 seconds, prints a `::warning::` for each, and when it gives up after 4 attempts names the address and the cause. A missing asset, a missing sum and a sum that differs still fail at once. When the new step gives up, re-run the job later; on a self-hosted runner check that it reaches `github.com` and `release-assets.githubusercontent.com`.
- **Why:** the step called `fetch` once for the binary and once for its sum, and printed only `error.message`, while Node puts the address and the reason in `error.cause`. Every job of a run downloads the binary, so one slow connection turned a whole run red.

### Update refuses a project that an older release set up

- **Seen in:** Story `no-old-releases`
- **Signal:** `hancrafted update` exits 2 and writes nothing. It prints one of three answers: `.hancrafted/manifest.json is missing`, `manifest: schema is not 1`, or `skills-lock.json is not version 2`.
- **Mechanical:** no
- **What to do:** do what the answer names.
  - Without a manifest, run `hancrafted update --adopt`, and answer each part with `--keep` or `--force`.
  - With an unknown schema, copy the skills that you edited out of `.agents/skills`, because `init` puts back the installed text without a question. Move `.hancrafted/manifest.json` away, leave the run records beside it, commit, and run `hancrafted init`. When `init` names a file in `docs/drive/` that its command would rewrite, move that file away too.
  - With a version 1 lock, copy the skills that you edited out of `.agents/skills`, run the `npx skills@1.9.1 experimental_install` command of the answer, commit, and run the update again.
  - With any other lock, also a broken one, bring the last version 2 back from the git history, commit, and run the update again. The installer refuses such a lock. Without a version 2 in the history, move the lock away instead.
- **Why:** update reads only what the current release writes. It no longer reads a base from the git history, and it no longer migrates an older setup choice, record or lock. The earlier entries of this report that describe such a migration are history.
