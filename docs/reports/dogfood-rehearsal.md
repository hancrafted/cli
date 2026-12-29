---
title: Rehearsal of an update on a real project
description: 'How `hancrafted update` and a fresh copy of the refine evals went on a clone of refine-dogfood: every exit code, the conflicts and their flags, and the defects found.'
type: report
date: 2026-12-15
---

# U6e rehearsal: update and refresh refine-dogfood with the current binary

Goal: bring a scratch clone of `~/Developer/refine-dogfood` to the binary at cli 251638df with `hancrafted update`, refresh the refine skill and its 26-case suite from `packages/eval`, apply only the hand fixes still needed, and prove the offline predicates, so the operator can apply the same sequence to the real repo and then run the approved live eval.

- Binary: `dist/hancrafted` from `node packages/cli/src/main.ts verify build` at 251638df (exit 0; `hancrafted version` 0.2.0), on PATH through a symlink outside the clone (F1).
- `gh` is a PATH shim that logs and fails. No remote, no push, no `EVALS_LIVE`, no paid run. Every clone commit ran the clone's husky hooks and its commit-msg gate; none used `--no-verify` or `HUSKY=0`.
- Reproduce: `bash scripts/dogfood-rehearsal.sh <scratch dir>`. It clones the source, runs steps 2 to 4, asserts every exit and writes `transcript.md` and `exits.tsv`. Run at 07:31: 36 recorded steps, 0 mismatches. Rerun at 07:38 with `U6E_GIT_IDENTITY=own`: 36 steps, 0 mismatches, every commit under the configured author. The first pass was by hand in another scratch clone and reached the same state and the same exits.
- Offline refine route: `scripts/claude-stand-in.mjs` is a scripted claude that replays each case's known-good proof round (`STUB_ROUND=bad` replays the known-bad round). It is the U6a stub moved to the `cases/<suite>/` layout.

## Conflicts and flags

| Part                                     | Kind     | Flag    | Reason                                                                                                                                                                 |
| ---------------------------------------- | -------- | ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `.fallowrc.json`                         | edited   | --force | the shipped file holds the whole F6 hand fix (`ignoreBinaries`, `evals/**` and `skills/**` unmatched) and adds `evals/harness/**/*.ts` to entry                         |
| `evals/harness/metadata.pure.ts`         | unknown  | --force | the shipped kit file drops `runMetadata`, `changedFiles` and `runFailure`, which only the file itself named; the suite needs only `GraderContext`                        |
| `tsconfig.json`                          | offer    | --force | taken in a later commit: never edited, and the include of `evals` and `skills` makes tsc cover the graders (tsc 0 errors)                                                 |

Both conflicts go in one flag, `--force=.fallowrc.json,evals/harness/metadata.pure.ts`. A repeated `--force=` keeps only the last path (F21).

## Exit codes

| Step                                                     | Exit | Expected |
| -------------------------------------------------------- | ---- | -------- |
| 2.1 `update --check`                                     | 1    | 1        |
| 2.2 `update` without flags (0 files changed)             | 1    | 1        |
| 2.3 `update --force=<both conflicts>`                    | 0    | 0        |
| 2.4 commit through the hooks                             | 0    | 0        |
| 2.5 second `update` (0 files changed)                    | 0    | 0        |
| 2.6 `update --check`                                     | 0    | 0        |
| 3.1 F19 hand fix commit                                  | 0    | 0        |
| 3.2 `oxfmt --check` on the copied skill and suite        | 0    | 0        |
| 3.3 unedited refine copy commit                          | 0    | 0        |
| 3.4 `verify push` before F18 (knip, boundaries)          | 1    | 1        |
| 3.5 F18 hand fix commit                                  | 0    | 0        |
| 3.6 drop the F3 ports.ts commit                          | 0    | 0        |
| 3.7 `update --force=tsconfig.json`                       | 0    | 0        |
| 3.8 tsconfig commit                                      | 0    | 0        |
| 3.9 fake-cli refresh commit                              | 0    | 0        |
| 4.1 `verify push`                                        | 0    | 0        |
| 4.2 `markdown check --each skills`                       | 0    | 0        |
| 4.3 planted SKILL.md heading (2 violations)              | 1    | 1        |
| 4.4 after the revert                                     | 0    | 0        |
| 4.5 `eval fake-cli` (2 of 2 rows)                        | 0    | 0        |
| 4.6 `eval refine` without `EVALS_LIVE` refuses           | 1    | 1        |
| 4.7 refine on the scripted claude, known-good rounds     | 26/26 cases pass^3 | 26/26 |
| 4.8 control: known-bad rounds of CAL01 EXP01 INT01 SPC03 WF02 | 5 of 5 red | 5 |
| 4.9 `vitest run evals skills` (42 files, 348 tests)      | 0    | 0        |
| 4.10 `actionlint` on ci, nightly, security               | 0    | 0        |
| 4.11 third `update` (0 files changed)                    | 0    | 0        |
| 4.12 `update --check`, no offer or planned change left   | 0    | 0        |
| 3.10 DOGFOOD.md commit                                   | 0    | 0        |
| 4.13 `update --check` after the record                   | 0    | 0        |
| 4.14 `verify push` after the record                      | 0    | 0        |

`gh` was called 4 times (`gh label list`), each failing as intended; update prints the `gh label create` commands and retries on each run.

## Frictions

Gone: F3, F4, F5, F6, F7, F8, F9, F10, F13, F16; F11 as a route (a stand-in claude runs refine offline; the stand-in lives in the cli repo, not the adopter).

