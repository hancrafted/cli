# U6 grounding findings

Goal: ground U6, the dogfood unit. U6 covers a new repo made by `hancrafted init` that holds refine and its evals, governed by `hancrafted markdown`; an update path through the CLI; and a modular CI writer. Everything below was read only. Paths are relative to ~/Developer unless they are absolute.

## A. CI catalog

The cli repo has no `.github/` folder. Its hooks call `node packages/cli/src/main.ts verify commit|push --from-hook` (cli/.husky/pre-commit, pre-push).

### Sources

| Workflow | Trigger | Jobs | Runner | Caching | Permissions and secrets | How it calls the gate |
|---|---|---|---|---|---|---|
| content-library ci.yml | push on every branch, no PR (`:10-13`) | static (`:28-65`), unit with a 3 s budget (`:67-101`), export build (`:107-146`), post-build test (`:151-171`), gate aggregator (`:176-191`), Cloudflare preview (`:196-223`) | ubuntu | setup-node npm; archgate bin keyed on the launcher version (`:51-54`) | contents:read; CLOUDFLARE_API_TOKEN and ACCOUNT_ID for preview | npm scripts, one step each; docs lane through `npm run verify:change-kind` (`:43-48`) |
| content-library deploy-cloudflare.yml | workflow_run of CI on main, plus dispatch with a run-id for rollback (`:11-20`) | deploy only: picks the run, downloads its artifact, runs wrangler (`:35-75`) | ubuntu | none | actions:read, Cloudflare secrets, production environment | none: it publishes the artifact CI built |
| content-library deploy.yml | push to main | GitHub Pages redirect stubs, marked TEMPORARY (`:3-6`) | ubuntu | npm | pages:write, id-token | npm build plus a tools script |
| content-library nightly.yml | cron 03:00 plus dispatch | slow lane (`:19-46`), 2 s budget (`:48-70`) | ubuntu | npm, archgate | issues:write | npm scripts, then `tools/test-budget/file-issue.sh` |
| content-library security.yml | PR plus weekly cron | trivy report at exit 0, then gate on HIGH and CRITICAL at exit 1 (`:25-46`) | ubuntu | none | contents:read | trivy-action v0.36.0 |
| skills ci.yml | push and pull_request (`:3-5`), which runs twice per PR push | static (`:15-53`) with a standalone archgate install by curl (`:41-44`), unit (`:55-79`) | ubuntu | npm; archgate keyed on ARCHGATE_VERSION (`:19,37-40`) | contents:read | npm scripts plus change-kind |
| skills nightly.yml | cron plus dispatch | slow lane with Playwright cache (`:29-37`), budget (`:45-65`) | ubuntu | npm, ms-playwright | issues:write | npm scripts plus file-issue.sh, whose default repo is hard-coded to `hancrafted/skills` (skills/tools/test-budget/file-issue.sh:8) |
| skills security.yml | same file as content-library's | | | | | |
| typescript-ai-harness ci.yml | push to main plus PR; never cancels on main (`:7-17`) | static (`:20-56`), unit (`:58-85`), build skipped when there is no build script (`:88-117`), bundle (repo-specific, `:121-149`), e2e matrix on ubuntu and windows (`:153-181`), gate aggregator (`:184-196`) | ubuntu, windows | npm plus a node_modules cache keyed on .nvmrc and the lock (`:34-42`); archgate keyed on the lock | contents:read | one binary call per lane: `npx tsx bin/typescript-ai-harness.mjs verify static|unit` (`:56,85`) |
| typescript-ai-harness nightly.yml | cron plus dispatch | slow (`:17-44`), mutation with a `.fallow` cache that uses restore-keys (`:46-79`), macOS e2e (`:81-92`), report job that files one deduplicated needs-triage issue through github-script (`:94-111`) | ubuntu, macos | as in ci.yml | job-scoped issues:write (`:99-100`) | binary `verify nightly` and `mutation --gate` |
| typescript-ai-harness publish.yml | tag `v*` | verify, then the trivy gate, build and npm publish over OIDC (`:15-69`) | ubuntu | none | id-token:write, no token; removes the `_authToken` line (`:35-43`) | `npm run verify` |
| typescript-ai-harness security.yml | same file, with more comments | | | | | |
| typescript-ai-harness dependabot.yml | weekly, github-actions only | | | | | |

