# Integrations

The ids `--integrations=` and the `integrations` key of `harness.config.json` take (C08, C09). Start from all of them and strike each whose "Leave it out when" holds. Every id you leave out gets one reason in the commit body. With a toolchain already in the repo, always pass the list: `init --yes` with no list wants every integration and conflicts on each of their files (K70).

| Id | Writes | Leave it out when | Sources |
| -- | ------ | ----------------- | ------- |
| `archgate` | the harness ADR packs in the reserved `HADR`, `HCODE`, `HDEP`, `HTEST` domains under `.archgate/`; `HMOD` only with `adrPacks: ["hmod"]` | the repo will not take ADR governance. A `.archgate/` of the project's own stays and its own ADRs keep their domains. Choose `hmod` only for a `packages/` or `src/packages/` module layout | C01, C12 |
| `oxlint` | `.oxlintrc.json` with the clean-code rules of `oxlintRules` | the repo keeps ESLint (`note: ESLint config ... stays as it is`) | K65, C18 |
| `oxfmt` | `.oxfmtrc.json` | the repo keeps Prettier | K65 |
| `vitest` | `vitest.config.ts`, the lane configs `vitest.slow.config.ts`, `vitest.build.config.ts` and `vitest.live.config.ts`, `vitest.timeout-scale.ts`, `vitest.setup.ts`, `vitest.live.setup.ts`, and the `test`, `test:watch` and `test:live` scripts | the repo keeps another runner and its `test` script | K18, C24 |
| `knip` | `knip.json` and the `knip` script | the repo has a `knip.json` it keeps; then `--keep=knip.json` instead | K17 |
| `fallow` | `.fallowrc.json` from `zoneGlobs`; with `hmod`, `harness-hmod.rulepack.json` and `.fallowrc.classifiers.json` | a kept `.fallowrc.json` names neither `./harness-hmod.rulepack.json` in `rulePacks` nor `--config .fallowrc.classifiers.json` in its `boundaries` script: the two files would be dead | K61, C14 |
| `mutation` | the `test:mutation` script, `fallow-type-aware`, `vite` with no version, `vitest.mutation.config.ts` | never for the version alone: pin `vite` at `~<locked version>` before the run so the lockfile does not move | K62, C01 |
| `markdown-harness` | `markdown-harness.config.yaml` (written once) and the `check:docs` script, which runs `hancrafted markdown check`; with `archgate` it also checks `.archgate`, with `eval` it adds `markdown check --each skills`, and with `skills` the learnings store | the repo checks its docs otherwise. With `eval`, a `skills/<name>` with no config of its own stays ungoverned and a skill config that governs no file fails `--each` | K44, K68, C23 |
| `agent-docs` | `docs/agents/*`, a block in `AGENTS.md`, `CLAUDE.md`, `CODING_STANDARDS.md`, tracker labels through `gh` | the written docs contradict the repo's own `AGENTS.md`. With a GitHub remote the next update with an authenticated `gh` creates labels, a public write on a public repo: a human gate | K60, K15 |
| `verify` | the `verify*` scripts | the repo keeps its own `verify` scripts: keep `package.json` or rename them | K70, K18 |
| `claude-settings` | `.claude/settings.json` keys: the archgate agent and plugin, an allowlist, a `.env` read deny | the repo's settings differ in a key init would set and the project owns it | C01, K18 |
| `husky` | hook blocks in `.husky/`; with `verify` they call `hancrafted verify commit\|push --from-hook`, without it pre-commit runs lint-staged. `lint-staged` and `.lintstagedrc.json` ship only with `oxlint` or `oxfmt`; `update` deletes the empty `.lintstagedrc.json` an older binary wrote, and knip flags `lint-staged` until `npm uninstall lint-staged` | the repo's hook lines run verify themselves: leave `husky` out and set `"huskyHooks": []`, or the commit runs lint-staged twice and knip flags husky. A repo-local `core.hooksPath` is a conflict. In a folder below the repository root, `prepare` is `cd .. && husky <folder>/.husky` and each hook block starts with a `cd` into the folder; one husky per repository | K59, K58, K74, K75, C15, C27 |
| `skills` | `skills-lock.json` restored into `.agents/skills`, `yaml`, `.worktrees/` and `/.scratch/` in `.gitignore`, `docs/drive/*`, `.husky/commit-msg`, `git config core.commentChar ;` | the repo pins its own skill commits: keep it in and `--keep=skills-lock.json`. Needs network access and `sh` | K69, C01, C16 |
| `github-ci` | `.github/workflows/ci.yml` (static, unit, build, gate) | the repo has its own CI: keep it in and `--keep=.github/workflows/ci.yml`. A repo that builds hancrafted itself sets `ciBinary` | K70, K63 |
| `nightly` | `.github/workflows/nightly.yml`, which files a `needs-triage` issue on failure | the repo wants no scheduled run. Older repos get it migrated from `github-ci`; drop it from `integrations` to retire the workflow on purpose | K10, C01 |
| `trivy` | `.github/workflows/security.yml` | the repo scans otherwise | C01 |
| `dependabot` | weekly pull requests that bump the GitHub Actions pins | the repo has its own dependabot config | C07 |
| `eval` | `promptfoo`, the `eval` script, the grader kit in `evals/harness/` (tool-owned), an `example` skill and suite | the repo has no skills to evaluate. The kit is replaced on every update, so keep no hand edits there | C01, C19, K01 |
| `eval-manual` | `.github/workflows/eval.yml`, started only by hand, reading `ANTHROPIC_API_KEY` and `COPILOT_GITHUB_TOKEN` from a GitHub environment named `evals` | the repo has no secrets or will not run paid evals. Creating the secrets and restricting the environment to `main` is a human gate | C19 |

## Choices that need the repo's facts

- **ESLint and Prettier stay.** `--integrations=` without `oxlint` and `oxfmt`; init prints a note and leaves them (K65). Removing them is the `harness-update` skill (C20).
- **The skills repo shape** (own CI, own scripts, pinned skills): `--integrations=markdown-harness,verify,skills,github-ci,nightly,trivy` with `--keep=skills-lock.json,.github/workflows/ci.yml,.github/workflows/nightly.yml,package.json` ended with 12 changes, 0 effects and 0 conflicts (K65, K70).
- **A repo adopting by hand.** Declare the whole list: a declared `integrations` replaces what the adopt inferred, and a keep path of an undeclared integration is exit 2 (K56).