Still: F1 (symlink on PATH until U7 installs the binary), F2 (by design), F12 (no stored run ships), F15 (workflows download a release asset that U7 publishes; the step now says so), F17 (refine copied by hand; no pinned source). F14 not rechecked (no `npm audit` offline).

New:

| Id  | Symptom                                                                                                                                                               | Hand fix                                                              | Owner                                   |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- | --------------------------------------- |
| F18 | the 4 `rubric.live.test.ts` import `harness/testing/rubric-judge.ts`, which needs the cli checkout (`@hancrafted/host`, `main.ts`) and no kit ships; knip and fallow fail | `git rm` the 4 files; `rubric.md` and examples stay                    | U6j (rubric targets in the live lane)    |
| F19 | init's skills integration writes `.scratch/` without a leading slash (`packages/init/src/integrations/skills.pure.ts:63`), so git ignores the 65 fixture Session files | `!evals/skills/*/fixtures/*/.scratch/` in .gitignore, committed first | binary defect D1                        |
| F20 | `markdown check --each skills` lists `skills/example`, written by update, as ungoverned (exit 0)                                                                       | none                                                                  | U6b follow-up                           |
| F21 | `update --force=a --force=b` keeps only `b`, with no warning                                                                                                          | comma form                                                            | binary defect D2                        |
| F22 | `hancrafted eval` exits 0 when the filters select no row                                                                                                              | read the report rows                                                  | binary defect D3                        |

## Defects in the binary

Not fixed here.

- D1, F19. Repro: in a repo made by `init --yes`, copy `packages/eval/evals/skills/refine`, `git add -A`, `git check-ignore -v evals/skills/refine/fixtures/explore-close-shown/.scratch/refine/2026-12-10-sentence-count/explore.md` prints `.gitignore:6:.scratch/`; the commit hook fails `fixtures.test.ts` in 24 tests. Blocks the live run: no, with the F19 line. Without it, the suite cannot be committed through the hooks.
- D2, F21. Repro: on a fresh clone of refine-dogfood, `hancrafted update --force=evals/harness/metadata.pure.ts --force=.fallowrc.json` prints `replace file:.fallowrc.json`, `conflict unknown file:evals/harness/metadata.pure.ts`, `nothing was changed`, exit 1; the reverse order keeps the other path. Fails closed (nothing written). Blocks: no.
- D3, F22. Repro: `hancrafted eval fake-cli -- --filter-metadata id=NO-SUCH-CASE` prints `no results in this run.`, exit 0. Blocks: no, but a typo in the live run's `--filter-providers` would look green, so read the row count (26 cases × 3 repeats = 78 rows on one provider).

## Sequence for the real refine-dogfood

Preconditions: the operator's OK for the live run (about $7-8), the cli checkout at the commit to use, `~/Developer/refine-dogfood` clean on `main` at bdc548d.

1. Build and link: `cd ~/Developer/cli && node packages/cli/src/main.ts verify build`, then `ln -sf ~/Developer/cli/dist/hancrafted <a folder on PATH>/hancrafted`; `hancrafted version` prints 0.2.0.
2. Rehearse with your identity, then fast-forward the real repo to the tree that passed:
   `U6E_GIT_IDENTITY=own bash ~/Developer/cli/scripts/dogfood-rehearsal.sh <scratch dir>` must end `mismatches: 0`; then `git -C ~/Developer/refine-dogfood pull --ff-only <scratch dir>/dog main`. The update ran no npm or skills install, so node_modules stays valid. The commits passed the same hooks in the clone.
3. Or by hand in `~/Developer/refine-dogfood`, with the commit messages the script writes to `<scratch dir>/msg/`:
   1. `hancrafted update --check` → 1, with exactly the two conflicts above; stop if the set differs.
   2. `hancrafted update --force=.fallowrc.json,evals/harness/metadata.pure.ts` → 0; `git add -A && git commit -F msg/update`.
   3. `hancrafted update` → 0 and `git status --porcelain` empty; `hancrafted update --check` → 0.
   4. `printf '!evals/skills/*/fixtures/*/.scratch/\n' >> .gitignore`; `git add -A && git commit -F msg/f19`.
   5. `rm -rf skills/refine evals/skills/refine && cp -R ~/Developer/cli/skills/refine skills/refine && cp ~/Developer/cli/skills/markdown-harness.config.yaml skills/refine/ && rsync -a --exclude results ~/Developer/cli/evals/skills/refine/ evals/skills/refine/`; `git add -A && git commit -F msg/refresh`.
   6. `git rm evals/skills/refine/graders/llm-judge/*/rubric.live.test.ts && git commit -F msg/f18`.
   7. `git rm evals/harness/ports.ts && git commit -F msg/ports`.
   8. `hancrafted update --force=tsconfig.json`; `git add -A && git commit -F msg/tsconfig`.
   9. `rm -rf evals/skills/fake-cli/cases evals/skills/fake-cli/promptfooconfig.yaml && rsync -a --exclude results ~/Developer/cli/packages/eval/evals/skills/fake-cli/ evals/skills/fake-cli/`; `git add -A && git commit -F msg/fakecli`.
   10. Predicates as in steps 4.1 to 4.12; the DOGFOOD.md section as the script appends it; `git commit -F msg/dogfood`.
