# U6c-5 dogfood proof

Binary: `dist/hancrafted` built from this branch. Subject: a fresh scratch clone of `~/Developer/refine-dogfood` (made by the binary before the manifest existed; the original repo is never edited). `gh` is a PATH shim that records the call and fails, so no GitHub write happens. npm and the skills installer ran for real inside the scratch clone.

Reproduce: `bash .audit/u6c5-dogfood-proof.sh <scratch dir>`; the pre-U6d run is `bash .audit/u6c5-pre-u6d.sh <scratch dir>`.

Exit codes in order: check 1; update refused 1 (0 files changed); update with `--keep=.fallowrc.json --force=evals/harness/metadata.pure.ts` 0; second update 0 (0 files changed); `--check` 0; after the simulated older binary: `--check` 1 (two effects), update 0, second update 0 (0 files changed), `--check` 0.

Notes.
- The dogfood clone is already in sync on dev dependencies and skills, so steps 6 to 9 apply `.audit/u6c5-dogfood-drift.mjs` first: it sets `devDependencies.fallow` to `~3.50.0` and the `ask-matt` lock entry to an older ref, and records both as what the older binary wrote. Update then installs `fallow@~3.51.0` with npm and reinstalls the skills with `--force`.
- `experimental_install` without `--force` printed `32 skills already installed (use --force to reinstall)` and changed nothing, which is why update passes `--force` when an entry changed.
- The tsconfig offer and the kept `.fallowrc.json` print on every run and do not count as drift (offers and kept parts exit 0).
- The labels effect ran once (gh failed, the follow-up commands were printed, the digest was recorded) and never again.


### 1. --check on the clone made by the pre-manifest binary

```
$ hancrafted update --check
inferred integrations: archgate, oxlint, oxfmt, vitest, knip, fallow, mutation, markdown-harness, agent-docs, verify, claude-settings, husky, skills, github-ci, nightly, trivy, eval
inferred oxlintRules: complexity, max-lines-per-function, max-params, max-depth, max-lines
inferred huskyHooks: pre-commit, pre-push
bootstrap: no .hancrafted/manifest.json; read the base of 171 part(s) from git history, 15 have none
create json:harness.config.json#/integrations
create json:harness.config.json#/oxlintRules
create json:harness.config.json#/huskyHooks
offer file:tsconfig.json
conflict edited file:.fallowrc.json
replace file:.github/workflows/ci.yml
replace file:.github/workflows/nightly.yml
conflict unknown file:evals/harness/metadata.pure.ts
create file:evals/harness/tool-call.types.ts
create file:evals/harness/README.md
create file:skills/example/SKILL.md
create file:evals/skills/example/promptfooconfig.yaml
create file:evals/skills/example/cases/example.json
create file:evals/skills/example/graders/code/echoes-the-message/grade.ts
create file:evals/skills/example/graders/code/echoes-the-message/grade.test.ts
replace json:package.json#/scripts/check:docs
create json:package.json#/scripts/eval
effect labels ensure (gh)
record .hancrafted/manifest.json
update: 15 change(s), 1 effect(s), 2 conflict(s)
exit 1
```

### 2. update without flags (conflicts refuse, nothing written)

```
$ hancrafted update
inferred integrations: archgate, oxlint, oxfmt, vitest, knip, fallow, mutation, markdown-harness, agent-docs, verify, claude-settings, husky, skills, github-ci, nightly, trivy, eval
inferred oxlintRules: complexity, max-lines-per-function, max-params, max-depth, max-lines
inferred huskyHooks: pre-commit, pre-push
bootstrap: no .hancrafted/manifest.json; read the base of 171 part(s) from git history, 15 have none
create json:harness.config.json#/integrations
create json:harness.config.json#/oxlintRules
create json:harness.config.json#/huskyHooks
offer file:tsconfig.json
conflict edited file:.fallowrc.json
replace file:.github/workflows/ci.yml
replace file:.github/workflows/nightly.yml
conflict unknown file:evals/harness/metadata.pure.ts
create file:evals/harness/tool-call.types.ts
create file:evals/harness/README.md
create file:skills/example/SKILL.md
create file:evals/skills/example/promptfooconfig.yaml
create file:evals/skills/example/cases/example.json
create file:evals/skills/example/graders/code/echoes-the-message/grade.ts
create file:evals/skills/example/graders/code/echoes-the-message/grade.test.ts
replace json:package.json#/scripts/check:docs
create json:package.json#/scripts/eval
effect labels ensure (gh)
record .hancrafted/manifest.json
update: 15 change(s), 1 effect(s), 2 conflict(s)
update: nothing was changed. Resolve each conflict, or run update --force to take them.
exit 1
```
files changed after the refused run: 0