No source has an eval workflow. skills has `test:live` (skills/package.json:26) but no CI job for it.

### What init generates today

- `github-ci` writes ci.yml and nightly.yml with `overwrite: true` (cli/packages/init/src/integrations/github-ci.pure.ts:11-12). Both are close ports of the typescript-ai-harness files. ci.yml has static, unit, build and gate jobs (github-ci-workflow.pure.ts:85-114). It drops the bundle and e2e jobs, which belong to that repo alone. nightly.yml has slow, an optional mutation job and report (github-ci-nightly.pure.ts:81-92).
- Every job's setup is checkout with fetch-depth 0, setup-node from .nvmrc, the node_modules cache, `npm ci` only on a cache miss, an optional archgate cache, then INSTALL_HANCRAFTED (github-ci-steps.pure.ts:39-60).
- The gate is called as `hancrafted verify <plan>` (plan/verify-command.pure.ts:8-10). The plans are quick, commit, all, push, static, unit, nightly and build (verify/src/plan/plan-names.pure.ts:1). The docs lane lives inside verify (verify/src/plan/plans.pure.ts:187), so CI needs no change-kind step.
- `trivy` writes security.yml from one fixed string, also with overwrite (trivy.pure.ts:3-58). It matches the other three repos byte for byte.

### Candidate modules and the best source for each

1. **gate (PR and main)**: start from init's generated ci.yml, which is the typescript-ai-harness shape. It runs one binary call per lane, so the YAML stays small. It runs once per PR because it triggers on push to main plus pull_request. It never cancels a main run, caches node_modules, and has an aggregator `gate` job to require in branch protection. content-library's always() aggregator with skip semantics (`:176-191`) is the same idea. Its push-only trigger is specific to that site.
2. **nightly (slow lane and budget)**: take init's nightly.yml. Its report job deduplicates issues with github-script, so it needs no repo script. That beats `file-issue.sh`, which hard-codes the repo and needs gh.
3. **mutation**: typescript-ai-harness nightly `:46-79`, already ported. The restore-keys on the `.fallow` cache are the important part.
4. **security/trivy**: identical in all four places. Keep init's. Its two-step shape (report everything, block on HIGH and CRITICAL) is the right default.
5. **release/publish**: typescript-ai-harness publish.yml is the only source. It is general for npm packages (OIDC, setup-node `_authToken` workaround, verify and trivy rerun). The npm target is specific to packages. For `hancrafted` itself, the release (U7) needs a binary build matrix and gh release upload, which no source has.
6. **deploy**: content-library only, and specific to the site: Cloudflare Pages, a hard-coded project name and domain, preview per branch, workflow_run promotion of the CI artifact, rollback by run-id (`deploy-cloudflare.yml:45-61`). The general pattern worth a module is "build once in CI, promote the artifact". The provider step stays site-specific. deploy.yml (Pages stubs) is temporary, so drop it.
7. **eval (live or nightly)**: no source exists. A module would run `hancrafted eval <skill>` with `EVALS_LIVE=1` and an agent CLI plus a secret. That spends paid runs, so it should be dispatch-only or a scheduled opt-in. An offline variant could run the fake agent or `--regrade` (see D).
8. **markdown check**: no separate workflow anywhere. It runs inside static as `check:docs` (content-library ci.yml:65, skills ci.yml:53). In the init world it is the `check:docs` script calling `hancrafted markdown check` (markdown-harness.pure.ts:62-66), and verify runs it. It needs no module of its own.
9. **dependabot (github-actions)**: typescript-ai-harness only. It is cheap and general, and it keeps action pins fresh. Worth a module.
10. **e2e OS matrix**: typescript-ai-harness ci.yml:153-181 (ubuntu, windows) plus a macOS nightly. The pattern is general. The content is repo-specific.

### Installing hancrafted in CI: a gap that blocks U6 and U7