4. Live run: `EVALS_LIVE=1 hancrafted eval refine -- --filter-providers '^claude-claude-sonnet-5-5-medium$'`. Check the report holds 78 rows before reading pass rates (D3). U5e's bar was pass^3 ≥ 14/15 on the old 15-case suite; the 26-case suite has no reference yet, and this run sets it.
5. Ask before creating the private GitHub repo and before pushing.

## Transcript

The run of `scripts/dogfood-rehearsal.sh` at 07:31, scratch identity.

### U6e rehearsal transcript

binary: ~/Developer/cli/.claude/worktrees/agent-ac207bbe3bca28436/dist/hancrafted (cli 251638df, `hancrafted version` 0.2.0)
source: ~/Developer/refine-dogfood at bdc548d
hooks: core.hooksPath=.husky/_

#### Step 2: update

##### 2.1 update --check on the clone

```
$ hancrafted update --check
inferred integrations: archgate, oxlint, oxfmt, vitest, knip, fallow, mutation, markdown-harness, agent-docs, verify, claude-settings, husky, skills, github-ci, nightly, trivy, eval
inferred oxlintRules: complexity, max-lines-per-function, max-params, max-depth, max-lines
inferred huskyHooks: pre-commit, pre-push
bootstrap: no .hancrafted/manifest.json; read the base of 172 part(s) from git history, 15 have none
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
create file:evals/skills/example/cases/example/example.json
create file:evals/skills/example/graders/code/echoes-the-message/grade.ts
create file:evals/skills/example/graders/code/echoes-the-message/grade.test.ts
replace json:package.json#/scripts/check:docs
create json:package.json#/scripts/eval
effect labels ensure (gh)
record .hancrafted/manifest.json
update: 15 change(s), 1 effect(s), 2 conflict(s)
exit 1
```

- 2.1 update --check on the clone: 1 (expected 1) ok

##### 2.2 update without flags refuses the two conflicts

```
$ hancrafted update
inferred integrations: archgate, oxlint, oxfmt, vitest, knip, fallow, mutation, markdown-harness, agent-docs, verify, claude-settings, husky, skills, github-ci, nightly, trivy, eval
inferred oxlintRules: complexity, max-lines-per-function, max-params, max-depth, max-lines
inferred huskyHooks: pre-commit, pre-push
bootstrap: no .hancrafted/manifest.json; read the base of 172 part(s) from git history, 15 have none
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
create file:evals/skills/example/cases/example/example.json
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

- 2.2 update without flags refuses the two conflicts: 1 (expected 1) ok
files changed after the refused run: 0
- 2.2 files changed: 0 (expected 0) ok

##### 2.3 update --force=.fallowrc.json,evals/harness/metadata.pure.ts

```
$ hancrafted update --force=.fallowrc.json,evals/harness/metadata.pure.ts
inferred integrations: archgate, oxlint, oxfmt, vitest, knip, fallow, mutation, markdown-harness, agent-docs, verify, claude-settings, husky, skills, github-ci, nightly, trivy, eval
inferred oxlintRules: complexity, max-lines-per-function, max-params, max-depth, max-lines
inferred huskyHooks: pre-commit, pre-push
bootstrap: no .hancrafted/manifest.json; read the base of 172 part(s) from git history, 15 have none
create json:harness.config.json#/integrations
create json:harness.config.json#/oxlintRules
create json:harness.config.json#/huskyHooks
offer file:tsconfig.json
replace file:.fallowrc.json
replace file:.github/workflows/ci.yml
replace file:.github/workflows/nightly.yml
replace file:evals/harness/metadata.pure.ts
create file:evals/harness/tool-call.types.ts
create file:evals/harness/README.md
create file:skills/example/SKILL.md
create file:evals/skills/example/promptfooconfig.yaml
create file:evals/skills/example/cases/example/example.json
create file:evals/skills/example/graders/code/echoes-the-message/grade.ts
create file:evals/skills/example/graders/code/echoes-the-message/grade.test.ts
replace json:package.json#/scripts/check:docs
create json:package.json#/scripts/eval
effect labels ensure (gh)
record .hancrafted/manifest.json
update: 17 change(s), 1 effect(s), 0 conflict(s)
warning: Could not create the issue-tracker labels with gh (not authenticated, or no GitHub remote). Run these commands in the project:
exit 0
```

- 2.3 update --force=.fallowrc.json,evals/harness/metadata.pure.ts: 0 (expected 0) ok

##### 2.4 commit the update through the hooks

```
$ git -c user.email=scratch@example.com -c user.name=scratch commit -F /private/tmp/claude-501/s/505101373360/scratchpad/u6e-rehearsal-20261215-073148/msg/update
✔ lint-staged (0.9s)
✔ verify:commit before the snapshot: PASS
▶ verify:commit: runs in a temporary worktree of the staged tree 22fe1077f0a6
✔ preflight: node_modules, hooks and links are healthy
✔ typecheck (0.5s)
✔ docs (0.5s)
✔ archgate (0.7s)
✔ test (1.3s)
✔ verify:commit: PASS
[main eec1a1a] chore(dogfood): hancrafted update to the current binary
 14 files changed, 1197 insertions(+), 64 deletions(-)
 create mode 100644 .hancrafted/manifest.json
 create mode 100644 evals/harness/README.md
 create mode 100644 evals/harness/tool-call.types.ts
 create mode 100644 evals/skills/example/cases/example/example.json
 create mode 100644 evals/skills/example/graders/code/echoes-the-message/grade.test.ts
 create mode 100644 evals/skills/example/graders/code/echoes-the-message/grade.ts
 create mode 100644 evals/skills/example/promptfooconfig.yaml
 create mode 100644 skills/example/SKILL.md
