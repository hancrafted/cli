---
title: Subtraction audit of the three imported packages
description: What was kept, cut or merged when the markdown command, the harness installer and the eval harness became one repository, with the evidence for each part. Read it when you wonder why something is gone.
type: report
date: 2026-12-12
---

# Subtraction audit (U-1)

Read-only audit of the three imported packages before U1, applying Subtract Before You Add: user-visible behavior keeps parity, internal architecture survives only with a reason. One subagent per package marked every module, script, integration, ADR and tooling config keep / cut / merge / extract with evidence (callers, `git log` change counts, what breaks). The per-package tables follow the summary. The slot-pool premise spike is reported separately in [slot-premise-spike.md](../../packages/slots/docs/reports/slot-premise-spike.md).

## Cross-cutting decisions

| decision | verdict | evidence |
|---|---|---|
| ADR direction | **Reverse.** Packs become a versioned product in `packages/adr/packs`; this repo installs them with `hancrafted adr sync` like any target; repo-only ADRs (ARCH/MD/EVAL) stay local; `adr sync --check` fails a hand-edited synced copy. Delete `capture.ts`, `self-apply.ts`, `assets/core-bundle` and the CI bundle-freshness job. | 5 of 20 commits on `packages/init/assets` only re-captured or repaired the copy (e.g. eb1573c, af71780). One install path is then exercised daily instead of in a CI round-trip. Cost: two committed copies of each pack ADR, guarded by `--check`. |
| verify implementations | **Keep init's, delete the other two.** skills `tools/verify` (473 lines) and markdown's npm-script chain map onto init's plans + `extraVerifySteps`. Carry over one thing: the archgate closed-stdin quirk, as a test. | Both were hard-coded fan-outs with no CPU control (survey); `tools/test-budget` duplicates init's `overBudget`, `change-kind.pure.ts` duplicates `docsOnly`. |
| npm self-install of the harness | **Cut the npm install, keep a version pin** in another form (the binary version written into `harness.config.json`). **Blocker:** generated target CI runs on `ubuntu-latest`, so release needs a linux-x64 binary too. | `integrations/verify`, `mutation`, `github-ci` pin `@hancrafted/typescript-ai-harness@HARNESS_VERSION`. |
| apply-time skill scripts | **Cut.** `drive setup` and `setup-husky` writes become planned `Action`s, so `render` can report them. | They write `.claude/settings.json` and `.husky/commit-msg` beside the `claude-settings` and `husky` integrations, invisible to `render`. |
| Windows branches | ~~Cut~~ **Keep: overruled by operator decision C** (macOS and Windows are the first release targets). | `line-endings.ts`, win32 shell and `.cmd` paths stay. |
| markdown conformance | **Shrink.** Keep every fixture folder (minus two files from a finished selector migration); replace the runner with one data-driven vitest file (~150 lines); cut `runHostEntry`/`run-entry.ts` and `cli/assessment.ts`, which exist only for conformance. ARCH-002, 009–012 collapse into one MD-001 (~40 lines). | Measured (code lines, comments and blanks excluded): conformance 3,293 incl. its tests (887 non-test) vs product 4,166 non-test; 17.8k fixture lines. Parity covers 12 live commands with no audit/assess/rejected-config cases, so the fixtures carry real coverage; the runner code does not. |
| markdown comments | **Codemod in U1, no blanket exemption.** Strip name-restating JSDoc and the 496 header lines that cite depcruise rules; move the ~40% that state an invariant into a test or type. | 6,214 comment lines = 55% of non-test src; 15% one-line restating JSDoc (measured); 60/40 split is a 24-block sample estimate. Resolves the sketch's open decision B. |
| markdown docs | **To git history:** `docs/research` (~12.9k lines), `docs/agents` release/verification/grilling, 6 of 12 design records (0002, 0004, 0005, 0008, 0009, 0012). Keep 6 as product decisions. | 0005 and 0008 superseded, 0004 is about the npm tarball, 0012 duplicates. |
| markdown skill scripts | **`assess-hook.mjs` becomes `hancrafted markdown assess --hook`;** cut `query-hook.mjs` (wired nowhere), `init.mjs` (duplicates init), `migrate.mjs` (one-time). Skill text and assets move to hancrafted/skills. | assess-hook is wired in homepage and content-library only. |
| eval trace copy | **Cut** `TraceStore`, `file-trace-store`, `traces.json`; the Phoenix export reads `promptfoo.json` via `spansFromOutput`. | Verified: `promptfoo/cli.ts:35` says `--output` already holds the spans that are rewritten to `traces.json`. |
| eval `Agent` port, `fake` adapter | **Cut both.** `EVALS_CLAUDE_BIN` pointing at `fake-cli.sh` (now a fixture) covers the fake; `CliSpec` is the real extension point. | The core/adapter seam is justified only by deferred runner #166 (decision record 0003). |
| eval grader kit | **One types-only file** (`GraderContext`, `RunMetadata`, `ToolCall`). The sketch's per-run kit materialization is dropped. `proof.pure.ts`, `last-line-contains` move to hancrafted/skills. | Graders import nothing else at runtime except `isRecord`, inlined into its one user. Unverified: promptfoo's TS loader drops `import type`. |
| to-review eval runner | **Stays in hancrafted/skills, not merged.** Port one case to promptfoo if a paid re-run is approved; cut if none within a release. | 4.4k lines (2.7× the promptfoo harness), frozen since Nov 17, depends on the skill's own scripts and the skill-creator viewer. |
| ADR overlap | HADR-002 frontmatter checks duplicate markdown-harness's archgate-adr rule; HADR-003 numbering may move to body-structure (unverified); HMOD-004 belongs in fallow `calls.forbidden`; HMOD-001 overlaps fallow `requireAllFiles`. All 10 eval ADRs go (SKL-001..003 to hancrafted/skills; the rest covered by H-packs). | See per-package tables. |
| eval lint rules | Only `pure-no-node-io` and the size caps survive (oxlint/fallow). Cross-skill and drive rules go to hancrafted/skills; `unit-suffixes` is HCODE-005. | |
| Parity gaps found | `evals:view` and the markdown audit/assess/rejected-config paths are not yet in any parity gate; `.agents/` is missing from the sketch's deletion list. | |

Kept with real users: init `render` (the harness-update skill calls it), `mutation` (push and nightly plans), all 15 integrations (trivy and mutation may later fold into github-ci and fallow+vitest), the copilot adapter (3 rows in the Dec 11 run), the Phoenix export (light use).

Unverified across the audit: archgate running rule tests outside `.archgate/`; body-structure expressing HADR-003's numbering; oxlint expressing the eslint selectors and `no-restricted-properties`; promptfoo's loader and `import type`; run frequency of evals (results are git-ignored).


## Package: packages/init (typescript-ai-harness)

Scope: read-only audit of `~/Developer/cli/packages/init` against `docs/reports/architecture-sketch.md`. Verdicts: **keep** (moves as-is or re-shelled on ports), **cut** (delete, nothing replaces it), **merge** (folds into another unit), **extract** (leaves init for another package or for data files).

Churn note: `git log --oneline --follow` counts below come from the imported history (192 commits on `packages/init`). Every file's last change is 2026-12-01, because 64 commits landed that day (an oxfmt/comment-strip/refactor sweep). So the last-change date tells you nothing here. Use the count.

### Biggest cuts

1. **The capture pipeline.** Cut `scripts/capture.ts`, `scripts/self-apply.ts`, `assets/core-bundle/`, `bundle.ts#captureBundle` and the CI "bundle freshness and apply smoke" job. Packs live in `packages/adr/packs`, and the monorepo installs them with `hancrafted adr sync`. Five commits did nothing but re-capture or repair the asset (af71780, eb1573c, 98897ca, c1a210b, 46901c4).
2. **The npm self-install.** Today the verify, mutation and github-ci integrations each `npm i -D @hancrafted/typescript-ai-harness@HARNESS_VERSION`. Cut it, and keep a version pin in another form. Blocker: the generated `ci.yml`/`nightly.yml`/`security.yml` run on `ubuntu-latest`, but the sketch builds only darwin-arm64. A target's CI cannot run `hancrafted verify` until a linux build ships.
3. **Two other verify implementations.** Cut `packages/eval/tools/verify` (473 lines) and markdown's `verify` npm chain. Every step they have maps onto init's plan model plus `extraVerifySteps`.
4. **Windows branches.** Cut `line-endings.ts`, the `normalizeLineEndings` Action, `shell: win32` in exec and exec-step, `.cmd` probing and the Windows hints. A darwin-arm64 binary never runs on Windows. Only operator sign-off is needed: Windows users already lose the CLI because of the binary target, not because of this cut.
5. **Apply-time skill scripts.** Replace `drive setup` and `setup-husky` with planned Actions. They write `.claude/settings.json` and `.husky/commit-msg` behind init's back (claude-settings and husky also write those files), and `render` cannot report what they write.
6. **Rule overlap.** HADR-002's presence checks duplicate the mh `archgate-adr` rule. HADR-003 (358 lines) duplicates what markdown body-structure can express. HMOD-004 and HTEST-001 regexes are the sketch's own fallow `calls.forbidden` target. HMOD-001 is fully exempted in this repo (`adrExemptions: {"HMOD-001": ["src/**/*.ts"]}`), so the repo does not actually follow it.
7. **Custom-mode cross-integration conditionals (19 `selected.includes`).** Cut candidate only. The integration toggle is user-visible behavior, so cutting it breaks parity and needs the operator's call. Not recommended for U1.

