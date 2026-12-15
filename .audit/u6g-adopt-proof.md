# U6g adopt proof transcript

binary: ~/Developer/cli/.claude/worktrees/agent-af7598015be4fae8d/dist/hancrafted (`hancrafted version` 0.2.0)
clone of: ~/Developer/cli/.claude/worktrees/agent-af7598015be4fae8d at da4a0c39
manifest before: absent

### 1. update --adopt (the report: nothing recorded)

```
$ hancrafted update --adopt
inferred integrations: archgate, oxlint, oxfmt, vitest, knip, fallow, mutation, agent-docs, husky
inferred oxlintRules: complexity, max-lines-per-function, max-params, max-depth, max-lines
inferred huskyHooks: pre-commit, pre-push
adopt: no base from git history; each part is judged against what 0.2.0 writes
missing block:.npmrc#
differs file:.nvmrc
differs file:harness.config.json
missing json:harness.config.json#/integrations
missing json:harness.config.json#/oxlintRules
missing json:harness.config.json#/huskyHooks
missing line:.gitignore#.env
differs file:tsconfig.json
differs file:.oxlintrc.json
differs file:.oxfmtrc.json
differs file:vitest.setup.ts
missing file:vitest.timeout-scale.ts
differs file:vitest.config.ts
differs file:vitest.slow.config.ts
missing file:vitest.build.config.ts
differs file:vitest.live.config.ts
differs file:vitest.live.setup.ts
missing line:.gitignore#coverage/
differs file:knip.json
differs file:.fallowrc.json
missing file:harness-hmod.rulepack.json
missing file:.fallowrc.classifiers.json
missing line:.gitignore#.fallow/
missing file:vitest.mutation.config.ts
missing file:docs/agents/issue-tracker.md
missing file:docs/agents/triage-labels.md
missing file:docs/agents/domain.md
missing file:docs/agents/grilling-voice.md
missing block:AGENTS.md#
differs file:CLAUDE.md
missing block:CODING_STANDARDS.md#
missing file:.lintstagedrc.json
missing block:.husky/pre-commit#checks
missing block:.husky/pre-push#checks
differs json:package.json#/scripts/lint
missing json:package.json#/scripts/format
differs json:package.json#/scripts/format:check
missing json:package.json#/scripts/test
missing json:package.json#/scripts/test:watch
differs json:package.json#/scripts/boundaries
missing json:package.json#/scripts/test:mutation
differs json:package.json#/scripts/prepare
differs json:.archgate/config.json#/baseBranch
missing json:package.json#/devDependencies/vite
missing json:package.json#/devDependencies/husky
missing json:package.json#/devDependencies/lint-staged
missing json:harness.config.json#/hancraftedVersion
adopt: 102 match, 18 differs, 29 missing
adopt: nothing was recorded. Run update --adopt with --keep=<path> for each differing part you own, --force=<path> for each you want replaced by the shipped text, or --force for every differing tool p
exit 1
files changed in the tree: 0
```
- 1. update --adopt (the report: nothing recorded): 1 (expected 1) ok
- 1b. files changed by the report: 0 (expected 0) ok

### 2. update --adopt --force=.none (every differing tool part refused as conflict unknown)

