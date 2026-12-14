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
up to date, audited 641 packages in 2s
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