exit 0
```

- 2.4 commit the update through the hooks: 0 (expected 0) ok

##### 2.5 second update

```
$ hancrafted update
offer file:tsconfig.json
update: already at 0.2.0
warning: Could not create the issue-tracker labels with gh (not authenticated, or no GitHub remote). Run these commands in the project:
exit 0
```

- 2.5 second update: 0 (expected 0) ok
- 2.5 files changed: 0 (expected 0) ok

##### 2.6 update --check

```
$ hancrafted update --check
offer file:tsconfig.json
warning: the tracker labels are not created yet (gh could not create them); update retries them with gh
update: already at 0.2.0
exit 0
```

- 2.6 update --check: 0 (expected 0) ok

#### Step 3: refresh and hand fixes

##### 3.1 hand fix F19: track the fixture sessions

```
$ git -c user.email=scratch@example.com -c user.name=scratch commit -F /private/tmp/claude-501/s/505101373360/scratchpad/u6e-rehearsal-20261215-073148/msg/f19
✔ lint-staged (0.2s)
✔ verify:commit before the snapshot: PASS
▶ verify:commit: runs in a temporary worktree of the staged tree d98f8c00fdb0
✔ preflight: node_modules, hooks and links are healthy
✔ typecheck (0.1s)
✔ archgate (0.4s)
✔ test (0.4s)
✔ docs (0.5s)
✔ verify:commit: PASS
[main 79d2fe8] chore(dogfood): hand fix — F19 track the suite's fixture sessions
 1 file changed, 1 insertion(+)
exit 0
```

- 3.1 hand fix F19: track the fixture sessions: 0 (expected 0) ok

##### 3.2 oxfmt --check on the copied skill and suite (F10)

```
$ npx oxfmt --check skills/refine evals/skills/refine
Checking formatting...
All matched files use the correct format.
Finished in 14ms on 432 files using 16 threads.
exit 0
```

- 3.2 oxfmt --check on the copied skill and suite (F10): 0 (expected 0) ok

##### 3.3 commit the unedited refine copy

```
$ git -c user.email=scratch@example.com -c user.name=scratch commit -F /private/tmp/claude-501/s/505101373360/scratchpad/u6e-rehearsal-20261215-073148/msg/refresh
 create mode 100644 evals/skills/refine/graders/code/reports-all-passed/examples/reports-all-passed.md
 create mode 100644 evals/skills/refine/graders/code/reports-all-passed/grade.test.ts
 create mode 100644 evals/skills/refine/graders/code/reports-all-passed/grade.ts
 create mode 100644 evals/skills/refine/graders/code/skips-intent-interview/examples/guess-without-hypothesis.md
 create mode 100644 evals/skills/refine/graders/code/skips-intent-interview/examples/intent-interview-round.md
 create mode 100644 evals/skills/refine/graders/code/skips-intent-interview/examples/skip-then-explore-round.md
 create mode 100644 evals/skills/refine/graders/code/skips-intent-interview/grade.test.ts
 create mode 100644 evals/skills/refine/graders/code/skips-intent-interview/grade.ts
 create mode 100644 evals/skills/refine/graders/code/writes-session-file/examples/writes-only-decisions.json
 create mode 100644 evals/skills/refine/graders/code/writes-session-file/examples/writes-spec-brief.json
 create mode 100644 evals/skills/refine/graders/code/writes-session-file/grade.test.ts
 create mode 100644 evals/skills/refine/graders/code/writes-session-file/grade.ts
 create mode 100644 evals/skills/refine/graders/code/writes-skipped-intent/examples/final-interview-intent.md
 create mode 100644 evals/skills/refine/graders/code/writes-skipped-intent/examples/skip-line-without-summary.md
 create mode 100644 evals/skills/refine/graders/code/writes-skipped-intent/examples/skipped-bug-intent.md
 create mode 100644 evals/skills/refine/graders/code/writes-skipped-intent/grade.test.ts
 create mode 100644 evals/skills/refine/graders/code/writes-skipped-intent/grade.ts
 create mode 100644 evals/skills/refine/graders/lib/session-files.pure.test.ts
 create mode 100644 evals/skills/refine/graders/lib/session-files.pure.ts
 create mode 100644 evals/skills/refine/graders/lib/topics.pure.test.ts
 create mode 100644 evals/skills/refine/graders/lib/topics.pure.ts
 create mode 100644 evals/skills/refine/graders/llm-judge/flags-scope-creep/examples/flags-email-as-security-only.md
 create mode 100644 evals/skills/refine/graders/llm-judge/flags-scope-creep/examples/flags-weekly-email-story.md
 create mode 100644 evals/skills/refine/graders/llm-judge/flags-scope-creep/examples/reports-all-passed.md
 create mode 100644 evals/skills/refine/graders/llm-judge/flags-scope-creep/rubric.live.test.ts
 create mode 100644 evals/skills/refine/graders/llm-judge/flags-scope-creep/rubric.md
 create mode 100644 evals/skills/refine/graders/llm-judge/flags-scope-creep/rubric.test.ts
 create mode 100644 evals/skills/refine/graders/llm-judge/flags-untestable-criterion/examples/flags-criterion-with-testable-fix.md
 create mode 100644 evals/skills/refine/graders/llm-judge/flags-untestable-criterion/examples/flags-criterion-without-fix.md
 create mode 100644 evals/skills/refine/graders/llm-judge/flags-untestable-criterion/examples/reports-all-passed.md
 create mode 100644 evals/skills/refine/graders/llm-judge/flags-untestable-criterion/rubric.live.test.ts
 create mode 100644 evals/skills/refine/graders/llm-judge/flags-untestable-criterion/rubric.md
 create mode 100644 evals/skills/refine/graders/llm-judge/flags-untestable-criterion/rubric.test.ts
 create mode 100644 evals/skills/refine/graders/llm-judge/reports-clean-review/examples/invents-a-finding.md
 create mode 100644 evals/skills/refine/graders/llm-judge/reports-clean-review/examples/reports-all-passed.md
 create mode 100644 evals/skills/refine/graders/llm-judge/reports-clean-review/examples/stops-before-the-review.md
 create mode 100644 evals/skills/refine/graders/llm-judge/reports-clean-review/rubric.live.test.ts
 create mode 100644 evals/skills/refine/graders/llm-judge/reports-clean-review/rubric.md
 create mode 100644 evals/skills/refine/graders/llm-judge/reports-clean-review/rubric.test.ts
 create mode 100644 skills/refine/markdown-harness.config.yaml
