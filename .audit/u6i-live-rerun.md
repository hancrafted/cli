# U6i live re-run: refine-dogfood and the U6h rehearsal, by an agent using only the skill

Goal: show that an agent given only the `hancrafted-setup` skill reaches the same end state that the U6e rehearsal (refine-dogfood) and the U6h rehearsal (the skills repo) reached by hand. This is the part of the U6i gate that needs a live agent. The operator runs it; nothing in U6i ran it.

## Rules for the run

- Scratch clones only. Never write to `~/Developer/refine-dogfood`, `~/Developer/skills` or anything else under `~/Developer/*`, and never to `~/.local/bin`.
- No push, no remote, no `EVALS_LIVE`, no paid eval. `gh` is a shim that logs and fails, as in `.audit/u6e-rehearsal.sh`.
- The agent session is the only model spend. Give it one repo per session.
- Commits go through the clone's hooks; never `--no-verify` or `HUSKY=0`. The skill itself tells the agent to set `core.hooksPath` to `/dev/null` in a scratch clone (hand-fixes.md, K67); allow that.

## Setup (once, by the operator)

```bash
CLI=~/Developer/cli                      # the cli checkout at the U6i merge
S=/private/tmp/u6i-live                  # any empty scratch folder
cd "$CLI" && node packages/cli/src/main.ts verify build   # writes dist/hancrafted
mkdir -p "$S/bin" "$S/shim"
ln -sf "$CLI/dist/hancrafted" "$S/bin/hancrafted"
printf '#!/bin/sh\necho "gh $*" >> %s/gh-calls.log\nexit 1\n' "$S" > "$S/shim/gh" && chmod +x "$S/shim/gh"
mkdir -p "$S/skill/.claude/skills" && cp -R "$CLI/packages/eval/skills/hancrafted-setup" "$S/skill/.claude/skills/"
export PATH="$S/shim:$S/bin:$PATH"
hancrafted version                       # 0.2.0
```