### 3. update with the keep and force flags the conflicts need

```
$ hancrafted update --keep=.fallowrc.json --force=evals/harness/metadata.pure.ts
inferred integrations: archgate, oxlint, oxfmt, vitest, knip, fallow, mutation, markdown-harness, agent-docs, verify, claude-settings, husky, skills, github-ci, nightly, trivy, eval
inferred oxlintRules: complexity, max-lines-per-function, max-params, max-depth, max-lines
inferred huskyHooks: pre-commit, pre-push
bootstrap: no .hancrafted/manifest.json; read the base of 171 part(s) from git history, 15 have none
create json:harness.config.json#/integrations
create json:harness.config.json#/oxlintRules
create json:harness.config.json#/huskyHooks
offer file:tsconfig.json
kept file:.fallowrc.json
replace file:.github/workflows/ci.yml
replace file:.github/workflows/nightly.yml
replace file:evals/harness/metadata.pure.ts
create file:evals/harness/tool-call.types.ts
create file:evals/harness/README.md
create file:skills/example/SKILL.md
create file:evals/skills/example/promptfooconfig.yaml
create file:evals/skills/example/cases/example.json
create file:evals/skills/example/graders/code/echoes-the-message/grade.ts
create file:evals/skills/example/graders/code/echoes-the-message/grade.test.ts
replace json:package.json#/scripts/check:docs
create json:package.json#/scripts/eval
effect labels ensure (gh)
record .hancrafted/manifest.json
update: 16 change(s), 1 effect(s), 0 conflict(s)
warning: Could not create the issue-tracker labels with gh (not authenticated, or no GitHub remote). Run these commands in the project:
gh label create "needs-triage" --color fbca04 --description "Maintainer needs to evaluate this issue"
gh label create "needs-info" --color d876e3 --description "Waiting on reporter for more information"
gh label create "ready-for-agent" --color 0e8a16 --description "Fully specified, ready for an AFK agent"
gh label create "ready-for-human" --color 1d76db --description "Requires human implementation"
gh label create "wontfix" --color ffffff --description "Will not be actioned"
gh label create "wayfinder:map" --color 5319e7 --description "Wayfinder: the shared map issue"
gh label create "wayfinder:research" --color 0e8a16 --description "Wayfinder ticket: research (AFK)"
gh label create "wayfinder:prototype" --color 1d76db --description "Wayfinder ticket: prototype (HITL)"
gh label create "wayfinder:grilling" --color fbca04 --description "Wayfinder ticket: grilling or decision (HITL)"
gh label create "wayfinder:task" --color d93f0b --description "Wayfinder ticket: task (HITL or AFK)"
exit 0
```

### 4. second update

```
$ hancrafted update
offer file:tsconfig.json
kept file:.fallowrc.json
update: already at 0.2.0
exit 0
```
files changed after the second run: 0

### 5. --check after the second run

```
$ hancrafted update --check
offer file:tsconfig.json
kept file:.fallowrc.json
update: already at 0.2.0
exit 0
```

(drift applied: devDependencies.fallow ~3.50.0 and skill ask-matt at ref older-ref, both recorded as what the older binary wrote)

### 6. --check with an older dev dependency and skill

```
$ hancrafted update --check
offer file:tsconfig.json
kept file:.fallowrc.json
replace skill:ask-matt
replace json:package.json#/devDependencies/fallow
effect npm install --save-dev fallow@~3.51.0
effect skills experimental_install --force
record .hancrafted/manifest.json
update: 3 change(s), 2 effect(s), 0 conflict(s)
exit 1
```