- The generated step downloads `https://github.com/hancrafted/cli/releases/download/v<hancraftedVersion>/hancrafted-linux-x64` (github-ci-steps.pure.ts:5-6,13-29). The version comes from `hancraftedVersion` in harness.config.json, which init seeds from HANCRAFTED_VERSION = 0.2.0 (build-plan.pure.ts:25; cli/src/lib/version.pure.ts).
- No release exists, so every generated workflow fails at "Install hancrafted" today.
- `build:bin` is `bun build --compile ... --outfile dist/hancrafted` with no `--target` (cli/package.json:23). It builds for the host only, which is darwin-arm64.
- The U7 plan names only a darwin-arm64 binary (.audit/hancrafted-monorepo.todo.md:60). GitHub runners are linux-x64, and the e2e matrix adds windows-x64 and macos-arm64.
- U7 must cross-compile at least `bun-linux-x64` and publish it under the exact asset name `hancrafted-linux-x64`, or the generated step has to change.
- Before a release exists, U6's dogfood CI has two choices. It can build the binary in-job (`bun build --compile --target=bun-linux-x64`, which needs a setup-bun step and the cli source), or it can run `node packages/cli/src/main.ts`, which works only inside the cli repo.
- The download has no checksum check and no cache.

## B. Updating a repo that already has the harness

- **Rerunning `init` refuses.** `existingHarness` flags `.archgate/`, ESLint configs and typescript-eslint (detect/facts.pure.ts:99-109). `assertCanApply` then throws "Upgrading an existing harness is not supported yet. Nothing was changed." (detect/guard.pure.ts:24-29). Every init with archgate writes `.archgate/`, so a second init on any init-made repo stops at this point.
- **Even without that guard, conflicts refuse.** An `overwrite: true` file whose content differs, a script with a different value, a foreign symlink, a `runCommand` whose writes exist, or a mergeJson value that differs all count as conflicts (apply/conflicts.pure.ts:56-98). `assertNoConflicts` then refuses with "init never replaces what a project already has" (guard.pure.ts:47-55).
- **Idempotent pieces of init:**
  - writeFile with `overwrite: false`, which is "seeded": .nvmrc, harness.config.json, tsconfig.json, skills-lock.json, CLAUDE.md, markdown-harness.config.yaml (build-plan.pure.ts:65-69; skills.pure.ts:89-90; markdown-harness.pure.ts:75-78)
  - appendLines
  - managedBlock (harness:begin/end markers)
  - a `tool`-owned file whose content is already identical (conflicts.pure.ts:59)
  - its own symlinks
- **Tool-owned files, which would overwrite:** ci.yml, nightly.yml, security.yml, `.husky/commit-msg` (skills.pure.ts:95).
- **The only update path is `harness-update`**, a hand-merge skill and not a command. It lives at cli/packages/init/skills/harness-update/SKILL.md, metadata.version 0.2.0. Its steps:
  1. `hancrafted init render <dir> [--packs hmod]` (args.pure.ts:3,14) writes `target/` plus `report.json`, with an owner per file.
  2. The agent merges each file by owner: tool, seeded, block, merged, lines or symlink (SKILL.md:44-51).
  3. skills-lock entries take the rendered entry (`:57`).
  4. The agent runs `npm run verify` at the end.
- **Gaps in that path:**
  - init does not install the skill into a project. No non-test reference exists outside the package.
  - Its test still talks about `npx skills add hancrafted/typescript-ai-harness` (harness-update-skill.test.ts:52), a repo U7 plans to archive.
  - The top-level commands are markdown, init, eval, adr and verify (cli/src/lib/compose.impure.ts:24-31). No `update` or `upgrade` command exists.
- **`adr sync` is the one real idempotent updater.**
  - It copies the packs into `.archgate`, records `adrPacks`, and prints "already in sync" when nothing changed (adr/src/command/adr-command.impure.ts:46-54,72-80).
  - `--check` reports drift and changes nothing (`:34-38`).
  - Paths in the way refuse the whole sync (`:40-44`).
  - The binary embeds the packs, so a new binary followed by `adr sync` updates the ADRs.
- **Skills are pinned by commit** in skills-lock.json, which records source, ref, commit, skillPath and computedHash (init/assets/skills-lock.json). Init installs them with `npx --yes skills@1.9.1 experimental_install --agent claude-code` (skills.pure.ts:5,11-14). No drift check against the lock exists in verify (inferred from grep: no lock or hash check in verify/src). `refine` is not in the curated lock. The lock holds 31 skills and refine is not among them.
- **Version drift between binary and project:** CI reads `hancraftedVersion`. Nothing compares the local binary's version with that pin (inferred). harness-update says the render's `harnessVersion` should match (SKILL.md:28).