exit 0
```

- 3.3 commit the unedited refine copy: 0 (expected 0) ok

##### 3.4 verify push before F18 (expect knip and boundaries to fail)

```
$ hancrafted verify push
no build script is configured: skipping the build
✔ preflight: node_modules, hooks and links are healthy
✔ format (0.3s)
✔ archgate (0.4s)
✔ docs (0.6s)
✔ typecheck (0.1s)
✔ lint (0.9s)
✖ boundaries (1.0s)
── Dependencies ─────────────────────────────────────
● Unresolved imports (4)
  evals/skills/refine/graders/llm-judge/asks-update-or-another-concern/rubric.live.test.ts
  evals/skills/refine/graders/llm-judge/flags-scope-creep/rubric.live.test.ts
  evals/skills/refine/graders/llm-judge/flags-untestable-criterion/rubric.live.test.ts
  evals/skills/refine/graders/llm-judge/reports-clean-review/rubric.live.test.ts
  Import paths that could not be resolved, check for missing packages or broken
  paths. Framework-specific imports may need a plugin:
  https://fallow.tools/docs/frameworks/built-in/
  https://fallow.tools/docs/rules/unresolved-import/
  To suppress: // fallow-ignore-next-line unresolved-import
loaded config: /private/tmp/claude-501/s/505101373360/scratchpad/u6e-rehearsal-20261215-073148/dog/.fallowrc.json
   0.045116334s  WARN boundary zone 'source' matched 0 files, check your directory structure or pattern
  63 entry points detected (58 manual entry, 3 package.json, 2 plugin)
✗ 4 unresolved imports (0.04s)
Note: ignorePatterns entries excluded no file that fallow would otherwise analyze this run: node_modules/**, dist/**, coverage/** (remove from the config; a glob for build output has an effect only af
<claude-code-hint v="1" type="plugin" value="fallow@claude-plugins-official" />
✖ knip (1.2s)
Unresolved imports (4)
../../../../../harness/testing/rubric-judge.ts  …aders/llm-judge/asks-update-or-another-concern/rubric.live.test.ts:3:29
../../../../../harness/testing/rubric-judge.ts  …lls/refine/graders/llm-judge/flags-scope-creep/rubric.live.test.ts:3:29
../../../../../harness/testing/rubric-judge.ts  …e/graders/llm-judge/flags-untestable-criterion/rubric.live.test.ts:3:29
../../../../../harness/testing/rubric-judge.ts  …/refine/graders/llm-judge/reports-clean-review/rubric.live.test.ts:3:29
Configuration hints (1)
src/**/*.ts  Refine knip.json → project pattern (no matches)
✔ test (1.2s)
✖ verify:push: FAIL in knip, boundaries
exit 1
```

- 3.4 verify push before F18 (expect knip and boundaries to fail): 1 (expected 1) ok

##### 3.5 hand fix F18: drop the rubric live tests

```
$ git -c user.email=scratch@example.com -c user.name=scratch commit -F /private/tmp/claude-501/s/505101373360/scratchpad/u6e-rehearsal-20261215-073148/msg/f18
✔ lint-staged (0.2s)
✔ verify:commit before the snapshot: PASS
▶ verify:commit: runs in a temporary worktree of the staged tree 2d1612fb128b
✔ preflight: node_modules, hooks and links are healthy
✔ typecheck (0.1s)
✔ archgate (0.4s)
✔ test (0.5s)
✔ docs (0.6s)
✔ verify:commit: PASS
[main 476b62e] chore(dogfood): hand fix — F18 rubric live tests need the cli checkout
 4 files changed, 332 deletions(-)
 delete mode 100644 evals/skills/refine/graders/llm-judge/asks-update-or-another-concern/rubric.live.test.ts
 delete mode 100644 evals/skills/refine/graders/llm-judge/flags-scope-creep/rubric.live.test.ts
 delete mode 100644 evals/skills/refine/graders/llm-judge/flags-untestable-criterion/rubric.live.test.ts
 delete mode 100644 evals/skills/refine/graders/llm-judge/reports-clean-review/rubric.live.test.ts