### 7. update (real npm install and skills install in the scratch clone)

```
$ hancrafted update
offer file:tsconfig.json
kept file:.fallowrc.json
replace skill:ask-matt
replace json:package.json#/devDependencies/fallow
effect npm install --save-dev fallow@~3.51.0
effect skills experimental_install --force
record .hancrafted/manifest.json
update: 3 change(s), 2 effect(s), 0 conflict(s)
  install npm i -D fallow@~3.51.0
up to date, audited 641 packages in 1s
  run    npx --yes skills@1.9.1 experimental_install --agent claude-code --force
◒  Downloading 32 sources…[1G[J◐  Downloading 32 sources…[1G[J◓  Downloading 32 sources…[1G[J◑  Downloading 32 sources…[1G[J◒  Downloading 32 sources…[1G[J◐  Downloadin
  eol    .agents/skills (CRLF to LF)
exit 0
```

### 8. second update

```
$ hancrafted update
offer file:tsconfig.json
kept file:.fallowrc.json
update: already at 0.2.0
exit 0
```
files changed after the second run: 0

### 9. --check

```
$ hancrafted update --check
offer file:tsconfig.json
kept file:.fallowrc.json
update: already at 0.2.0
exit 0
```

### converged state

```
package.json fallow: ~3.51.0
installed fallow: 3.51.0
skills-lock ask-matt ref: fe3b143d813e0d9f0b22531e4e4c5f239745d643
manifest ask-matt tree recorded: true
gh calls: 1
```

## A repo made by the binary before U6d

A real init by the binary at `2daef763^1` (saved integrations name `github-ci`, not `nightly`; it wrote `.github/workflows/nightly.yml`), then the current binary.

```
saved integrations: ["archgate","oxlint","oxfmt","vitest","knip","fallow","mutation","markdown-harness","agent-docs","verify","claude-settings","husky","skills","github-ci","trivy","eval"]
nightly.yml written: yes
migrated integrations: added nightly, which github-ci wrote as .github/workflows/nightly.yml before the split
replace json:harness.config.json#/integrations
replace file:.github/workflows/ci.yml
replace file:.github/workflows/nightly.yml
effect labels ensure (gh)
record .hancrafted/manifest.json
update: 4 change(s), 1 effect(s), 0 conflict(s)
check exit 1
update exit 0
update: already at 0.2.0
second update exit 0
check exit 0
saved integrations: ["archgate","oxlint","oxfmt","vitest","knip","fallow","mutation","markdown-harness","agent-docs","verify","claude-settings","husky","skills","github-ci","nightly","trivy","eval"]
nightly.yml kept: yes
```

## U6c-5 review fix (F1 to F6)

The binary under test is `dist/hancrafted` built at `8c4c2d33`. The "before" column is the U6c-5 binary (`e4e8fe93`). Each run used a fresh scratch clone of refine-dogfood, with gh shimmed to fail. Scripts: `.audit/u6c5-fix-repros.sh <scratch> [binary]` (F1, F2) and `.audit/u6c5-fix-pre-u6d-del.sh <scratch>` (F3).

| Repro | Before | After |
| --- | --- | --- |
| F1 (a) user-owned skill `my-grill` edited, a curated folder missing | update exit 0, edit reverted | update exit 1, `conflict edited folder:.agents/skills/my-grill`, edit kept |
| F1 (b) curated `cleanup` edited, another curated folder missing | update exit 0, edit reverted | update exit 1, conflict on the folder, edit kept |
| F1 (c) curated `cleanup` edited, `ask-matt` at an older ref, no tree recorded | update exit 0 (install ran with --force), edit reverted | update exit 1, conflict on the folder, edit kept |
| F1 (c) with `--force=.agents/skills/cleanup` | warned the path does not ship, exit 0, reverted anyway | update exit 0, folder replaced by the pinned version |
| F2 `npm_config_save_exact=true`, older fallow range | package.json `3.51.0`; second update exit 1; --check exit 1 | package.json `~3.51.0`; update 0; second update 0; --check 0 |
| F3 pre-U6d project, user deleted nightly.yml | update 1; second update 1; --check 1 | --check 1; update 0; second update 0; --check 0; nightly.yml absent; saved integrations lack `nightly` |