## C. Markdown config

- **File name:** `markdown-harness.config.yaml` at the corpus root by default (markdown/src/packages/cli/lib/argv/usage.pure.ts:1). `--root <dir> --config <path>` points elsewhere.
- **Top-level keys:** `frontmatter.rules[]` and `body-structure.rules[]`.
- **Rule shape:** `ruleId`, `intent`, the selectors `folders` and `fileNames`, plus `types` in body-structure only, and `excludeFiles`.
  - Frontmatter rules take `fields.<key>` with presence, allowed, pattern, maxLength and format, plus `unknownKeys: forbidden`, `frontmatter: forbidden` and `assess.stale`.
  - Body-structure rules take `headings[]` with purpose, level, allowed, pattern, minCount, mayHold and presence, plus `undefinedHeadings: forbid`.
- **Selectors are literal and do not recurse.** A folder token selects that folder alone, `./` is the root, there are no globs, and an absent axis means every folder (markdown/CONTEXT.md:286-297). The walker skips dot-directories (markdown-harness.pure.ts:44), so `.claude/skills` and `.agents/skills` copies are never checked from the root.
- **What init writes:**
  - root `markdown-harness.config.yaml` with rules decision-record (`docs/decision-records/`), agent-doc (`docs/agents/`) and glossary (`./` plus GLOSSARY.md) (markdown-harness.pure.ts:6-42)
  - `.archgate/markdown-harness.config.yaml` with an archgate-adr rule (`:44-60`)
  - `check:docs` = `hancrafted markdown check && hancrafted markdown check --root .archgate --config ...` (`:62-66`)
  - All are seeded with `overwrite: false`.
  - Nothing in it governs skills.
- **Example configs that govern skills:**
  - skills/skills/markdown-harness.config.yaml. Its `agentskills-spec` frontmatter rule matches `fileNames: [SKILL.md]` and has `unknownKeys: forbidden`, a name pattern, and a description of at most 1024 characters with a required "Use when" (`:4-36`). Its `skill-body-frame` body-structure rule is closed (`:41-145`), with the frame Overview, When to Use, Context?, Human gates?, enumerated phases with `### N.` steps, Common Rationalizations?, Red Flags?, then Verification and `### N. Learn`.
  - skills/skills/to-review/markdown-harness.config.yaml has `references/` with `frontmatter: forbidden`, plus a prompt.md rule.
  - These run as `mh check --root skills --config skills/markdown-harness.config.yaml`, then each per-skill config with `--root skills/<s>` (skills/package.json:30).
  - The refine SKILL.md headings already fit the frame: Overview, When to Use, Context, Human gates, Starting, Phases, Conventions, Verification and `### 13. Learn`.
- **Sketch for skills/refine** (a root rule, or a `skills/refine/markdown-harness.config.yaml` run with `--root skills/refine`):

```yaml
frontmatter:
  rules:
    - ruleId: agentskills-spec          # copy of skills/skills/markdown-harness.config.yaml:4-36
      folders: [skills/refine/]         # literal; drop folders to cover every skills/*/SKILL.md
      fileNames: [SKILL.md]
      unknownKeys: forbidden
      fields: { name: {...}, description: {...}, compatibility: {...}, metadata: {...} }
    - ruleId: skill-reference
      folders: [skills/refine/references/]
      intent: References are instructions reached by a pointer, not records
      frontmatter: forbidden            # all 8 refine references start with "# ", no frontmatter
    - ruleId: skill-glossary
      folders: [skills/refine/]
      fileNames: [GLOSSARY.md]
      fields: { type: { presence: required, allowed: [{ value: glossary }] }, stale_after: { presence: required, format: datetime } }
    - ruleId: refine-seed
      folders: [skills/refine/assets/]
      fileNames: [TEMPLATE-MAP.md, AGENTS.md]   # both carry frontmatter (type template-map / agent-guide)
      fields: { type: { presence: required } }
body-structure:
  rules:
    - ruleId: skill-body-frame          # copy of skills/skills/markdown-harness.config.yaml:39-145
      fileNames: [SKILL.md]
      undefinedHeadings: forbid
      headings: [...]
```