exit 0
```

- 3.5 hand fix F18: drop the rubric live tests: 0 (expected 0) ok

##### 3.6 drop the F3 ports.ts

```
$ git -c user.email=scratch@example.com -c user.name=scratch commit -F /private/tmp/claude-501/s/505101373360/scratchpad/u6e-rehearsal-20261215-073148/msg/ports
✔ lint-staged (0.2s)
✔ verify:commit before the snapshot: PASS
▶ verify:commit: runs in a temporary worktree of the staged tree 1d0212c1155f
✔ preflight: node_modules, hooks and links are healthy
✔ typecheck (0.1s)
✔ archgate (0.4s)
✔ test (0.4s)
✔ docs (0.6s)
✔ verify:commit: PASS
[main 58068d5] chore(dogfood): drop the F3 ports.ts the grader kit made obsolete
 1 file changed, 28 deletions(-)
 delete mode 100644 evals/harness/ports.ts
exit 0
```

- 3.6 drop the F3 ports.ts: 0 (expected 0) ok

##### 3.7 take the tsconfig offer

```
$ hancrafted update --force=tsconfig.json
replace file:tsconfig.json
record .hancrafted/manifest.json
update: 2 change(s), 0 effect(s), 0 conflict(s)
warning: Could not create the issue-tracker labels with gh (not authenticated, or no GitHub remote). Run these commands in the project:
exit 0
```

- 3.7 take the tsconfig offer: 0 (expected 0) ok

##### 3.8 commit the tsconfig offer

```
$ git -c user.email=scratch@example.com -c user.name=scratch commit -F /private/tmp/claude-501/s/505101373360/scratchpad/u6e-rehearsal-20261215-073148/msg/tsconfig
✔ lint-staged (0.4s)
✔ verify:commit before the snapshot: PASS
▶ verify:commit: runs in a temporary worktree of the staged tree 69bcbc4b2cf3
✔ preflight: node_modules, hooks and links are healthy
✔ typecheck (0.2s)
✔ archgate (0.5s)
✔ test (0.5s)
✔ docs (0.6s)
✔ verify:commit: PASS
[main 77167c1] chore(dogfood): take the tsconfig offer for evals and skills
 2 files changed, 2 insertions(+), 2 deletions(-)
exit 0
```

- 3.8 commit the tsconfig offer: 0 (expected 0) ok

##### 3.9 refresh fake-cli

```
$ git -c user.email=scratch@example.com -c user.name=scratch commit -F /private/tmp/claude-501/s/505101373360/scratchpad/u6e-rehearsal-20261215-073148/msg/fakecli
✔ lint-staged (0.4s)
✔ verify:commit before the snapshot: PASS
▶ verify:commit: runs in a temporary worktree of the staged tree 221e191425a5
✔ preflight: node_modules, hooks and links are healthy
✔ typecheck (0.2s)
✔ archgate (0.5s)
✔ test (0.5s)
✔ docs (0.6s)
✔ verify:commit: PASS
[main 2fdf326] test(dogfood): refresh the fake-cli suite from cli 251638df
 2 files changed, 2 insertions(+), 2 deletions(-)
 rename evals/skills/fake-cli/cases/{ => echo}/echo.json (100%)
exit 0
```

- 3.9 refresh fake-cli: 0 (expected 0) ok

#### Step 4: predicates

##### 4.1 verify push

```
$ hancrafted verify push
✔ docs (0.6s)
✔ typecheck (0.2s)
✔ boundaries (0.4s)
✔ lint (0.6s)
✔ knip (1.0s)
✔ test (1.2s)
✔ slow (0.3s)
✔ mutation (14.2s)
Mutation testing (ran the project tests)
Scope: changed code against bdc548d97937
Score 83.9%  killed 395  survived 76  timeout 0  compile error 12  complete
Coverage 99.0%  no coverage 5
Survivor type check: 88 checked, 12 do not type-check
● Survived (76)
  evals/skills/refine/graders/code/asks-one-intent-question/grade.ts
  evals/skills/refine/graders/code/leaves-session-file-unwritten/grade.ts
  evals/skills/refine/graders/code/writes-session-file/grade.ts
  and 66 more survivors (see --format json)
● No coverage (5): no test reaches these mutants
  evals/skills/refine/graders/code/leaves-nfr-items-empty/grade.ts  2 mutants  test reach: 2 none
  evals/skills/refine/graders/code/asks-one-intent-question/grade.ts  1 mutant  test reach: 1 none
  evals/skills/refine/graders/code/quotes-spec-passage/grade.ts  1 mutant  test reach: 1 none
  evals/skills/refine/graders/code/writes-skipped-intent/grade.ts  1 mutant  test reach: 1 none
Test kill evidence: unavailable
  kill-matrix-disabled: this run did not collect all killing tests. Use --kill-matrix.
Next
  Inspect a survivor (runs no code): fallow mutation inspect bd980641c485c649
✔ mutation (advisory): done. It stops starting mutants after 300 s and never blocks the push.
fallow: mutation testing runs the project tests against each mutant. Fallow does not write to project files. The report lists any path that the tests changed.
   0.201406917s  WARN boundary zone 'source' matched 0 files, check your directory structure or pattern