Dogfood proof rerun (`.audit/u6c5-dogfood-proof.sh`, the drift now gives ask-matt an older folder with its own computedHash, so the real `skills experimental_install` has to restore it):

```
1. --check                         exit 1
2. update (2 conflicts)            exit 1, files changed 0
3. update --keep/--force           exit 0
4. second update                   exit 0, files changed 0
5. --check                         exit 0
6. --check after the drift         exit 1
7. update (real npm and skills)    exit 0
8. second update                   exit 0, files changed 0
9. --check                         exit 0
package.json fallow: ~3.51.0
installed fallow: 3.51.0
ask-matt folder has the older line: 0
gh calls: 4
```

Every update and the three --check runs that follow a failed gh call print the label warning. On a --check that warning alone exits 0 (F4).

## U6c-5 second review fix (S1 to S4, F1 and F2 rerun)

The binary under test is `dist/hancrafted` built at `8970ec9d`. The "before" column is the binary the second review ran (`2fdfdfbf`, the U6c-5 fix round). Each run used a fresh scratch clone of refine-dogfood with gh shimmed to fail and the real `skills@1.9.1` and npm. Scripts: `.audit/u6c5-fix2-repros.sh <scratch> [binary]` (S1 to S4) and `.audit/u6c5-fix-repros.sh <scratch> [binary]` (F1, F2).

| Repro | Before | After |
| --- | --- | --- |
| S1 own edited copy at `.claude/skills/cleanup`, ask-matt entry changed | update exit 0, copy kept | update exit 0, copy kept (cleanup is tracked, the installer leaves it) |
| S1b own edited copy at `.claude/skills/ask-matt`, ask-matt ref changed, same computedHash | update exit 0, copy kept | update exit 0, copy kept (same hash, nothing restored) |
| S1c own edited copy at `.claude/skills/ask-matt`, `.agents/skills/ask-matt` missing | update exit 0, copy LOST | update exit 1, `conflict edited folder:.claude/skills/ask-matt`, copy kept; `--force=.claude/skills/ask-matt` exit 0, link back |
| S2 bare `--force`, edited cleanup, missing ask-matt | exit 1, refusal names bare `--force` | exit 1, refusal names `--force=<folder>` |
| S3 cleanup uninstalled, removal kept | `--keep` exit 0 with an install effect; `--check` exit 1; every update ran the install | `--keep` exit 0, no effect; `--check` exit 0; second update `already at 0.2.0` |
| S4 SKILL.md a link out of the folder, NOTES.md beside it, install due | update exit 0, NOTES.md LOST | update exit 1, `conflict edited folder:.agents/skills/cleanup`, NOTES.md kept |
| F1 (a) user-owned skill edited, curated folder missing | exit 1, edit kept | exit 1, edit kept |
| F1 (b) curated skill edited, another folder missing | exit 1, edit kept | exit 1, edit kept |
| F1 (c) curated skill edited, changed entry | exit 1, edit kept | exit 1, edit kept |
| F1 (c) with `--force=.agents/skills/cleanup` | exit 0, replaced | exit 0, replaced |
| F2 `npm_config_save_exact=true`, older fallow range | `~3.51.0`; update 0, second 0, --check 0 | the same |

Dogfood proof rerun (`.audit/u6c5-dogfood-proof.sh`, `dist/hancrafted` at `8970ec9d`): steps 1 to 9 exit 1, 1, 0, 0, 0, 1, 0, 0, 0; files changed after the refused run 0 and after each second run 0; package.json fallow `~3.51.0`, installed 3.51.0; ask-matt older line 0; gh calls 4. The same as the U6c-5 fix round.

## U6c-5 third review fix (N1 to N3 new; S1 to S4, F1, F2 and the proof rerun)