```
$ hancrafted update --adopt --force=.none
update: warning: --force names .none, which update does not ship
inferred integrations: archgate, oxlint, oxfmt, vitest, knip, fallow, mutation, agent-docs, husky
inferred oxlintRules: complexity, max-lines-per-function, max-params, max-depth, max-lines
inferred huskyHooks: pre-commit, pre-push
adopt: no base from git history; each part is judged against what 0.2.0 writes
create block:.npmrc#
create json:harness.config.json#/integrations
create json:harness.config.json#/oxlintRules
create json:harness.config.json#/huskyHooks
create line:.gitignore#.env
conflict unknown file:.oxlintrc.json
conflict unknown file:.oxfmtrc.json
conflict unknown file:vitest.setup.ts
create file:vitest.timeout-scale.ts
conflict unknown file:vitest.config.ts
conflict unknown file:vitest.slow.config.ts
create file:vitest.build.config.ts
conflict unknown file:vitest.live.config.ts
conflict unknown file:vitest.live.setup.ts
create line:.gitignore#coverage/
conflict unknown file:knip.json
conflict unknown file:.fallowrc.json
create file:harness-hmod.rulepack.json
create file:.fallowrc.classifiers.json
create line:.gitignore#.fallow/
create file:vitest.mutation.config.ts
create file:docs/agents/issue-tracker.md
create file:docs/agents/triage-labels.md
create file:docs/agents/domain.md
create file:docs/agents/grilling-voice.md
create block:AGENTS.md#
create block:CODING_STANDARDS.md#
create file:.lintstagedrc.json
create block:.husky/pre-commit#checks
create block:.husky/pre-push#checks
conflict unknown json:package.json#/scripts/lint
create json:package.json#/scripts/format
conflict unknown json:package.json#/scripts/format:check
create json:package.json#/scripts/test
create json:package.json#/scripts/test:watch
conflict unknown json:package.json#/scripts/boundaries
create json:package.json#/scripts/test:mutation
conflict unknown json:package.json#/scripts/prepare
conflict unknown json:.archgate/config.json#/baseBranch
create json:package.json#/devDependencies/vite
create json:package.json#/devDependencies/husky
create json:package.json#/devDependencies/lint-staged
create json:harness.config.json#/hancraftedVersion
effect npm install --save-dev vite@latest husky@latest lint-staged@latest
effect labels ensure (gh)
record .hancrafted/manifest.json
update: 30 change(s), 2 effect(s), 14 conflict(s)
update: nothing was changed. Resolve each conflict, or run update --force to take them.
exit 1
files changed in the tree: 0
```
- 2. update --adopt --force=.none (every differing tool part refused as conflict unknown): 1 (expected 1) ok
- 2b. files changed by the refused run: 0 (expected 0) ok

keep list derived from the conflict lines: .archgate/config.json,.fallowrc.json,.oxfmtrc.json,.oxlintrc.json,knip.json,package.json,vitest.config.ts,vitest.live.config.ts,vitest.live.setup.ts,vitest.setup.ts,vitest.slow.config.ts

### 3. update --adopt --keep=<the conflicting paths> (records the manifest)

```
$ hancrafted update --adopt --keep=.archgate/config.json,.fallowrc.json,.oxfmtrc.json,.oxlintrc.json,knip.json,package.json,vitest.config.ts,vitest.live.config.ts,vitest.live.setup.ts,vitest.setup.ts,vitest.slow.config.ts
inferred integrations: archgate, oxlint, oxfmt, vitest, knip, fallow, mutation, agent-docs, husky
inferred oxlintRules: complexity, max-lines-per-function, max-params, max-depth, max-lines
inferred huskyHooks: pre-commit, pre-push
adopt: no base from git history; each part is judged against what 0.2.0 writes
create block:.npmrc#
create json:harness.config.json#/integrations
create json:harness.config.json#/oxlintRules
create json:harness.config.json#/huskyHooks
create line:.gitignore#.env
kept file:.oxlintrc.json
kept file:.oxfmtrc.json
kept file:vitest.setup.ts
create file:vitest.timeout-scale.ts
kept file:vitest.config.ts
kept file:vitest.slow.config.ts
create file:vitest.build.config.ts
kept file:vitest.live.config.ts
kept file:vitest.live.setup.ts
create line:.gitignore#coverage/
kept file:knip.json
kept file:.fallowrc.json
create file:harness-hmod.rulepack.json
create file:.fallowrc.classifiers.json
create line:.gitignore#.fallow/
create file:vitest.mutation.config.ts
create file:docs/agents/issue-tracker.md
create file:docs/agents/triage-labels.md
create file:docs/agents/domain.md
create file:docs/agents/grilling-voice.md
create block:AGENTS.md#
create block:CODING_STANDARDS.md#
create file:.lintstagedrc.json
create block:.husky/pre-commit#checks
create block:.husky/pre-push#checks
kept json:package.json#/scripts/lint
kept json:package.json#/scripts/format
kept json:package.json#/scripts/format:check
kept json:package.json#/scripts/test
kept json:package.json#/scripts/test:watch
kept json:package.json#/scripts/boundaries
kept json:package.json#/scripts/test:mutation
kept json:package.json#/scripts/prepare
kept json:.archgate/config.json#/baseBranch
create json:package.json#/devDependencies/vite
create json:package.json#/devDependencies/husky
create json:package.json#/devDependencies/lint-staged
create json:harness.config.json#/hancraftedVersion
effect npm install --save-dev vite@latest husky@latest lint-staged@latest
effect labels ensure (gh)
record .hancrafted/manifest.json
update: 26 change(s), 2 effect(s), 0 conflict(s)
  install npm i -D vite@latest husky@latest lint-staged@latest
warning: Could not create the issue-tracker labels with gh (not authenticated, or no GitHub remote). Run these commands in the project:
exit 0
files changed in the tree: 17
```
- 3. update --adopt --keep=<the conflicting paths> (records the manifest): 0 (expected 0) ok
- 3b. hand-written tool files unchanged by the adopt: same (expected same) ok
- 3c. manifest recorded: yes (expected yes) ok