### ADR direction: reverse it (packs as a product, the monorepo syncs like any target)

**For reversing.** The repo's own copy of the packs arrives through the same `adr sync` path a target uses, so that path runs every day instead of only in a CI round-trip job. Today that round trip needs capture plus a freshness diff plus self-apply plus smoke-apply. After the reversal it is one `adr sync --check` in `verify static`. Packs get a version boundary, so a monorepo-motivated edit cannot reach targets without anyone noticing. Repo-only ADRs (ARCH, MD, EVAL, repo HCODE-006 debt) never mix with shipped ones, and `packs.json` stops needing a member list carved out of a mixed folder. The sketch's dogfood claim is already weak: this repo exempts all of `src/**` from HMOD-001, and the sketch has to rewrite HMOD-001/006 with a `packageGlob` to make one ADR folder serve two layouts.

**For keeping the sketch.** Edit once, govern immediately. Reversal leaves two committed copies of every pack ADR in the repo (the source plus the synced `.archgate/adrs`), so search hits double and a contributor can edit the wrong copy. Mitigation: `adr sync --check` fails on any hand edit of a synced file. The `.rules.test.ts` files also need a runner outside `.archgate/`. I did not verify whether archgate's rule tests assume the `.archgate` layout.

**What breaks.** CI job `bundle` (ci.yml:119-146) is replaced. knip's entry `.archgate/adrs/*.rules.ts` and the oxlint/fallow `.archgate/**` ignores point at the synced copies, and `packages/adr/packs/**` needs its own entries. Sketch §5 ("Source of truth: root `.archgate/adrs/`") and rule 12 (`gen-embedded.ts` embeds from `packages/adr/packs`) must be rewritten. HADR-005's symlinks keep working because they target the synced copies. Retire policy (`harness-bundle.json` `retired`/`domains`) moves into the pack manifest unchanged.

### Verify: what must survive

| capability | init `src/verify` | eval `tools/verify` | markdown npm chain | survives as |
|---|---|---|---|---|
| plans quick/commit/verify/push/static/unit/nightly/build | yes | verify, commit | verify, verify:commit | init's plans |
| docs-only change kind | `change-kind.ts` | `change-kind.pure.ts` (same rule) | no | init's |
| `requires` gating (skip absent script/bin/file) | yes | no | no | init's, which is what makes one plan set work on every repo |
| preflight (node_modules, hooks, links) | yes | no | no | init's |
| fast-test budget | `budget.ts` | `tools/test-budget` (+ `file-issue.sh`) | no | init's, with eval's issue filing dropped or moved to an `extraVerifySteps` entry |
| build decision by `buildGlobs`/merge-base | yes | no | `npm run build` always | init's; markdown sets `buildScript` |
| repo-specific steps | `extraVerifySteps` | `check:skills`, `archgate --strict` | `conformance`, depcruise | `extraVerifySteps` |
| cross-process exclusion | `lock.ts`+`test-lock.ts` | none | none | slots (sketch) |
| load sampling | `load.ts` (workers + timeout) | none | none | `testTimeout` only; slots supply workers |

### Table