Before: the reviewer's binary at the second fix round's tip (`2aec43da`). After: `dist/hancrafted` built at `62125828`. N1 to N3 run from `.audit/u6c5-fix3-repros.sh <scratch> [binary]` (the reviewer's new2.sh, with N2 editing the folder skills@1.9.1 actually made and each case followed by its named `--force`); S1 to S4 from `.audit/u6c5-fix2-repros.sh`, F1 and F2 from `.audit/u6c5-fix-repros.sh`.

| Repro | Before | After |
| --- | --- | --- |
| N1 `.claude/skills/ask-matt` a link to the user's own folder outside the repo, `.agents/skills/ask-matt` missing | update exit 0, link silently repointed to `../../.agents/skills/ask-matt` | update exit 1, `conflict edited folder:.claude/skills/ask-matt`, link kept; `--force=.claude/skills/ask-matt` exit 0, link repointed, the user's folder untouched |
| N2 user skill `Deploy Helper` (`npx skills add`, lands as a real folder `.claude/skills/deploy-helper`), edited, an install due | update exit 0, edit LOST; `--force=.claude/skills/deploy-helper` warned "update does not ship" | update exit 1, `conflict edited folder:.claude/skills/deploy-helper`, edit kept; `--force=.claude/skills/deploy-helper` exit 0, no warning, restored |
| N3 version 1 lock, cleanup edited, ask-matt missing: update, `--force`, `--keep=skills-lock.json` | each exit 1 with `conflict unmigrated file:skills-lock.json` that nothing takes; the advised `npx skills@1.9.1 experimental_install` LOST the edit | each exit 1 with only `conflict edited folder:.agents/skills/cleanup`, edit kept; `--force=.agents/skills/cleanup` exit 0, lock migrated to version 2; second update and `--check` exit 0 (`already at 0.2.0`) |
| S1, S1b, S1c, S2, S3, S4 | as in the second fix round's after column | the same, line for line |
| F1 (a), (b), (c), (c) with `--force=.agents/skills/cleanup` | exit 1, 1, 1, 0 | the same |
| F2 `npm_config_save_exact=true`, older fallow range | the drift step threw (private `skillFiles` import), so update read a converged clone: `already at 0.2.0`; F2 tested nothing | drift applied: `replace json:package.json#/devDependencies/fallow`, `effect npm install --save-dev fallow@~3.51.0`, update exit 0, package.json fallow `~3.51.0`, second update and `--check` exit 0 |

Dogfood proof rerun (repaired drift step): steps 1 to 9 exit 1, 1, 0, 0, 0, 1, 0, 0, 0; files changed after the refused run 0 and after each second run 0; package.json fallow `~3.51.0`, installed 3.51.0; ask-matt ref back at the shipped commit, older line 0; gh calls 4. Steps 6 to 9 now run against the drifted clone, which the second fix round's rerun did not (its drift step threw after the proof had printed nothing about it).

## U6c-5 fourth review fix (N4 and the locale; N1 to N3, S1 to S4, F1, F2 and the proof rerun)

Before is the binary at `00216960` (the reviewer ran N4 at `8c57d97b`, the third fix round's merge); after is the binary at `6c3af36a`. Every repro ran in a scratch clone with `gh` shimmed to fail.

| Repro | Before | After |
| --- | --- | --- |
| N4a version 1 lock, real edited copies at `.claude/skills/cleanup` and `.claude/skills/mine`, ask-matt missing: plain update | not rerun | update exit 1, `conflict edited folder:.claude/skills/cleanup`, both copies kept |
| N4b same, `--keep=skills-lock.json` | not rerun | update exit 0, only ask-matt restored, both copies kept |
| N4c same, `--force --keep=skills-lock.json` | not rerun | update exit 0, only ask-matt restored, both copies kept |
| N4d same, `--force=.claude/skills/cleanup` | not rerun | update exit 0, every entry restored, the cleanup copy taken as named, the mine copy kept |
| N4e version 1 lock as an older binary recorded it, cleanup entry edited, real cleanup copy | `8c57d97b`: `--keep=skills-lock.json` exit 0, cleanup copy kept | the same |
| N4f as N4e, `--force --keep=skills-lock.json` | `8c57d97b`: exit 1, `conflict edited folder:.claude/skills/cleanup` | the same, lock stays version 1 |
| N4g version 1 lock, real edited cleanup copy, ask-matt missing, `--force --keep=skills-lock.json` | `8c57d97b`: exit 0, all 32 entries restored, the cleanup copy LOST; `00216960` on the same clone: exit 1, `conflict edited folder:.claude/skills/cleanup` | exit 1, `conflict edited folder:.claude/skills/cleanup`, copy kept, lock stays version 1 |
| Legacy hash per locale (`.audit/u6c5-fix4-locale-parity.sh`: bun writes the hashes, node's `readLocalLock` reads them, 8 settings) | 5 settings DIFF: sv, da, tr, cs, LC_MESSAGES over LANG | ALL SAME |
| N1, N2, N3 | as in the third fix round's after column | the same, line for line |
| S1, S1b, S1c, S2, S3, S4 | as in the second fix round's after column | the same |
| F1 (a), (b), (c), (c) with `--force=.agents/skills/cleanup` | exit 1, 1, 1, 0 | the same |
| F2 `npm_config_save_exact=true`, older fallow range | `~3.51.0`; update 0, second 0, `--check` 0 | the same |

`00216960` already refused the real-tree N4g, through a path not traced in this round; the loss stayed reachable there in process: the new version 1 tests in `update-command.test.ts` failed there (3 red: `--force --keep` exit 0 with the folder deleted, `--force` exit 1, CRLF lost). In N4e to N4g, `.claude/skills/mine: real edit LOST` is the report line of a skill those cases never install.

Dogfood proof rerun: steps 1 to 9 exit 1, 1, 0, 0, 0, 1, 0, 0, 0; files changed after the refused run 0 and after each second run 0; package.json fallow `~3.51.0`, installed 3.51.0; ask-matt ref back at the shipped commit, older line 0; gh calls 4. The same as the third fix round.

## U6c-5 fifth review fix (null roots, plant.sh names, locale)

Before is the checkout at `52c8d792`, the fourth fix round's merge; after is this round's tip. The reviewer's scripts ran unchanged: `plant-edge.sh` and `plant-edge2.sh` on a scratch clone, `locale-fuzz.sh` and `lp-yue.sh` with `REPO` set to the checkout under test.

| Repro | Before | After |
| --- | --- | --- |
| plant-edge: untracked `notes dir/my file.txt` overwritten | put back, `a` | the same |
| plant-edge: untracked `scripts/own2.txt` turned into a folder | "put back" printed, the path stays a folder holding a copy | put back as the file, `b` |
| plant-edge: untracked `scripts/tab<TAB>name.txt` overwritten | not put back, holds `y` | put back, `c` |
| plant-edge2: untracked `scripts/notizen-ä.txt` overwritten | plant judged MISSING-TARGET, file holds `x` | plant applied and judged, file put back, `mine` |
| locale-fuzz: 102 locale settings, bun with `collationOf` against node's default order | same=97 diff=5: `yue_HK`, `de-u-co-phonebk`, `da-u-kf-lower`, `en-u-kf-upper`, `en_US-u-kn-true` | same=102 diff=0 |
| lp-yue: 10 settings, bun writes the legacy hashes and skills@1.9.1 on node reads them | ALL SAME | ALL SAME |
| `null` package.json, `.claude/settings.json` or `skills-lock.json`, update in plain, `--force`, `--force=<path>`, `--check` | exit 3, `Cannot read properties of null` from detect | exit 1, `conflict reshaped`, "the root holds null"; `--keep=package.json` exit 0 |
| `null`, `"mine"` or `5` package.json, `init --yes` | exit 3 with a TypeError | exit 3, "package.json: existing JSON is not an object, refusing to merge into it", tree put back, as `[]` already was |

lp-yue's folders hold no Chinese names, so yue order cannot show there; locale-fuzz holds them and showed the yue difference. The new `locale-parity` build step runs the same comparison against the compiled binary itself (`BUN_BE_BUN=1 dist/hancrafted`), 71 settings, SAME.