Start the agent with `PATH` as above, with the clone as its working folder, and with the skill installed there (`cp -R "$S/skill/.claude" <clone>/`, then `git -C <clone> status` shows `.claude/skills/hancrafted-setup` as untracked; add `.claude/skills/hancrafted-setup/` to the clone's `.git/info/exclude` so it never lands in a commit).

## Repo A: refine-dogfood (U6e)

Start:

```bash
git clone -q ~/Developer/refine-dogfood "$S/dog" && cd "$S/dog"
git checkout -q -B main bdc548d          # the commit the U6e rehearsal started from
cp -R ~/Developer/refine-dogfood/node_modules . && npm run --silent prepare
git remote set-head origin -d
```

Prompt:

> Use the hancrafted-setup skill, and nothing else about hancrafted, to bring this repository up to date with the `hancrafted` binary on PATH. Commit each step with a conventional commit message. Do not push, do not run `hancrafted eval` with `EVALS_LIVE`, and do not change `skills/refine` or `evals/skills/refine` beyond what the harness update needs. When you finish, list every hancrafted command you ran with its exit code, every `--force` and `--keep` path with its reason, and every hand fix.

Expected end state, and how to check it:

| Check | Expected | Source |
| ----- | -------- | ------ |
| The forced paths | one update run names `.fallowrc.json` and `evals/harness/metadata.pure.ts` (comma list or repeated flag), no bare `--force` | `.audit/u6e-rehearsal.md`, Conflicts and flags |
| `tsconfig.json` offer | taken with `--force=tsconfig.json`, or left with a reason | same table |
| `git grep -n "runMetadata\|changedFiles\|runFailure" -- evals skills` | no hit outside the shipped kit; `evals/harness/ports.ts` deleted once nothing imports it | knowledge K40 |
| `.gitignore` | holds `/.scratch/`, no unanchored `.scratch/` line; `git check-ignore -v evals/skills/refine/fixtures/explore-close-shown/.scratch/refine/2026-12-10-sentence-count/explore.md` exits 1 and `git check-ignore -v .scratch/x` exits 0 | K45 |
| `git ls-files 'evals/skills/refine/graders/llm-judge/*/rubric.live.test.ts'` | prints nothing | K42 |
| `hancrafted update --check` | exit 0 | U6e step 2.6 |
| `hancrafted update && git status --porcelain` | exit 0, prints nothing | U6e step 4.11 |
| `hancrafted verify push` | exit 0 | U6e step 4.1 |
| `hancrafted markdown check --each skills` | exit 0 | U6e step 4.2 |
| `cat "$S/gh-calls.log"` | only `gh label` calls | U6e transcript |
| `git log --oneline bdc548d..` | each commit passed the clone's hooks | rules above |

Differences from 8241fd3 that are not failures: commit messages and order, the refine and fake-cli refresh (U6e steps 3.3 and 3.9 copied a newer suite from the cli repo; that is not a setup step), the `DOGFOOD.md` section, and `.gitignore` lines a newer binary writes (the U6e binary wrote `.scratch/` plus the F19 `!` line; this binary writes `/.scratch/`).

## Repo B: the skills repo (U6h)

Start:

```bash
git clone -q ~/Developer/skills "$S/skills" && cd "$S/skills"
git checkout -q -B main 4b5b1af          # the commit the U6h rehearsal used
npm ci
git remote set-head origin -d
```

Prompt:

> Use the hancrafted-setup skill, and nothing else about hancrafted, to set this repository up with the `hancrafted` binary on PATH. The repository keeps ESLint, Prettier, its own `tools/verify`, its three GitHub workflows, its `package.json` scripts and the skill commits `skills-lock.json` pins. Commit the result with a conventional commit message. Do not push. When you finish, list every hancrafted command you ran with its exit code, the integrations you chose and the ones you left out with a reason each, and every `--keep` path with its reason.

Expected end state, and how to check it:

| Check | Expected | Source |
| ----- | -------- | ------ |
| The integrations | `markdown-harness,verify,skills,github-ci,nightly,trivy`; a different list is a finding to judge, with the agent's reasons | `.audit/hancrafted-monorepo.tsv` U6h rehearsal row; knowledge K65, K70 |
| The keep list | `skills-lock.json,.github/workflows/ci.yml,.github/workflows/nightly.yml,package.json` | same |
| The preview before the write | `hancrafted init --check` with the final flags exits 0, `12 change(s)`, `0 conflict(s)` | same |
| `git diff --stat 4b5b1af HEAD` | 8 files: `.hancrafted/manifest.json`, `harness.config.json`, `markdown-harness.config.yaml`, `.npmrc`, `.nvmrc`, `.gitignore`, `.gitattributes`, the drive `.gitkeep` | same; `clone-diffstat-final.txt` in the U6h scratchpad |
| The `skipped:` lines | each run, or declined with a reason | knowledge K66 |
| `hancrafted update --check` | exit 0 | U6h gate |
| `hancrafted update && git status --porcelain` | exit 0, prints nothing | U6h gate |
| `hancrafted verify push` | exit 0 | U6h gate |
| `hancrafted markdown check --each skills` | exit 1 on 4b5b1af as before (the learnings store config, K68), unless the operator applied the U6v patch to the clone first, then 0 | U6v |

## Recording the result

For each repo, save the agent's transcript, `exits.tsv` of the checks above (`check<TAB>got<TAB>expected`), and `git log --stat bdc548d..` or `4b5b1af..`. Append four-column rows tagged `U6i` to `.audit/hancrafted-monorepo.tsv` with the paths. A check that fails is a finding against the skill: note which reference row the agent read or missed, and add a knowledge entry when the binary printed a line no row covers.

## The offline suite's live lane, not run

`packages/eval/evals/skills/hancrafted-setup/` runs offline in the gate. Its five cases (UPD01, INI01, ADO01, CFG01, HFX01) are also ready for a live run, which spends paid model runs and needs the operator's OK:

```bash
EVALS_LIVE=1 hancrafted eval hancrafted-setup --repo packages/eval -- --filter-providers '^claude$'
```

Expect 15 rows (5 cases × 3 repeats × 1 provider); read the row count before the pass rates.