### 4. update --check after the adopt

```
$ hancrafted update --check
kept file:.oxlintrc.json
kept file:.oxfmtrc.json
kept file:vitest.setup.ts
kept file:vitest.config.ts
kept file:vitest.slow.config.ts
kept file:vitest.live.config.ts
kept file:vitest.live.setup.ts
kept file:knip.json
kept file:.fallowrc.json
kept json:package.json#/scripts/lint
kept json:package.json#/scripts/format
kept json:package.json#/scripts/format:check
kept json:package.json#/scripts/test
kept json:package.json#/scripts/test:watch
kept json:package.json#/scripts/boundaries
kept json:package.json#/scripts/test:mutation
kept json:package.json#/scripts/prepare
kept json:.archgate/config.json#/baseBranch
warning: the tracker labels are not created yet (gh could not create them); update retries them with gh
update: already at 0.2.0
exit 0
files changed in the tree: 0
```
- 4. update --check after the adopt: 0 (expected 0) ok

### 5. second update (changes nothing)

```
$ hancrafted update
kept file:.oxlintrc.json
kept file:.oxfmtrc.json
kept file:vitest.setup.ts
kept file:vitest.config.ts
kept file:vitest.slow.config.ts
kept file:vitest.live.config.ts
kept file:vitest.live.setup.ts
kept file:knip.json
kept file:.fallowrc.json
kept json:package.json#/scripts/lint
kept json:package.json#/scripts/format
kept json:package.json#/scripts/format:check
kept json:package.json#/scripts/test
kept json:package.json#/scripts/test:watch
kept json:package.json#/scripts/boundaries
kept json:package.json#/scripts/test:mutation
kept json:package.json#/scripts/prepare
kept json:.archgate/config.json#/baseBranch
update: already at 0.2.0
warning: Could not create the issue-tracker labels with gh (not authenticated, or no GitHub remote). Run these commands in the project:
exit 0
files changed in the tree: 0
```
- 5. second update (changes nothing): 0 (expected 0) ok
- 5b. files changed by the second update: 0 (expected 0) ok

### 6. update --adopt on a repo that has a manifest (refused)

```
$ hancrafted update --adopt --force
update: --adopt is for a repo with no .hancrafted/manifest.json, and this one already has it. Run update without --adopt.
exit 2
files changed in the tree: 0
```
- 6. update --adopt on a repo that has a manifest (refused): 2 (expected 2) ok
- 6b. files changed by the refused adopt: 0 (expected 0) ok

mismatches: 0