| item | verdict | reason | evidence |
|---|---|---|---|
| `src/cli.ts` | merge | Split into `index.ts` (argv) plus the clack prompt shell, as the sketch says. It also hosts the `verify`, `mutation` and `render` subcommands, which move with their packages. | 153 lines, 16 commits; the only importer of exec, summary, preset, prompt-util |
| `src/run.ts` | merge | `detectOrStop` (cli) and `run()` (scripts + 9 tests) wrap detect+plan+apply in 23 lines. Fold into init's entry. | callers: cli.ts, self-apply, e2e, smoke-apply, 9 tests |
| `src/plan.ts` | keep | Pure `answers,facts → Action[]`. The core seam. | 63 lines, 11 commits |
| `src/types.ts` | keep (slim) | The `Action` union is the contract. The 15 `XChoice = Record<string,never>` aliases plus `SubChoice` are 60 lines of empty types: key the choices on `IntegrationId` and drop them. | 139 lines, 20 commits (most churned file) |
| `src/apply.ts` | keep | The single executor, re-shelled on `fs`/`proc`. `dryRun` has no production caller (cli previews with `buildPlan` instead), only tests. Cut the flag, or route cli `--dry-run` through it. | 195 lines, 13 commits; `dryRun` only in apply/merge-actions/run/agent-docs tests |
| `append-lines`, `managed-block`, `json-merge`, `package-json` | merge | Apply-step helpers with one caller each (apply.ts). Group as `apply/*.pure.ts`. | each has 1 non-test importer |
| `src/line-endings.ts` + `normalizeLineEndings` Action | cut | CRLF fix for skills installed on Windows. A darwin-arm64 binary never runs there. | 15 lines; importers: apply, summary, report; added for Windows (README "Windows, Linux and macOS") |
| `src/json-format.ts` | keep | Writes JSON that already passes `oxfmt --check` before any dependency is installed. | 4 template importers; bug-fix commit d98dd96 shows real use |
| `src/detect.ts`, `src/facts.ts` | keep | Greenfield guard (stops on eslint, pnpm, yarn, an existing harness). This is user-visible behavior. | 11 importers of facts |
| `src/typescript-policy.ts` | keep | TS 6 vs 7 decision, user-visible notice. | 1 caller (plan), tested |
| `src/preset.ts` | keep | `--yes` = full preset. | 1 commit; cli |
| `src/prompt-util.ts` | merge | 9-line `orExit`. Goes into the prompt shell. | 4 callers, all prompt code |
| `src/summary.ts` | merge (later) | Walks `Action[]` a second time to print the plan. `render/report.ts` walks it a third time. One renderer would do. | 53 lines, 8 commits |
| `src/labels.ts` | keep | Creates GitHub tracker labels through `gh`. The agent-docs integration depends on it. | apply, cli, agent-docs |
| `src/exec.ts`, `src/git.ts`, `src/git-env.ts` | cut → host | Sketch already moves these to the host `Proc` and `baseEnvironment`. | 14/13/23 lines; git-env has 8 importers |
| `src/test-git.ts` | extract | Test helper, belongs in `@hancrafted/host/testing`. | 0 production importers, 10 tests |
| `src/harness-config.ts` | cut | `HARNESS_VERSION` read from package.json becomes the binary's version constant. `HARNESS_PACKAGE` dies with the npm package. | 4 importers: render, verify/mutation/github-ci integrations |
| `src/bundle.ts` | extract (→ adr), cut `captureBundle` | Pack reading belongs in `adr`. `captureBundle`/`projectRootOf`/`import.meta.url` exist only for the capture flow. | 93 lines, 7 commits; `captureBundle` callers: capture.ts only |
| `src/manifest.ts` | extract (→ adr) | Pack manifest parse, select and retire policy. The retire logic must survive (user-visible deletes). | 123 lines; 5 importers |
| `src/skills-lock.ts` | keep | Reads the pinned skills lock asset. Needs the `assets` port in place of `import.meta.url`. | 2 importers + refresh-skills |
| `src/render/*` | keep | It has a real user, the shipped `harness-update` skill (`npx …@<version> render <dir>`, pinned by `harness-update-skill.test.ts`). The skill's pin form changes when there is no npm package. | 1 feature commit f00415a; README §Update; skills/harness-update/SKILL.md |
| `src/verify/plans.ts`, `change-kind`, `config`, `read-config`, `types`, `budget`, `preflight` | keep → verify | These plans are the verify that survives (see the table above). | plans 185 lines, 5 commits |
| `src/verify/scheduler.ts` | keep → verify | `Hold` is replaced by leases (sketch). | 143 lines |
| `src/verify/lock.ts`, `test-lock.ts` | cut → slots | slots replaces the per-repo flock. Keep the stale-reclaim timings. | 162+64 lines |
| `src/verify/load.ts` | merge | Keep `timeoutFor`. `workersFor` and idle sampling are superseded by the slot's cpu share. | 51 lines |
| `src/verify/exec-step.ts`, `git-facts`, `checkout-facts` | keep (re-shell) | On ports. Drop the `WINDOWS` branch. | exec-step:12,27,86 |
| `src/verify/command.ts` | keep → verify | CLI shell. | 87 lines |
| `src/mutation/*` | keep → verify | Real user: the push plan's `MUTATION` step and the nightly gate. Fix the `process.execPath`+`node_modules/fallow/bin` spawn, which breaks under bun. | invocation 67, command 83 lines; plans.ts `test:mutation` |
| integration `archgate` | keep | Core of the product. Its bundle reading moves to `adr` (`packPlan`). | 13 commits |
| integration `oxlint` | keep | Sub-option prompt (clean-code caps). | 4 commits |
| integration `oxfmt` | keep | Tiny (16+17 lines). | 2 commits |
| integration `vitest` | keep | Writes 4 configs. | 6 commits |
| integration `knip` | keep | Small. Its template carries 4 cross-integration conditionals. | 2 commits |
| integration `fallow` | keep | Zone generation is used by sketch rule 5 here too. | template 120 + zones 92 lines |
| integration `mutation` | merge into `fallow`+`vitest` | 29 lines. Its deps duplicate fallow's, plus the harness self-dep and `vite`, which vitest already installs. Its only artifact is `vitest.mutation.config.ts` + `test:mutation` script. Keep the id for parity, or fold if toggles go. | `devDependencies` overlap fallow/vitest; 3 commits |
| integration `verify` | cut (self-install) / keep (scripts) | Exists to install the harness npm package and add `verify:*` scripts. Once verify is a binary, only the scripts remain, and they need a binary on PATH. | 26 lines; `HARNESS_PACKAGE@HARNESS_VERSION` |
| integration `markdown-harness` | keep (rewire) | Installs `@hancrafted/markdown-harness` to get `mh`. With the binary, `check:docs` calls `hancrafted markdown check` and the dep install goes away. | template `checkDocsScript` |
| integration `agent-docs` | keep; extract `docs.ts` | 193 lines of markdown held in TS strings. Move them to `assets/agent-docs/*.md` and ship through the assets manifest. | docs.ts keys `docs/agents/*.md` |
| integration `claude-settings` | keep | 12+46 lines. drive setup also writes `.claude/settings.json` (a second writer). | drive/scripts/setup/hooks.pure.ts `SETTINGS_FILE` |
| integration `husky` | keep | Hook managed blocks. setup-husky also writes `.husky/commit-msg` (a second writer). | 7+10 commits |
| integration `skills` | keep install; cut apply-time scripts | `npx skills experimental_install` is how skills arrive. `DRIVE_SETUP_COMMAND` and `COMMIT_GATE_COMMAND` run code fetched at apply time. That needs the network, writes files the plan doesn't know about, and `render` (recordOnly exec) can't report them. Replace them with planned Actions or a follow-up notice. | skills/index.ts:27-28; render/command.ts `recordOnly` |
| integration `github-ci` | keep (rewire) | Installs the harness package to run `npx typescript-ai-harness verify` on `ubuntu-latest`. Needs a linux binary plus a setup step. | steps.ts `HARNESS_COMMAND`; ci.ts:55,68 |
| integration `trivy` | merge into `github-ci` | 14 lines, writes one workflow file. Keep the id if the toggle stays. | 2 commits |
| `src/integrations/registry.ts` | keep | Static array. | 14 commits |
| `scripts/capture.ts` | cut | Packs become source, not a captured copy. | 4 commits; CI `bundle` job; prepack hook |
| `scripts/self-apply.ts` | cut | Replaced by `hancrafted adr sync --check` on the monorepo. | CI ci.yml:138 |
| `scripts/smoke.ts` | merge | Boot-smokes `dist/cli.mjs`. Becomes sketch rule 20 `binary-smoke.ts`. | 2 commits |
| `scripts/smoke-apply.ts` | merge | Packs a tarball and proves HADR-003 governs a foreign target. Fold the negative control into `binary-smoke`/`parity-init`. The tarball redirect dies with npm. | 7 commits; `packHarness`, `redirectHarnessInstallToTarball` |
| `scripts/e2e.ts` | keep → `scripts/parity-init.ts` | Greenfield generate, install and verify. The strongest parity proof. | 17 commits; ci.yml:150, nightly e2e-macos |
| `scripts/refresh-skills.ts` | keep | Maintainer tool for `assets/skills-lock.json`. Drop its win32 shell. | 4 commits |
| `assets/core-bundle/` | cut | Becomes `packages/adr/packs`. | 20 commits on `assets/`, 5 of them re-capture/repair |
| `assets/skills-lock.json` | keep | Product data (pinned skills). Its curated sources include `hancrafted/markdown-harness`, which this monorepo absorbs, so check where that skill's source repo moves. | CURATED in skills/template.ts |
| ADR HADR-001 (content budget) | keep | No linter equivalent. | 53-line rule |
| ADR HADR-002 (layout + frontmatter) | merge (partial) | The frontmatter presence and type checks duplicate the mh `archgate-adr` rule in `.archgate/markdown-harness.config.yaml`. Keep the flat-layout, id↔filename and rules⇔sibling checks. | 180-line rule; commit 0cbdc50 already moved frontmatter to mh |
| ADR HADR-003 (body shape) | merge (inferred) | Six required H2 sections and the Do's/Don'ts structure are what markdown `body-structure-harness` heading spines express. The ordered-list numbering checks may not be expressible there (unverified). | 358-line rule |
| ADR HADR-004 (rules files) | keep | Rule ⇔ test sibling. | 81 lines |
| ADR HADR-005 (symlink claude rules) | keep | Real symlinks; init writes them. | 85 lines |
| ADR HCODE-001 (toolchain) | keep | Prose, no rule. Describes oxlint/oxfmt/fallow. | no rules.ts |
| ADR HCODE-002 (no suppressions) | keep | oxlint has no ban on its own disable comments. | 72 lines |
| ADR HCODE-003 (comments) | keep | No oxlint equivalent. The largest rule, and markdown's 6.2k comment lines need the sketch's `jsdocGlobs` exemption. | 487 lines |
| ADR HCODE-004 (pointer markers) | keep | No equivalent. | 153 lines |
| ADR HCODE-005 (unit naming) | keep | No oxlint rule for unit suffixes. Also replaces eval `tools/lint/unit-suffixes`. | 97 lines |
| ADR HDEP-001 (admission bar) | keep | Prose. | no rules.ts |
| ADR HDEP-002 (version ranges) | keep | `.npmrc save-prefix=~` and the range form. No linter covers this. | 90 lines |
| ADR HDEP-003 (graph base) | keep | Prose over fallow config. fallow enforces it. | no rules.ts |
| ADR HMOD-001 (source layout) | merge into fallow | `coverage.requireAllFiles` plus zone globs already flag a file outside a Package (sketch rule 19). This repo exempts all of `src/**` from it. | 66 lines; harness.config.json `adrExemptions` |
| ADR HMOD-002 (classifiers + names) | keep | Filename grammar. No linter. | 88 lines |
| ADR HMOD-003 (types classifier) | keep (partial overlap) | fallow's classifier zone `types → types` covers import direction but not "no runtime export" or `import type`. | 91 lines; zones.ts:82 |
| ADR HMOD-004 (pure classifier) | merge into fallow | Regex bans on Date/Math.random/process. Sketch row 8 already prefers fallow `boundaries.calls.forbidden`, and init's rule pack already bans builtins in `.pure`. | 86 lines; fallow/template.ts `hmod-pure-no-builtins` |
| ADR HMOD-005 (impure classifier) | keep | Prose only. | no rules.ts |
| ADR HMOD-006 (package boundaries) | keep | Prose; enforced by fallow zones and the rule pack. | no rules.ts |
| ADR HTEST-001 (determinism) | merge (partial) | Clock and random bans in tests. oxlint `no-restricted-globals` covers bare globals but not member calls like `Date.now()`, so the regex rule stays for those. Low priority. | 89 lines |
| ADR HTEST-002 (test shape) | keep | describe blocks and AAA markers. No linter. | 155 lines |
| ADR HTEST-003 (test lanes) | keep | Prose for verify's lanes. | no rules.ts |
| `.archgate/harness-bundle.json` | extract (→ adr packs manifest) | `domains`/`retired`/`packs` become `packs.json`. | parseManifest |
| `.archgate/rules.d.ts` | keep (in pack) | Shipped supporting file. | `supportingFiles` |
| `.archgate/config.json`, `INDEX.md`, `lint/`, `markdown-harness.config.yaml` | merge into root | Repo config. | — |
| `package.json` | cut | npm bin, tsup, prepack capture, 20 scripts. Root owns devDeps; the package has no scripts (sketch). | — |
| `package-lock.json`, `.npmrc`, `.nvmrc` | cut → root | Sketch. | — |
| `tsup.config.ts`, `bin/` | cut | bun compile replaces them. | tsup entry `src/cli.ts` |
| `tsconfig.json` | merge | Per-package composite extends root. | — |
| `vitest.config.ts`, `vitest.slow.config.ts`, `vitest.mutation.config.ts`, `vitest.setup.ts` | merge into root projects | The setup file clears git env vars (commits 81181ab, 9956c73). Keep that behavior. | — |
| `.oxlintrc.json`, `.oxfmtrc.json`, `.fallowrc.json`, `knip.json`, `.lintstagedrc.json` | merge into root | knip `ignoreDependencies` hides 4 real deps. Re-check at root. | knip.json |
| `harness.config.json` | merge into root | Its HMOD-001 exemption over `src/**` is the evidence above. | — |
| `markdown-harness.config.yaml` | merge into root | — | — |
| `.husky/`, `.github/workflows/` | cut → root | CI `bundle` job dies with capture. `publish.yml` dies with npm. | ci.yml:119-146 |
| `.agents/skills/` (45 vendored), `skills-lock.json` (root) | cut from package | Installed copies, not product. The root installs them once. | — |
| `skills/harness-update` | keep | The `render` user. Its pin form changes. | harness-update-skill.test.ts |
| `skills/release` | cut | npm release flow, replaced by the binary `release.yml`. | — |

### Could not verify

- Whether archgate runs `.rules.test.ts` outside `.archgate/`. This decides how pack rule tests run under `packages/adr/packs`.
- Whether markdown `body-structure-harness` can express HADR-003's ordered-list numbering and the `**DO**` prefix checks.
- Whether the operator plans a linux binary. Without one, generated target CI cannot run verify.
- Whether anyone deselects integrations in custom mode (no telemetry). The 19 cross-integration conditionals depend on that.
- oxlint support for `no-restricted-properties` (would retire more of HTEST-001/HMOD-004).