- **Caveats for the sketch:**
  - assets/SPEC.md and BUG.md are templates without frontmatter. Leave them ungoverned.
  - The eval fixtures under evals/skills/refine/fixtures/**/docs/agents/ are not matched by init's `docs/agents/` rule, because selectors are literal from the root. They stay ungoverned, which is correct.
  - CHANGELOG.md has no frontmatter. Leave it ungoverned.

## D. Refine in a new repo

- **What `hancrafted eval refine` reads:**
  - `<repo>/evals/skills/refine/promptfooconfig.yaml` (eval/evals/harness/promptfoo/run.ts:39-44)
  - a skill installed from `skills/refine` at `--ref`, HEAD by default, via git archive. It must be committed.
  - promptfoo found on `node_modules/.bin` of an ancestor folder or on PATH (`run.ts:80-86`)
- **Files the new repo needs.** Take them from cli/packages/eval, which is the synced copy the binary was proven against (U5e: 44 of 45 rows). skills/ differs in its test and grader files.
  - skills/refine/: SKILL.md, GLOSSARY.md, CHANGELOG.md, references/ (8 files), scripts/*.sh, assets/
  - evals/skills/refine/: promptfooconfig.yaml, cases/{calibration,workflow}.json (15 cases, 24 javascript asserts, 1 llm-rubric), graders/{code/*/grade.ts, lib/round.pure.ts, llm-judge/, human/}, fixtures/
  - a promptfoo devDependency pinned to `~0.127.0`, plus `yaml`
- **Dependencies on harness internals that an adopter lacks:**
  - **Item 8:** 15 graders import `Grader` and 13 import `verdict` from `../../../../../harness/graders/{grader.types,verdict.pure}.ts`. Two import `GraderContext` from `harness/metadata.pure.ts` and one imports `isRecord` from `harness/guards.pure.ts`. Those resolve to `evals/harness/`, which the new repo does not have. `verdict` is a runtime import, so the graders break at load. The fix is to vendor `evals/harness/graders/` (small) or to rewrite the graders to return `{pass, score, reason}`.
  - **Item 3:** provider ids `file://../../harness/promptfoo/provider.ts` and `judge-provider.ts` are rewritten by suffix to run-folder shims (run-config.pure.ts:5-6,33-43). They work without the file existing, but they read as broken paths.
  - **Item 1:** init has no eval integration: no promptfoo dependency, no `eval` script, no evals/ scaffold.
  - **Item B and item 4:** there is no promptfoo version check, and `npm i -D promptfoo` installs 0.128.0.
  - **Item D:** the adopter check never ran on a real init project; npm, npx, gh and node were stubbed. U6 is the first real run.
  - **Item 2:** add `evals/.promptfoo/` and `evals/skills/*/results/` to `.gitignore`.
  - The grader `*.test.ts` files need vitest and yaml, and some read fixtures through `node:fs`.
- **Running offline with no paid calls:**
  - Real agents refuse without `EVALS_LIVE=1` ("spends subscription runs", cli-agent.ts:56-64).
  - `agent: fake` (adapters/fake.ts) runs `assets/fake-cli.sh`, embedded in the binary. It echoes the first line of SKILL.md and NOTE.md and writes out/result.md. It needs bash, curl, git and tar. refine's config has no fake provider, and a fake run would fail the refine graders. It proves plumbing (install, shims, traces, rows), not refine.
  - `--regrade` replays the latest stored outputs with no agent call (provider-call.ts:25-41,80-82). It needs a prior live run in `results/`. The one llm-rubric case still calls the judge, which is a claude CLI call (inferred). Pass `-- --filter-pattern` or drop that case to stay free.
  - `EVALS_CLAUDE_BIN=<stub>` points the claude adapter at a scripted binary without EVALS_LIVE (eval-settings.pure.ts:9-12; cli-agent.ts:61). That gives an offline run with canned refine replies (inferred and untested).
  - The grader unit tests (`graders/**/grade.test.ts`) are offline today.
  - **Practical U6 bar:** the fake-agent plumbing suite, refine `--regrade` without the rubric case, and the grader unit tests in the gate. The live refine run goes behind dispatch with EVALS_LIVE.