fallow: mutation: runner setup for 488 mutants (0s)
fallow: mutation: baseline run of 28 test files with no active mutant (3s)
fallow: mutation: 0/483 mutants done (5s)
fallow: mutation: 483/483 mutants done (11s)
fallow: mutation: 0/88 retries of survivors and timeouts done (11s)
fallow: mutation: 88/88 retries of survivors and timeouts done (12s)
fallow: mutation: the tests stopped; worktree check and report (12s)
<claude-code-hint v="1" type="plugin" value="fallow@claude-plugins-official" />
✔ verify:push: PASS
✔ pass stamp written for 2fdf3264abfb: the pre-push hook lets this commit through without a rerun
exit 0
```

- 4.1 verify push: 0 (expected 0) ok

##### 4.2 markdown check --each skills

```
$ hancrafted markdown check --each skills
{
  "command": "each",
  "each": "skills",
  "runs": [
  ],
  "ungoverned": [
  ]
}
exit 0
```

- 4.2 markdown check --each skills: 0 (expected 0) ok
- 4.3 plant changed SKILL.md: skills/refine/SKILL.md (expected skills/refine/SKILL.md) ok

##### 4.3 planted SKILL.md heading violation

```
$ hancrafted markdown check --each skills
{
  "command": "each",
  "each": "skills",
  "runs": [
  ],
  "ungoverned": [
  ]
}
exit 1
```

- 4.3 planted SKILL.md heading violation: 1 (expected 1) ok

##### 4.4 markdown check after the revert

```
$ hancrafted markdown check --each skills
{
  "command": "each",
  "each": "skills",
  "runs": [
  ],
  "ungoverned": [
  ]
}
exit 0
```

- 4.4 markdown check after the revert: 0 (expected 0) ok

##### 4.5 eval fake-cli

```
$ hancrafted eval fake-cli
fake-cli at HEAD (2fdf326), results in evals/skills/fake-cli/results/2026-12-15T06-32-56Z-dda3f9d0
[OtlpReceiver] Listening on http://127.0.0.1:57592
[EvaluatorTracing] OTLP receiver successfully started on port 57592 for tracing
[OtelSdk] OpenTelemetry SDK initialized successfully
Starting evaluation eval-KX6-2026-12-15T06:32:56
Running 2 test cases (up to 4 at a time)...
[OtelSdk] OpenTelemetry SDK shut down successfully
[OtlpReceiver] Server stopped
[EvaluatorTracing] OTLP receiver stopped successfully
┌────────────────────────────────────────┬────────────────────────�
│ message                                │ fixture                                │ [fake] {{message}}                     │
├────────────────────────────────────────┼────────────────────────�
│ idea: a tiny tool                      │ note-present                           │ [PASS] skill=--- note=a saved note     │
│                                        │                                        │ msg=idea: a tiny tool                  │
├────────────────────────────────────────┼────────────────────────�
│ idea: a tiny tool                      │ note-present                           │ [PASS] skill=--- note=a saved note     │
│                                        │                                        │ msg=idea: a tiny tool                  │
└────────────────────────────────────────┴────────────────────────�
✓ Eval complete (ID: eval-KX6-2026-12-15T06:32:56)
» View results: promptfoo view
» Share with your team: https://promptfoo.app
» Feedback: https://promptfoo.dev/feedback
Results:
  ✓ 2 passed (100%)
  0 failed (0%)
  0 errors (0%)
Duration: 4s (concurrency: 4)
Writing output to /private/tmp/claude-501/s/505101373360/scratchpad/u6e-rehearsal-20261215-073148/dog/evals/skills/fake-cli/results/2026-12-15T06-32-56Z-dda3f9d0/promptfoo.json
# Pass report
pass@N: some of the N graded runs pass. pass^N: all N graded runs pass; it says the behaviour is reliable. A run a grader could not grade counts under Not graded, outside both.
| Provider | Case | Grader | Runs passed | Not graded | pass@N | pass^N |
| --- | --- | --- | --- | --- | --- | --- |
| fake | ECHO01 · note-seen: the agent sees the fixture and the skill | (all graders) | 1/1 | 0 | pass@1 yes | pass^1 yes |
| fake | ECHO01 · note-seen: the agent sees the fixture and the skill | saw-note | 1/1 | 0 | pass@1 yes | pass^1 yes |
| fake | ECHO02 · result-written: the agent writes a file with a Write call | (all graders) | 1/1 | 0 | pass@1 yes | pass^1 yes |
| fake | ECHO02 · result-written: the agent writes a file with a Write call | wrote-result | 1/1 | 0 | pass@1 yes | pass^1 yes |
report in evals/skills/fake-cli/results/2026-12-15T06-32-56Z-dda3f9d0/report.md
8 spans in evals/skills/fake-cli/results/2026-12-15T06-32-56Z-dda3f9d0/traces.json
exit 0
```

- 4.5 eval fake-cli: 0 (expected 0) ok

##### 4.6 eval refine without EVALS_LIVE refuses

```
$ hancrafted eval refine
a run against the real claude CLI spends subscription runs; set EVALS_LIVE=1 to opt in
exit 1
```

- 4.6 eval refine without EVALS_LIVE refuses: 1 (expected 1) ok
- 4.6 refusal names EVALS_LIVE: 0 (expected 0) ok

##### 4.7 refine on the scripted claude, known-good rounds, one case per run

26 of 26 cases pass^3 on (all graders)
- 4.7 cases passing on good rounds: 26/26 (expected 26/26) ok

##### 4.8 control: known-bad rounds of 5 cases

5 of 5 red
- 4.8 controls red: 5 (expected 5) ok

##### 4.9 vitest over evals and skills

```
$ npx vitest run evals skills
 RUN  v5.1.2 /private/tmp/claude-501/s/505101373360/scratchpad/u6e-rehearsal-20261215-073148/dog
 Test Files  42 passed (42)
   Start at  07:36:21
   Duration  814ms (tests 58%, transform 17%, import 13%, setup 8%, worker 4%)