## Package: packages/markdown (markdown-harness 0.0.7)

Goal: before U1, mark what of the imported markdown package survives into the `hancrafted` monorepo. Parity (`scripts/parity-markdown.ts`) holds user-visible behaviour. Internal machinery must earn its place. Read-only audit; nothing in the repo was edited.

Measured (this checkout, nonblank lines): product src outside conformance 9,687 lines, of which 5,521 are comments, so **4,166 lines of executable product code**. Product unit tests 14,880 lines. Conformance src 1,580 (693 comments) + conformance tests 3,507 (1,101 comments) + ARCH-002 rules/tests 1,039 raw + ARCH-002/009/010/011 prose 442 + fixtures 727 files / 17,826 lines. Churn: 301 commits touch the package, 143 touch src, 77 touch conformance or fixtures. Product packages last changed 2026-10-05 (frontmatter, body-structure, config-contract) or 2026-11-14 (cli, foundation, response-contract).

Churn column format: `c=<commits> last=<date>` from `git log --oneline -- <path>` in ~/Developer/cli (history imported, so counts before the 2026-10-08 skills move need `--follow`).

### Source packages and notable modules

| item | verdict | reason | evidence |
|---|---|---|---|
| `src/packages/frontmatter-harness/` | keep | Product: the frontmatter Module (check, query, audit, assess, config validation). | 2,571 nonblank prod (1,570 comments); c=47 last=2026-10-05; parity `check --frontmatter` exercises it |
| `src/packages/body-structure-harness/` | keep | Product: the body-structure Module. | 2,041 prod (981 comments); c=27 last=2026-10-05; parity `check --body` |
| `src/packages/response-contract/` | keep | The JSON envelope is the user-visible contract parity compares byte for byte. | 912 prod (505 comments); 29 prod importers; c=26 last=2026-11-14 |
| `src/packages/config-contract/` | merge | Types only, 3 export lines in `index.ts` over 368 lines (319 comments). Fold into markdown's `src/contract.ts`/types; a separate zone buys nothing once ARCH-012 goes. | 23 prod importers; c=17 last=2026-10-05; no tests dir (AGENTS.md admits depcruise cannot see its edges) |
| `src/packages/foundation/lib/{yaml,document,frontmatter,config,rules,tree,read}` | keep | Core parsing, selector and config logic both Modules share. | c=2..14 each; 1,800+ lines; every Module imports `read-corpus.ts` (15 importers), `yaml-document.ts` (10) |
| `foundation/lib/platform/node-host.impure.ts` | keep (U1), cut later | The declared builtin gate; sketch keeps it for U1 and later moves it onto host `Fs`. | 236 lines; c=6 last=2026-11-14; sketch §3 row `markdown` |
| `node-host.impure.ts` `runHostEntry` + `foundation/run-entry.ts` | cut | A `spawnSync(process.execPath, …)` living in the product gate only so conformance can run `dist/`. Breaks under `bun --compile` (sketch already flags it). | only importers: `conformance/{run-spec-folder,spec-folder,rejected-config-case,selector-translation}.ts` |
| `foundation/{host-path,list-directory,read-text}.ts` path wrappers | cut | Wrap `node:path`/reads; sketch §2 already deletes "markdown's six path wrappers". | host-path 8 importers, read-text 11; replace with `node:path` posix + `Fs` |
| one-line re-export facades (`foundation/{check-paths,intent-faults,path-shape,pattern-dialect,selector-grammar,rule-selection,yaml-document}.ts`, `cli/declared-module.ts`, `conformance/coverage-closure.ts`, `config-contract/index.ts`) | merge | Each is 1-3 lines of `export … from './lib/…'` plus a narrative header. The "Package entry point vs lib" double home (ARCH-004) doubles file count; sketch wants one `src/index.ts` + optional `contract.ts`. | code lines per file 1-3 (counted); ~11 files |
| `cli/assessment.ts` | cut | A facade exported only so a conformance test can call `pathAssessment`. Production code shaped by test machinery. | 0 prod importers; 1 importer: `conformance/tests/frontmatter-tier.test.ts:25` |
| `cli/cli.ts` | cut | Node shebang entry; `packages/cli` becomes the entry. | sketch §3; 6 code lines |
| `cli/lib/runtime/node-support.pure.ts` | cut | Refuses unsupported Node versions; meaningless inside a bun-compiled binary that ships its own runtime. | 86 lines; 1 caller `termination.pure.ts:21`; c=3 last=2026-09-22. Parity risk: none, the check passes on every supported host |
| `cli/lib/argv`, `cli/lib/run` | keep | Argument grammar and termination are user-visible; parity depends on them. | c=13 and c=31, last=2026-11-14 |
| `cli/module-set.ts` + "dynamic Module set" generics | keep, simplify later | Two Modules, one roadmap item (#63) for a third. The generic port (`PinnedModule`, return-position variance notes) is speculative for N=2 but cheap to keep; do not grow it. | 43 lines; README roadmap row "A second Module: folders and files (#63)" |
| `src/packages/AGENTS.md` | cut | Tour of ARCH-003..008 and depcruise; all superseded by HMOD-* and fallow. Cites `docs/workshop/probe/adr-routing/measurement.md`, which does not exist. | `ls docs/workshop` → no such dir |
| `src/packages/conformance/` (runner machinery) | shrink | See "Conformance" below. Replace ~4k lines of runner/tier/enrolment/marker code with one data-driven golden test. | 1,580 prod + 3,507 test nonblank; c=55 last=2026-11-14 |
| `conformance/selector-translation.ts`, its test, `fixtures/conformance/frontmatter/{corpus-attribution,witness-cases}.json` | cut | Proves the glob → two-literal-axes migration (design-ADR 0007, 2026-09-21). That migration is finished; the frozen halves are history. | json c=1 each last=2026-09-21; test c=7 last=2026-09-22; 222+164+146 lines |
| `conformance/run-spec-folder.ts` + `tests/conformance-script.test.ts` | cut | A second CLI (`npm run conformance --path`) for running one folder, plus a test of that CLI. `vitest -t <folder>` does the same. | 158 + 246 lines; c=4/5 |
| `conformance/tier-record.ts`, `tier-enrolment.ts`, `case-marker.ts`, `case-corpus.ts`, `lib/{tier,marker,case,translation}` | cut | Meta-machinery: registers tiers, asserts every tier has a runner, scans `<!-- expect: -->` markers. A glob over fixture dirs in one test file replaces it. | enrolment test 81 lines; tier-record 77; marker-scan 31 |
| `conformance/config-fault-catalog.ts` coverage-closure | shrink | The one non-trivial property: every `CONFIG_*` code has a rejected-config case and none is undeclared. Keep as a ~20-line assertion in the golden test; drop the hand-written duplicate list (derive the set from fixtures, compare to the type via `satisfies`). | 76 lines, c=15 (churns every time a code is added) |

### Fixtures

| item | verdict | reason | evidence |
|---|---|---|---|
| `fixtures/conformance/body-structure/` (51 spec folders) | keep | Golden CLI-boundary spec written from the spec, not the code. Covers every body-structure config key; parity's 12 invocations on 3 live repos cannot. | 441 files, 12,594 lines; c=10 last=2026-10-05 |
| `fixtures/conformance/integrated/` (12 folders) | keep | Both Modules on one tree, plus the 2026-11-14 scoped-check/`--intents` freezes. | 73 files; c=15 last=2026-11-14 |
| `fixtures/conformance/rejected-config/` | keep | Only place config-error envelopes and fault order are frozen; parity runs no rejected config. | 170 files; c=14 last=2026-10-05 |
| `fixtures/conformance/frontmatter/` | merge | Old single-root tier "not yet split"; split into spec folders like body-structure so one runner shape fits all. Drop the two translation JSONs (above). | 43 files; c=4 |
| per-case `<!-- expect: -->` markers + `verbatim-cases.json` | shrink | Restate what `expected-check.json` already freezes. The PASSES-vs-UNGOVERNED gap they cover (by copying each case into its own root and re-running) is cheaper closed by an `expected-query.json` per folder. | body-structure-tier.test.ts 845 lines exists mostly to reconcile markers with frozen files |
| `fixtures/conformance/README.md` | shrink | 80+ lines of how-to for the cut runner; keep 10 lines: layout + "these are spec". | |

### Scripts (package.json and skills)

| item | verdict | reason | evidence |
|---|---|---|---|
| `build`, `prepack` | cut | tsc→`dist/` + npm tarball; replaced by `bun build --compile`. | sketch: no per-package scripts |
| `verify`, `verify:commit` | cut | Root `hancrafted verify` replaces. `verify` still calls the retired `mh --check` via devDep `@hancrafted/markdown-harness ~0.0.5` (self-dogfood on an old release). | package.json |
| `lint:boundaries`, `knip`, `format*`, `test*`, `prepare` | cut | Root toolchain. | sketch §6 |
| `conformance` | merge | Becomes a normal vitest file run by `verify unit`. | |
| `skills/markdown-harness/scripts/assess-hook.mjs` (+ `activity-log.mjs`) | merge → `hancrafted markdown assess --hook` | Only hook in real use: wired in homepage and content-library `.claude/settings.json`; locates mh via `node_modules/@hancrafted/markdown-harness/package.json` `bin.mh`. Under a binary it becomes a subcommand that reads the hook JSON on stdin and prints `additionalContext`; drop the node_modules lookup and the CSV activity log (255 rows total: 202 ungoverned, 5 stale). | 256+143 lines; `--follow` c=5 first=2026-09-09 last=2026-10-08; tests `cli/tests/assess-hook.test.ts` 678 lines |
| `skills/markdown-harness/scripts/query-hook.mjs` | cut (or fold into the same `--hook` flag on `query` if wanted) | Self-described "round two's stretch prototype" of #221; wired in no repo found. | grep of homepage, content-library, typescript-ai-harness, skills, cli settings: 0 hits; tests 297 lines |
| `skills/markdown-harness/scripts/init.mjs` | cut → `hancrafted init` | Duplicates `packages/init/src/integrations/markdown-harness/` (installs dep, writes `check:docs`). Init should also write the assess hook entry. | 216 lines; init integration exists (37+67 lines) |
| `skills/markdown-harness/scripts/migrate.mjs` | cut | One-shot `mh --check` → `mh check` rewrite. One known straggler (homepage/package.json); fix it by hand at adoption. | 285 lines; `--follow` c=2 first=2026-10-05 |
| `skills/markdown-harness/scripts/setup-demo.mjs` | shrink | Demo scaffolder that resolves `node_modules/.../dist/packages/cli/cli.js` or `npx mh`; rewrite to call `hancrafted markdown query` or drop with the demo. | 197 lines |
| `skills/markdown-harness/SKILL.md` + `assets/` (authoring guides, presets, starter config) | extract → hancrafted/skills | User-facing content installed into adopters (`.agents/skills/markdown-harness` in content-library, typescript-ai-harness). Skill content belongs in the skills repo (sketch already moves eval's SKL-*). Update every `mh`/`npx mh` to `hancrafted markdown`. | 90 + ~1,500 asset lines |
| `skills/prepare-ablation-run/` | extract → eval or cut | Ablation-experiment harness (shell + python + vendored skill copies), unrelated to the markdown command. Cites `docs/evals/ablation/…`, which no longer exists. | ~2,000 lines; `--follow` c=5 last=2026-10-08 |
| `skills/release/` | cut | npm release flow for a package that no longer publishes. | `--follow` c=4 last=2026-10-08 |
| `skills/setup-local-e2e-repo/` | cut | Builds a scratch repo with mh installed from a tarball; `binary-smoke.ts` (sketch row 20) replaces. | 308-line `new-repo.mjs`; c=3 |

### ADRs (`.archgate/adrs`)

| item | verdict | reason | evidence |
|---|---|---|---|
| ARCH-001 dependency admission | merge → HDEP-001/002 | Duplicate of init's HDEP pack. | sketch §5; c=2 last=2026-09-03 |
| ARCH-002 conformance suite (+ 359-line rules, 680-line rules test) | shrink → one short MD-001 | Keep one decision: "fixtures/conformance is spec; changing an expected file is a contract change". Cut the marker rule, case-naming rule, vocabulary-coverage clauses, and the `fixtures/llm-wiki` clause (that dir does not exist). | 136+1,039 lines; c=11 |
| ARCH-003 testing | merge → HTEST-001/002 | Sketch agrees. | c=6 |
| ARCH-004..007 folders, `.types`/`.pure`/`.impure` | merge → HMOD-001..005 | Sketch agrees. | c=8/2/3/2 |
| ARCH-008 module boundaries | merge → fallow zones + HMOD-006 | "Modules never import Modules" is one fallow zone line; no repo-only prose needed. Sketch's MD-002 "Module half" can be zero ADRs. | 101 lines, c=4 |
| ARCH-009 conformance runners | cut | Governs the runner machinery being cut (tier records, enrolment, paired coverage/closure call). | 108 lines, rules: false, c=8 |
| ARCH-010 conformance specification | merge into MD-001 | One sentence survives; the two-sided translation guard dies with the finished migration. | 92 lines, c=1 |
| ARCH-011 conformance contract proofs | cut | Translation proof (finished migration) + hand-written catalog pin (replaced by derived check). | 106 lines, c=1 |
| ARCH-012 module-free contracts (+150-line rule, 173-line test) | cut rule, keep direction as fallow zone | The real constraint is an import direction (contracts never import Modules), which fallow holds. The archgate rule banning Module names as string literals/identifiers guards a third Module that does not exist. | 407 lines total, c=1-2 |
| GEN-001/002/003 | merge → HADR-001..005, HCODE-002 | Sketch agrees. | GEN-001 rules 592+575 lines duplicate HADR rules |
| `.archgate/config.json`, `rules.d.ts` | cut | Root `.archgate/` owns these. | sketch §6 |

Net vs sketch: sketch keeps MD-001, MD-002, MD-003. This audit recommends **MD-001 only** (≤40 lines, no rules file). MD-002 becomes fallow zones, MD-003 has nothing left to govern.

### Design records (`docs/design-adr/`, 12)

They are product decisions (behaviour, config language, envelope), not code-structure rules. They do not duplicate the ARCH ADRs except 0002 and 0012.

| item | verdict | reason | evidence |
|---|---|---|---|
| 0001 no key-order constraint | keep | Config-language decision users can ask about. | refs=3 |
| 0002 archgate records disciplines scoped by glob | cut (git history) | Meta-decision about how this repo wrote ADRs; superseded by HADR pack. | refs=7, all from ADR/docs prose |
| 0003 response envelope + config filename | keep | User-visible contract. | refs=1 |
| 0004 compiled entry + bounded tarball | cut | npm tarball/bin decision; obsolete under the bun binary. | c=2 last=2026-09-08 |
| 0005 host-dependent glob case matching | cut | Status: superseded by 0007. | frontmatter `status: superseded` |
| 0006 module sections + module-wide defaults | keep | Config shape. | refs=0 but defines `assess` defaults |
| 0007 selector is two literal axes | keep | Config grammar; most-cited record. | refs=9 |
| 0008 claim vocabulary and extent | cut | Status: superseded by 0009. | `status: superseded` |
| 0009 retiring the whole-config type | cut (git history) | Internal typing decision, not behaviour. | refs=2 |
| 0010 module dimension in audit/assess | keep | Response shape. | 29 lines |
| 0011 claim is what a module asks of a path | merge into CONTEXT.md glossary | It is a glossary redefinition. | 33 lines |
| 0012 conformance spec folders | merge into MD-001 / cut | Duplicates ARCH-009/010 and the fixtures README. | c=6 last=2026-10-07 |

Result: 12 → 6 kept (0001, 0003, 0006, 0007, 0010 + glossary for 0011), 6 to git history.

### Tooling configs at the package root

| item | verdict | reason | evidence |
|---|---|---|---|
| `eslint.config.mjs` caps (complexity 7, 30 lines, 3 params, depth 3, 250 lines) | merge → root `.oxlintrc.json` | Same caps sketch row 14 sets. | lines 341-349 |
| eslint `check-file/filename-naming-convention` (one suffix: `.pure/.impure/.types/.test`) | merge → HMOD-002 archgate rule | init's HMOD-002 already has a rules file. Drops `eslint-plugin-check-file` and its trivy CVE suppression. | `.trivyignore` braces CVE via check-file |
| eslint `EXPORTED_TYPE_DECLARATION` (types only in `.types.ts`) | merge → HMOD-003 | Already a rules file in init. | |
| eslint `DETERMINISM` + `LOCAL_TIME_ACCESSORS` for `.pure.ts` | merge → HMOD-004 + fallow `boundaries.calls.forbidden` | Sketch row 8. The esquery selectors (computed `Math[...]`, aliasing `Date`, `Reflect.construct`) have no oxlint equivalent I could confirm; HMOD-004 regex covers the common cases. | |
| eslint `TEST_BEHAVIOUR` (no `.only/.skip`, no snapshots) | merge → HTEST-001 / oxlint `vitest/no-focused-tests` | Built-in oxlint vitest rules cover `.only`; snapshots ban stays in HTEST-001. | |
| eslint `SUITE_STRUCTURE` + local `test-body-aaa` plugin | merge → HTEST-002 | init's HTEST-002 rules file holds three-block suites and AAA markers. | eslint.config.mjs lines 166-210, 308 |
| eslint "file outside a package" Program ban | cut | fallow `coverage.requireAllFiles` (sketch row 19). | |
| `.dependency-cruiser.cjs` (11 rules) | cut | `no-circular` → fallow; `modules-never-import-modules`, `pure-imports-no-impure`, entrypoint/tests-folder rules → fallow zones; `only-the-gate-imports-a-builtin`, `gate-builtins-sit-in-platform`, `pure-imports-no-builtin` → oxlint `no-restricted-imports` override (sketch row 1). `colocated-test-lane`, `tests-through-entrypoints` become pointless once facades merge into one index. | 212 lines; c=9 last=2026-10-04 |
| `knip.json` | cut | Root knip workspaces map. | 6 lines |
| `vitest.config.ts` | cut | Root config; its excludes point at `prepare-ablation-run` assets that leave. | |
| `tsconfig.json`, `tsconfig.build.json` | merge | Per-package `tsconfig.json` extends base (sketch); build config dies with tsc→dist. | |
| `.prettierrc.json`, `.prettierignore`, `.lintstagedrc.json`, `.husky/`, `.npmrc`, `.gitattributes`, `.gitignore` | cut | Root oxfmt/husky; sketch §6 list. `.husky/commit-msg` delegates to a vendored commit skill. | |
| `.github/workflows/{ci,publish,security,smoke}.yml` | cut | CI calls `npx mh --check`; publish/smoke test the npm tarball across OSes. Root CI replaces. | 106+124+46+226 lines |
| `.trivyignore` | cut | Its one entry exists because of `eslint-plugin-check-file`. | |
| `package-lock.json`, `skills-lock.json`, `.agents/skills/` (28 vendored skills), `.claude/` | cut | Root owns installed skills. Note: sketch §6 deletion list omits `.agents/`. | `.agents` c=36 |
| `markdown-harness.config.yaml` | merge → root | Dogfood config for this package's docs; root already has one (sketch §6). Its comments cite `docs/research/…` which leaves. | 65 lines |
| `AGENTS.md` / `CLAUDE.md` (symlink) | merge → root AGENTS.md | Sketch agrees. | 87 lines |
| `CONTEXT.md` glossary | keep (move to `packages/markdown/CONTEXT.md` or root docs) | Domain glossary; the one doc that defines Module, Rule, Claim, Operator. Drop its "two decision-record systems" section once design-ADRs shrink. | 463 nonblank lines; c=31 last=2026-11-14 |
| `README.md` | shrink | 480-line npm README; becomes a command reference section. | c=18 |

### docs/

| item | verdict | reason | evidence |
|---|---|---|---|
| `docs/research/**` (12 files) | cut (git history) | One-shot research, ~12.9k lines, untouched since the 2026-09-09 move. Referenced from src comments (17 files) that are themselves cut. | each c=2 last=2026-09-09 (selector-migration c=4 last=2026-09-22) |
| `docs/okf/SPEC-v0.2.md`, `README.md` | keep | Pinned external spec the frontmatter vocabulary cites by section (e.g. `sources[].resource` §6.2). | 1,006 lines, c=1 |
| `docs/vision/product.md` | keep | Product promise; governed by `stale_after`. | c=2 |
| `docs/vision/architecture.md` | merge → sketch / MD-001 | Tenets duplicated in ARCH-008/012 and design-ADRs. | 223 lines, c=8 |
| `docs/agents/verification.md` | cut | 323 lines of npm/dist "traps" (trap 9: build before conformance). Binary + root verify make most moot. | c=7 last=2026-09-21; 10 src refs |
| `docs/agents/release.md` | cut | npm release. | c=8 |
| `docs/agents/grilling-format.md`, `grilling-voice.md` | cut / extract to skills | Skill content, not markdown-specific. | 357 lines |
| `docs/agents/{issue-tracker,triage-labels,wayfinder-branches,domain}.md` | merge → root agent docs | Repo-process docs; domain.md overlaps CONTEXT.md. | 230 lines total |

### Comments (6,214 comment lines in prod src, 55% of 11,267 nonblank)

HCODE-003 bans every prose comment, JSDoc included, outside `jsdocGlobs` (meant for a library's public API, which the binary does not have). So literally all 6.2k are rejected. Measured breakdown and a 24-block random sample (seed 7, of 1,275 blocks):

- 675 one-line `/** … */` and 272 `@param/@returns` lines (≈15%, measured): mostly restate the name or signature ("Raw operands carried by path-scoped commands"). Codemod-deletable with zero behaviour risk.
- 496 lines in 37 files are ≥8-line file headers (≈8%, measured): narrative tours that cite their own ADR and enforcer ("ARCH-008 §2.2 holds the placement — `gate-builtins-sit-in-platform` in .dependency-cruiser.cjs fires…"). Becomes wrong the moment depcruise goes.
- 90 lines point at ADR §/issue numbers (measured).
- Remaining ≈4.7k: sample says about half is design rationale or history (why the section arrives opaque, rejected alternatives, "used to") that already lives in design-ADRs or commits, sometimes duplicated verbatim across files (the "loader owns the four faults" paragraph in both `frontmatter-harness/validate-config.ts` and `lib/validate/section-faults.pure.ts`). The other half states real invariants ("nothing here throws", "the one code addressed to the Operator") that need a home in a test name or type.
- Estimate (guess from sample): ~60% narrative/noise HCODE-003 would reject outright and nothing would miss; ~40% carries an invariant to relocate before deletion.

Recommendation: do not ship the open-ended `jsdocGlobs: packages/markdown/src/**` exemption. Strip the measured 15% + file headers by codemod in U1 (parity + conformance prove no behaviour moved), and bound the exemption to the residual with an HCODE-006 `debt:` record.

### Conformance: keep, shrink, or cut

What it proves that vitest + parity do not: parity runs 12 invocations (check, check --frontmatter, check --body, query README.md) on 3 live repos against an mh checkout at `~/Developer/markdown-harness`. It runs no `audit`, no `assess`, no rejected config, no fault ordering, and it compares against moving corpora and an external checkout, so it is a migration gate that must retire the first time behaviour changes on purpose. Unit tests run in-process on pure functions. The conformance fixtures are the only frozen, spec-derived statement of CLI-boundary output for every config key and every `CONFIG_*` code.

Size: conformance executable code ≈ 890 (runner) + 2,406 (tier tests) + ~850 (ARCH-002 rules/tests) ≈ **4.1k lines vs 4.2k lines of product code**, plus 442 lines of ADR prose and 17.8k fixture lines. It touched 77 of 301 commits.

- Strongest keep argument: the fixtures were written from the spec, never from the code, and they are the only test that judges the binary the way a user meets it. The bun port is exactly the "reimplementation judged at the boundary" they were built for.
- Strongest cut argument: ~4k lines of meta-machinery (tier records, enrolment, marker reconciliation, a second CLI, a translation guard for a finished migration, four ADRs, a 1k-line archgate rule) police one fixture directory for a single-maintainer tool. It forced a test-only export (`cli/assessment.ts`) and a spawn helper into the product gate, and its runner spawns `process.execPath dist/…`, which breaks under the binary anyway.

Verdict: **shrink.** Keep every fixture folder (minus the two translation JSONs). Replace `src/packages/conformance/` with one data-driven vitest file (~150 lines): for each folder holding a config, run `hancrafted markdown <cmd>` and compare stdout, stderr and exit to each `expected-*.json`; plus the fault-code coverage assertion. Drop markers in favour of `expected-query.json`. Governance: one ≤40-line MD-001.

### Biggest cuts

1. Conformance machinery: ~4k lines of runner/tier/marker code + ARCH-002 rules (1k) + ARCH-009/011 → one ~150-line golden test; fixtures stay.
2. Comments: ~6.2k lines, 55% of prod src; strip the measured 15% + headers by codemod now, bound the rest as debt.
3. ADRs: 15 package ADRs → H* packs + one MD-001 (sketch planned three MD-*).
4. design-adr 12 → 6; superseded (0005, 0008), npm (0004), meta (0002, 0009), duplicate (0012) go to git history.
5. docs/research ~12.9k lines and docs/agents release/verification/grilling → git history.
6. skills: prepare-ablation-run, release, setup-local-e2e-repo, init.mjs, migrate.mjs, query-hook.mjs cut; assess-hook becomes `hancrafted markdown assess --hook`; SKILL.md + assets extract to hancrafted/skills.
7. depcruise (11 rules) and eslint custom selectors → fallow zones, oxlint, and existing HMOD/HTEST rules; `eslint-plugin-check-file` and its CVE suppression go.
8. Product code shaped by tests or npm: `runHostEntry`/`run-entry.ts`, `cli/assessment.ts`, `node-support.pure.ts`, ~11 re-export facades.

## Package: packages/eval (skills repo import)

Goal: decide what of `packages/eval` earns a place in the `hancrafted` monorepo before U1. Only the eval harness moves. Skill content stays in hancrafted/skills. User-visible behavior keeps parity.

Read-only audit. Evidence commands ran from `~/Developer/cli`. "commits" = `git log --oneline --follow -- <path> | wc -l`. Run evidence comes from the live skills checkout at `~/Developer/skills` (results are git-ignored) and `~/.phoenix`.

Context that shapes every verdict:
- The whole harness is 3 days old: every file's commits fall between 2026-12-08 and 2026-12-10 (28 commits on `evals/`). Commit counts say nothing about stability here. Callers and real runs carry the verdicts.
- Real runs on disk: 6 result folders in the skills checkout, 2026-12-10 to 2026-12-11. The last one (12-11) has claude 3 rows and copilot 3 rows. The fake-cli eval ran once (12-10, empty folder).
- None of the eval ADRs' `files:` globs cover `evals/harness/**`. The harness was governed only by eslint and depcruise.
- Harness size: 1,622 source lines plus 1,928 test lines.

### Harness modules (`evals/harness`)

| item | verdict | reason | evidence |
|---|---|---|---|
| `promptfoo/cli.ts` (run entry) | keep (reshape) | It is `npm run evals`: resolves the ref to a SHA, spawns promptfoo, writes report.md. Becomes `eval <skill>` on ports. Drop its `storeTraces` call (see trace store). | 5 commits, last 12-10. Only entry for `npm run evals`. Without it nothing runs. |
| `promptfoo/provider.ts` | keep (reshape) | Every skill config names it as provider. Becomes `eval provider` behind the shim. Drop the `FACTORIES` table once `fake` goes (two agents, so a plain record still fits). | 5 commits. Referenced 3x from `evals/skills/*/promptfooconfig.yaml`. |
| `promptfoo/judge-provider.ts` + `judge-args.pure.ts` | keep | The `llm-rubric` provider for refine. Tool-less `claude -p` in an empty folder. | 1 commit each. Used by `evals/skills/refine/promptfooconfig.yaml:39`. |
| `promptfoo/cli-args.pure.ts`, `agent-choice.pure.ts` | keep | User-visible argv (`--ref`, `--regrade`, passthrough) and the `EVALS_LIVE` / `EVALS_<AGENT>_BIN` guard. Remove `fake` from `AGENTS`. | 3 and 2 commits. Guard is the only thing that stops a paid run by accident. |
| `promptfoo/spans.pure.ts` | keep | Parses the `traces` key out of `promptfoo.json`. After the trace-store cut it is the only trace reader, feeding the Phoenix export directly. | 1 commit. Called by `cli.ts:storeTraces`. |
| `report.pure.ts` | keep | pass@3 / pass^3 table, printed and written as `report.md`. User-visible. | 1 commit. `report.md` exists in every non-empty run folder on disk. |
| `regrade/replay.pure.ts` | keep | `--regrade` is documented user behavior and costs nothing to run. | 2 commits. Called by `cli.ts` and `provider.ts`. |
| `metadata.pure.ts` | keep, split | `runMetadata`, `changedFiles`, `runFailure`, `fixtureFolder` are core. `GraderContext` / `RunMetadata` / `ToolCall` types move to the public kit (below). | 4 commits. Imported type-only by 3 graders and 1 grader test in `evals/skills`. |
| `guards.pure.ts` (`isRecord`, 2 lines) | keep internal, drop from kit | A 2-line guard. The one grader that imports it (`refine/.../workflow-dispatch-names-model.ts:1`) can inline it, so the kit stays types-only. | 2 commits. 1 external caller. |
| `proof.pure.ts` | extract (hancrafted/skills) | The harness never calls it. Its only callers are skills-repo tests that check case layout. It is the skills repo's eval-authoring contract, not harness code. | 1 commit. Callers: `evals/skills/layout.test.ts:5`, `refine/graders/llm-judge/{judge.live,llm-judge-graders}.test.ts`. 0 harness callers. |
| `ports.ts` (`Agent`, `AgentRequest`, `AgentResult`, `ToolCall`) | merge into `cli-agent` | One implementation (`createCliAgent`). The real extension point is `CliSpec`. Decision record 0003 justifies the port by a deferred Phoenix Experiments runner (#166), which is speculative. Keep the result type, drop the interface layer. | 4 commits. `Agent` implemented only in `cli-agent.ts:createCliAgent`. |
| `cli-agent.ts` | keep (reshape on ports) | Builds the workspace, spawns the CLI, diffs files. `randomUUID` and `readdirSync` become `machine.randomId` and `fs.list`. | 8 commits, the most-changed file. Every live run goes through it. |
| `workspace.ts` | keep (reshape on ports) | git-archive install from a pinned SHA is the core isolation guarantee (`--ref`). | 3 commits. Covered by `workspace.slow.test.ts` (226 lines). |
| `process.ts` | merge into host `Proc` | Group kill with SIGTERM then SIGKILL is generic. The sketch's `Proc.run` already specifies it. | 3 commits. Callers: `cli-agent.ts`, `judge-provider.ts`. |
| `git-environment.ts` + `strip-git-env.setup.ts` | cut | Replaced by host `Machine.baseEnvironment()`. The setup file is a vitest hook for this repo's config. | 2 commits each, 9 lines. |
| `trace-store.ts` (`TraceStore`, `Span`) + `traces/file-trace-store.ts` | cut (keep `Span` type in spans) | `traces.json` is a second copy of the `traces` key promptfoo already writes into `promptfoo.json` (`cli.ts:storeTraces` reads promptfoo.json and rewrites it). One implementation, no second consumer. The export can call `spansFromOutput(promptfoo.json)` directly. The copy also doubles the PII on disk (prompts, emails). | 2+1 commits, 67 lines plus a 119-line slow test. Each run folder on disk holds both `promptfoo.json` and `traces.json`. |
| `traces/export-environment.pure.ts` | keep | Sets the OTLP endpoint and run tag for the CLIs. Tracing is on in every skill config. | 1 commit. Referenced 2x from skill configs (port 4318 at the audit; since U5d each run picks its own port and writes it into its config copy). |
| `adapters/claude.ts` + `claude-stream.pure.ts` | keep | The main agent. Carried the SessionStart delay debt (#193) until U5g. | 10 and 4 commits. 3 of 3 rows in every live run. |
| `adapters/copilot.ts` | keep | Has real users: the 12-11 refine run has 3 copilot rows, and refine's config lists it. 42 lines. | 8 commits. `~/Developer/skills/evals/skills/refine/results/2026-12-11T09-33-56Z-c1c075e6`. |
| `adapters/fake.ts` | cut (merge into claude + stand-in) | Duplicates the existing `EVALS_CLAUDE_BIN` stand-in path. `fake-cli.sh` is executable (mode 100755), speaks Claude's stream-json and ignores every flag but `-p`, so `agent: claude` plus `EVALS_CLAUDE_BIN=fake-cli.sh` behaves the same and lifts the live guard the same way. `judge-provider.slow.test.ts:23` already uses that pattern. | 3 commits, 25 lines. Users: `evals/skills/fake-cli` (1 run, 12-10) and 5 harness tests. |
| `adapters/fake-cli.sh` | keep as test fixture | It is how the slow tests drive a full run without a subscription. It moves from adapter to test fixture. | 2 commits. Used by `fake.slow.test.ts`, `run.slow.test.ts`, `export.live.test.ts`. |
| `phoenix/export.ts`, `replay.ts`, `export-args.pure.ts`, `loopback.pure.ts` | keep (shrunk) | Used, lightly: `~/.phoenix/phoenix.db` is 12 MB, the server was started by `phoenix.sh` on 12-11 and is still running (pid 30692), and the current log shows 1 OTLP import (`POST /v1/traces`) plus UI traffic (~290 graphql POSTs). Parity keeps `evals:export`. Rewire it to read `promptfoo.json` (see the trace-store cut). Keeps the 2 `@opentelemetry/*` deps for protobuf. | 1 commit each, 230 lines in the folder. Last real use 12-11. |
| `phoenix/phoenix.sh` | extract (docs) or keep as asset | A uvx start/stop wrapper. It is not a TS module and does not belong in the binary. Ship it as an embedded asset only if `eval phoenix start` must be a command. Otherwise document the `uvx arize-phoenix==22.2.0 serve` line. | 3 commits. Its pid file is in use (`~/.phoenix/phoenix.pid`). |
| `graders/code/last-line-contains.ts` | extract (hancrafted/skills) | A shared grader with one caller, which is skill content. The skills repo can hold shared graders under its own `evals/`. | 2 commits. One caller: `refine/cases/calibration.json`. |
| `graders/human/viewer-rating.md` | extract (hancrafted/skills docs) | Authoring instructions for rating in promptfoo's viewer. It is a doc, not code. | 2 commits. Referenced from `evals/README.md`. |
| `boundaries.slow.test.ts` | cut | Tests the depcruise rules, which are cut. | 77 lines. |

### The public kit graders need

Graders import harness source by relative path: `../../../../harness/metadata.pure.ts` (type-only `GraderContext`, 3 files) and `../../../../harness/guards.pure.ts` (`isRecord`, 1 file). Measured: no grader imports a runtime value except `isRecord`.

Minimal kit: one types-only file declaring `ToolCall`, `RunMetadata` and `GraderContext`, about 20 lines. Inline `isRecord` in the one grader that uses it. `proof.pure.ts` moves to the skills repo with `layout.test.ts`. A type-only import is erased at load. If promptfoo's TS loader erases `import type` the way node's type stripping does (inferred, not verified), the kit needs no runtime materialization at all. Ship it as a `.d.ts` the skills repo references, or have `eval` write that one file. This challenges sketch §5 "kit materialized into `<repo>/evals/.hancrafted/kit/` on each run": with types only, a per-run materialize step has nothing to run.

### The second eval runner (`skills/to-review/evals`)

| item | verdict | reason | evidence |
|---|---|---|---|
| `skills/to-review/evals/**` (run.ts, sweep.ts, regrade.ts, 27 runner modules, 3 frozen cases, judge prompts) | extract: stays in hancrafted/skills, not merged now | It is skill content. Its mechanical graders run to-review's own `scripts/checks/`. Its viewer is the skill-creator plugin, and its judges need Playwright, Python and an optional gemini CLI. At 4,463 lines it is 2.7x the promptfoo harness. Merging means porting arms, Playwright views, pairwise reference grading and isolation auditing into the harness for a runner nobody has run since it was frozen. Decision record 0003 line 51 already says "moving it stays separate work". | 1 to 4 commits per file, last 2026-11-17. No `evals/workspace/` in the live checkout, so no saved runs. Its README's open item: re-run all three cases, paid runs need approval. Only the vitest slow-config trigger references it. |

Recommendation: leave it in hancrafted/skills untouched. When someone approves a re-run, port one case to promptfoo first. The arms are two providers (with and without `skill`), the Playwright views become a code grader, and the judge becomes `llm-rubric`. Keep the port only if it reproduces the frozen baseline. If nobody approves a re-run within a release, cut it there.

### Tools (`tools/`)

| item | verdict | reason | evidence |
|---|---|---|---|
| `tools/verify/*` (verify.pure, run-command, change-kind) | cut | `init/src/verify` already has `plans.ts`, `change-kind.ts` (same `docsOnly` over `**/*.md`), a scheduler, budget and preflight. Nothing here is new except the closed stdin for archgate (`run-command.ts`). `hancrafted verify` must keep that one quirk: init's `command.ts:83` reads stdin itself. Carry it over as a test, not as code. | 1 to 4 commits, last 12-08. Callers: `package.json` `verify*`, `.husky/pre-commit`, `.husky/pre-push`, `ci.yml:36,74`. Those are all replaced by root hooks. |
| `tools/test-budget/over-budget*` | cut (merge into verify) | Duplicate: `init/src/verify/budget.ts` exports the same `overBudget(report, budget, root)`. | 2 commits. Called only by `nightly.yml:62`. |
| `tools/test-budget/file-issue.sh` | extract (skills CI) or root nightly | CI glue that files a GitHub issue. Keep it only if the root nightly wants the same behavior. | 1 commit. Called by `nightly.yml:43,65`. |
| `tools/references/*` (refs, git-cache, references.pure) | extract (hancrafted/skills) | It serves `docs/agents/reference-repos.md` and the skills repo's pre-push check. It has nothing to do with eval. | 2 to 3 commits, last 11-20. Callers: `npm run refs`, `.husky/pre-push`, `reference-repos.md:21,26`. |
| `tools/lint/unit-suffixes.ts` | cut | Already covered by the archgate rule `HCODE-005 [unit-suffix-in-full]` (`init/assets/core-bundle/adrs/HCODE-005-naming.rules.ts:73`, same denylist plus `Secs`/`Mins`). | 1 commit. Only caller: `eslint.config.mjs:5`. |

### ADRs (`.archgate/adrs`)

None of these globs cover `evals/harness/**`. Removing all of them changes no gate on the moving code.

| item | verdict | reason | evidence |
|---|---|---|---|
| ARCH-001 dependency admission bar | cut (→ HDEP-001/002) | Same content as the shipped pack. | 1 + 2 commits. `files: package.json`. |
| ARCH-003 testing | cut (→ HTEST-001/002) | The browser-grader clause is skill content and stays in skills. | 1 + 2 commits. `files: {skills/*/scripts,tools}/**/*.test.ts`, no eval path. |
| GEN-001 ADR contract (592-line rules) | cut (→ HADR-001..004) | The pack's HADR set replaces it. | 2 + 2 commits. |
| GEN-002 ADR symlink | cut (→ HADR-005) | Duplicate. | 1 + 2 commits. |
| GEN-004 escalated tech debt | merge (→ HCODE-006) | Its one idea, debt markers, survives. Its URL form (`// tech-debt: https://github.com/.../193` in `claude.ts`) conflicts with HCODE-004, so the sketch rewrites it. | 2 + 2 commits. `claude.ts` carries 2 such markers. |
| GEN-006 comments (537-line rules) | cut (→ HCODE-003) | Duplicate. | 6 + 4 commits, the most churned ADR. |
| GEN-007 naming (no rules) | cut (→ HCODE-005) | HCODE-005 has rules. This one has none. | 1 commit. |
| SKL-001/002/003 | extract (hancrafted/skills) | They govern `skills/*/SKILL.md` only. | 7, 8 and 5 commits, last 12-08. These are the live ADRs in this set. |
| `.archgate/config.json`, `rules.d.ts` | cut | Root `.archgate/` replaces them. config.json declares only the `SKL` domain anyway. | 2 and 1 commits. |

### Tooling config at the package root

| item | verdict | reason | evidence |
|---|---|---|---|
| `eslint.config.mjs` | cut (→ root `.oxlintrc.json`) | Caps (complexity 7, 30 lines, 3 params, depth 3, 250 lines) survive as sketch §4 #14. See the rule rows below. | Only lint config. Its caps are why `README` says "split a grader". |
| eslint `pure-no-node-io` (also depcruise `pure-no-node-io`) | merge (→ oxlint `no-restricted-imports` override on `**/*.pure.ts`, plus fallow `calls.forbidden`) | Survives. It is the same rule twice today, eslint and depcruise. | `eslint.config.mjs` and `.dependency-cruiser.cjs` both define it. |
| eslint `no-restricted-syntax` unit suffixes | cut | HCODE-005 archgate rule covers it. | See tools/lint. |
| eslint `no-cross-skill-scripts` + depcruise `no-cross-skill-scripts` | extract (hancrafted/skills) | Governs `skills/*/scripts`, which the monorepo does not hold. Also defined twice. | Both files. |
| depcruise `module-folder-through-index` | extract (hancrafted/skills) | Governs `skills/drive/scripts` only. | `.dependency-cruiser.cjs`. |
| depcruise `evals-harness-imports-no-skill` | cut | Moot: once skill evals live in another repo, the harness cannot import them. | Rule guards `evals/harness → evals/skills`. |
| depcruise `evals-harness-core-imports-no-adapter` | cut (sketch #16 wants it as fallow zones; challenge it) | It protects the `Agent`/`TraceStore` seam, which exists for the deferred #166 runner. After the `ports.ts` and trace-store cuts, the core is `cli-agent` + `workspace` + pure files. Generic pure/impure zones already cover it. Keep one zone only if `adapters/` grows a third real CLI. | `boundaries.slow.test.ts` is its only exercise. |
| depcruise `evals-no-cross-skill` | extract (hancrafted/skills) | It is about skill folders. | Rule targets `evals/skills/*`. |
| depcruise `no-unresolved` | cut | tsgo resolution errors cover it. | — |
| `.dependency-cruiser.cjs` (file) + `dependency-cruiser` dep | cut | Every rule above is cut, extracted or merged into fallow/oxlint. | `lint:boundaries` script only. |
| `knip.json` | cut (→ root knip `workspaces` + fallow `unused-files`) | Its entries list skills paths. Only `provider.ts` and the grader globs matter for eval. | Sketch §4 #15. |
| `.prettierrc.json`, `.prettierignore`, `prettier` + organize-imports plugin | cut (→ oxfmt) | Root formatter. | — |
| `.lintstagedrc.json`, `lint-staged` dep | cut | `verify commit` replaces it. | Called by `COMMIT_PLAN` only. |
| `vitest.config.ts`, `vitest.slow.config.mts` | cut (→ root/package vitest via verify) | The fast config only sets the git-env setup file. The slow config's 30 triggers are mostly skills paths. The eval package needs `evals/**` triggers only. | Slow config lines 9–31. |
| `tsconfig.json` | cut (→ composite package tsconfig) | Includes skills, tools, tests and `.archgate`, none of which move. | — |
| `.husky/*`, `.github/workflows/*` (ci, nightly, security) | cut (→ root) | Root hooks and CI per sketch §6. `commit-msg` runs `drive guard`, which is skill content: extract. | `pre-commit` line 1 runs `drive.ts guard`. |
| `package.json` scripts | cut, except 3 user-visible ones | `evals`, `evals:view`, `evals:export` become `eval`, `eval view`, `eval export`. `evals:view` (`PROMPTFOO_CONFIG_DIR=… promptfoo view`) is user-visible and the sketch's command table does not list it. Add it or note the parity gap. | `package.json:13-15`. |
| `package-lock.json`, `skills-lock.json`, `.npmrc`, `.gitattributes`, `LICENSE`, `README.md`, `AGENTS.md`/`CLAUDE.md`, `GLOSSARY-MAP.md`, `.agents/`, `.claude/`, `docs/`, `skills/`, `tests/` | cut from monorepo (stay in hancrafted/skills) | Repo-level or skill content. Root lockfile and root AGENTS.md replace the first ones. `evals/README.md`'s "Add a skill" section is the one doc the eval package should carry, rewritten for `hancrafted eval`. | Sketch §6 line 144 agrees. |

### Biggest cuts

1. Everything outside `evals/harness` except 3 npm scripts' behavior: about 90% of the imported tree, including `tools/verify` and `tools/test-budget`, which duplicate init's verify (`budget.ts` has the same `overBudget`).
2. `TraceStore` + `file-trace-store` + `traces.json`: a second copy of data already inside `promptfoo.json`. Point the Phoenix export at `promptfoo.json`. That drops one port, 67 lines plus a 119-line test, and a PII duplicate.
3. `adapters/fake.ts`: the existing `EVALS_CLAUDE_BIN` stand-in already does its job. `fake-cli.sh` becomes a test fixture.
4. `ports.ts` `Agent` interface and the core/adapter depcruise zone: they guard a seam for the deferred #166 runner. `CliSpec` is the real extension point.
5. The kit shrinks to one types-only file. `proof.pure.ts` and `last-line-contains` move to hancrafted/skills. The per-run kit materialization in sketch §5 is probably unnecessary (inferred).
6. All 10 eval ADRs: none cover `evals/harness/**`. 7 map onto the H* pack, and SKL-001..003 go to skills.
7. eslint, depcruise, prettier and lint-staged go. Of the custom rules, only `pure-no-node-io` and the size caps survive, as oxlint/fallow. Unit suffixes are already HCODE-005.
8. The to-review runner (4.4k lines) stays in hancrafted/skills, unmerged. Port one case only after a paid re-run is approved.