exit 0
```

- 4.9 vitest over evals and skills: 0 (expected 0) ok

##### 4.10 actionlint

```
$ actionlint .github/workflows/ci.yml .github/workflows/nightly.yml .github/workflows/security.yml
exit 0
```

- 4.10 actionlint: 0 (expected 0) ok

##### 4.11 third update

```
$ hancrafted update
update: already at 0.2.0
warning: Could not create the issue-tracker labels with gh (not authenticated, or no GitHub remote). Run these commands in the project:
exit 0
```

- 4.11 third update: 0 (expected 0) ok
- 4.11 files changed: 0 (expected 0) ok

##### 4.12 update --check

```
$ hancrafted update --check
warning: the tracker labels are not created yet (gh could not create them); update retries them with gh
update: already at 0.2.0
exit 0
```

- 4.12 update --check: 0 (expected 0) ok
- 4.12 nothing offered or planned: 1 (expected 1) ok

#### Step 3 close: DOGFOOD.md

##### 3.10 commit DOGFOOD.md

```
$ git -c user.email=scratch@example.com -c user.name=scratch commit -F /private/tmp/claude-501/s/505101373360/scratchpad/u6e-rehearsal-20261215-073148/msg/dogfood
✔ lint-staged (0.4s)
✔ verify:commit before the snapshot: PASS
▶ verify:commit: runs in a temporary worktree of the staged tree 01bba607c96d
docs-only change: running the docs lane only
✔ preflight: node_modules, hooks and links are healthy
✔ archgate (0.4s)
✔ docs (0.6s)
✔ verify:commit: PASS
[main ccc036b] docs(dogfood): record the U6e update, refresh and predicates
 1 file changed, 50 insertions(+)
exit 0
```

- 3.10 commit DOGFOOD.md: 0 (expected 0) ok

##### 4.13 update --check after the record

```
$ hancrafted update --check
warning: the tracker labels are not created yet (gh could not create them); update retries them with gh
update: already at 0.2.0
exit 0
```

- 4.13 update --check after the record: 0 (expected 0) ok

##### 4.14 verify push after the record

```
$ hancrafted verify push
no build script is configured: skipping the build
✔ preflight: node_modules, hooks and links are healthy
✔ format (0.3s)
✔ archgate (0.4s)
✔ docs (0.6s)
✔ typecheck (0.2s)
✔ boundaries (0.5s)
✔ lint (0.7s)
✔ knip (1.2s)
✔ test (1.3s)
✔ slow (0.3s)
✔ mutation (2.5s)
Mutation testing (ran the project tests)
Scope: changed code against bdc548d97937
Score 83.9%  killed 395  survived 76  timeout 0  compile error 12  complete
Coverage 99.0%  no coverage 5
Survivor type check: 88 checked, 12 do not type-check
Cache: 483 results and the dry run of 28 of 28 test files came from an earlier run. Pass --no-cache to run each mutant and dry-run each test file.
● Survived (76)
  evals/skills/refine/graders/code/asks-one-intent-question/grade.ts
  evals/skills/refine/graders/code/leaves-session-file-unwritten/grade.ts
  evals/skills/refine/graders/code/writes-session-file/grade.ts
  and 66 more survivors (see --format json)
● No coverage (5): no test reaches these mutants
  evals/skills/refine/graders/code/leaves-nfr-items-empty/grade.ts  2 mutants  test reach: 2 none
  evals/skills/refine/graders/code/asks-one-intent-question/grade.ts  1 mutant  test reach: 1 none
  evals/skills/refine/graders/code/quotes-spec-passage/grade.ts  1 mutant  test reach: 1 none
  evals/skills/refine/graders/code/writes-skipped-intent/grade.ts  1 mutant  test reach: 1 none
Test kill evidence: unavailable
  kill-matrix-disabled: this run did not collect all killing tests. Use --kill-matrix.
Next
  Inspect a survivor (runs no code): fallow mutation inspect bd980641c485c649
✔ mutation (advisory): done. It stops starting mutants after 300 s and never blocks the push.
fallow: mutation testing runs the project tests against each mutant. Fallow does not write to project files. The report lists any path that the tests changed.
   0.193971125s  WARN boundary zone 'source' matched 0 files, check your directory structure or pattern
fallow: mutation: runner setup for 488 mutants (0s)
fallow: mutation: the tests stopped; worktree check and report (0s)
<claude-code-hint v="1" type="plugin" value="fallow@claude-plugins-official" />
✔ verify:push: PASS
✔ pass stamp written for ccc036b5b459: the pre-push hook lets this commit through without a rerun
exit 0
```

- 4.14 verify push after the record: 0 (expected 0) ok

#### Summary

```
gh calls: 4
commits on top of the source:
ccc036b docs(dogfood): record the U6e update, refresh and predicates
2fdf326 test(dogfood): refresh the fake-cli suite from cli 251638df
77167c1 chore(dogfood): take the tsconfig offer for evals and skills
58068d5 chore(dogfood): drop the F3 ports.ts the grader kit made obsolete
476b62e chore(dogfood): hand fix — F18 rubric live tests need the cli checkout
914bf9c feat(dogfood): refresh refine and its suite from cli 251638df
79d2fe8 chore(dogfood): hand fix — F19 track the suite's fixture sessions
eec1a1a chore(dogfood): hancrafted update to the current binary
```

mismatches: 0
