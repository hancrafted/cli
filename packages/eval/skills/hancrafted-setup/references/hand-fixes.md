# After a run

Lines a successful run prints, and the hand fixes a run leaves. None stops the run; each needs a decision.

## Lines a run prints

| Signal | Do | Sources |
| ------ | -- | ------- |
| `skipped: a run with --keep writes with update's writer, which runs none of the plan's commands. Run each you want in the project:` and the command lines under it, such as npx husky, drive setup, git config core.commentChar ';' and `npm install --save-dev ...` | Run each line the repo wants, or note why not. `npm install` runs husky through the project's own `prepare` script. | K66, C17 |
| `warning: Could not create the issue-tracker labels with gh ...` or `warning: the tracker labels are not created yet (gh could not create them); update retries them with gh` | Run the printed `gh label create` commands in a repo with a GitHub remote, or authenticate `gh` and rerun update, which retries. A public repo's labels are a human gate. `--check` exits 0 on this warning alone. | K15, K11 |
| `no longer shipped: <name>; if nothing else uses it, remove with ...` | `grep -rn "<name>"` the code and configs, a kept or conflicting config included; run `npm uninstall <name>` when nothing uses it. The line prints once. | K09, K77 |
| `migrated integrations: added nightly, ...` | Commit the `harness.config.json` change with the update. | K10 |
| `delete skill:<name>` with `effect remove .agents/skills/<name>` | Commit the deletions; remove a link to that skill in an agent folder other than `.claude/skills` by hand. | K13 |
| `effect npm install --save-dev <name>@latest ...` during an adopt | Expected: run the adopt on a clean tree you can discard, then read `git diff package.json package-lock.json` and keep what the shipped hooks and lint-staged need. | K50 |
| `effect npm install --save-dev --save-exact=false --save-prefix=~ ...` | Nothing: the flags keep `~` ranges whatever the user's npm config says. Pin exactly by hand afterwards if wanted; update keeps a range the user changed. | K34, K30 |
| `record .hancrafted/manifest.json` on a plain update | Commit the manifest. | K51 |

## Hand fixes

| Situation | Fix | Sources |
| --------- | --- | ------- |
| You edited `skills-lock.json` by hand | `npx --yes skills@1.9.1 experimental_install --agent claude-code --force`, then `hancrafted update --check`. A plain install skips folders already there. | K06 |
| `.gitignore` holds both `.scratch/` and `/.scratch/` | Delete the unanchored `.scratch/` line and commit. Then a `!evals/skills/*/fixtures/*/.scratch/` line added as a fix can go too. Check: `git check-ignore -v evals/skills/<skill>/fixtures/<case>/.scratch/<file>` exits 1 and `git check-ignore -v .scratch/<file>` exits 0. | K45, K41, K48 |
| `.gitignore` holds only `.scratch/` and a suite's fixture holds a `.scratch/` folder | Run update to add `/.scratch/`, then delete the old line as above; on a binary that does not add it, add `!evals/skills/*/fixtures/*/.scratch/` before committing the suite. | K41, K45 |
| The CI step `Install hancrafted` fails with `::error::hancrafted-linux-x64 from <url> does not match its published SHA-256 sum`, or says the release publishes no sha256 sum, or `GitHub answered HTTP <status>` | Never bypass it and never point `HANCRAFTED_BINARY` at a file you did not build. Re-run the job once. If it fails again, check that the release for `hancraftedVersion` is published with both `hancrafted-linux-x64` and its `.sha256`, and run `gh attestation verify hancrafted-linux-x64 --repo hancrafted/cli`; a failed attestation means a replaced asset, so stop and tell the operator. On macOS on Apple silicon, install with `curl -fsSL https://github.com/hancrafted/cli/releases/latest/download/install.sh \| sh`. | K82 |
| With `ciBinary` set, the `build` job of the generated `ci.yml` fails with `sh: 1: bun: not found` and `✖ verify:build: FAIL in <step>` | Run `hancrafted update` with binary 0.3.0 or later and commit `ci.yml` and `.hancrafted/manifest.json` together: with `ciBinary` set, its `build` job sets up the `binary` job's pinned bun before `hancrafted verify build`. Do not hand-edit or `--keep` `ci.yml` to get there: a kept file never takes the new `build` job, and `--force=.github/workflows/ci.yml` leaves it kept when its bytes already match the render (U7c). If `ci.yml` is already kept, run `update --force=.github/workflows/ci.yml` with 0.3.0; when the kept file already equals the 0.3.0 render, the build job is fixed but the record stays kept until U7c. Never drop a bun build step from the `build` plan. | K83 |
| `evals/skills/example/cases/example.json` and `tests: file://cases/*.json` (flat layout) | `mkdir -p evals/skills/example/cases/example && git mv evals/skills/example/cases/example.json evals/skills/example/cases/example/example.json`; take the config with `--force=evals/skills/example/promptfooconfig.yaml`, or set `tests: file://cases/*/*.json` and `--keep` it. Move other flat case files to `cases/<suite>/<suite>.json` by their `metadata.suite`. | K05 |
| `rubric.live.test.ts` files copied from the hancrafted cli repo fail knip and boundaries | `git rm evals/skills/<skill>/graders/llm-judge/*/rubric.live.test.ts`; keep `rubric.md` and `examples/`. | K42 |
| `hancrafted markdown check --each skills` lists `"ungoverned": ["skills/example"]` | Nothing for the gate; give the skill its own `markdown-harness.config.yaml` to govern it. Removing the example is a `conflict deleted` to settle with `--keep`. | K44 |
| `markdown check --each skills` exits 1 on a skill config that governs nothing | Compare with the commit before setup; when it failed there too, it is the repo's, not the setup's. The fix is to move a store config out of `skills/<name>/markdown-harness.config.yaml`. | K68 |
| A suite to run before a paid run | `EVALS_CLAUDE_BIN=<stand-in> hancrafted eval <skill> -- --filter-providers '^claude$' --filter-metadata id=<id>`; read the report rows against cases × repeats × providers. The cli repo's stand-in is `.audit/u6e-claude-stub.mjs`. | K43, K47, C19 |
| `no row ran: the filters passed to promptfoo selected no case`, exit 1 | Fix the `--filter-*` value. | K47 |
| Hooks of an older binary: a pre-commit block after the repo's own check, or a pre-push `npx tsc --noEmit` | Run update with a binary that carries U6m and U6n; take an edited block with `--force=.husky/<hook>`. Prove it in a scratch clone: a commit staging a type error and a push of a failing commit both exit non-zero. Write a check above the block as `cmd` or `cmd \|\| exit $?`, never `cmd && x`. On an old Windows checkout run `git add --renormalize .husky`. | K58 |

## Rehearsing in a scratch clone

| Situation | Fix | Sources |
| --------- | --- | ------- |
| A commit in the clone runs the repo's own long `verify:commit` | Let it run: the rehearsal proves the clone's hooks pass. Never set `core.hooksPath` in the clone, not even to `/dev/null`: a repo-local value makes a later init with `husky` stop on `conflict hooks core.hooksPath`. Where one is set, run `git config --local --unset core.hooksPath` before init. | K71, C15 |
| `verify push` refuses a stale `node_modules` after a `git reset` | `npm ci`. | K70 |
| A clone of a local worktree reads the worktree's branch as `origin/HEAD` | Needed when `harness.config.json` declares no `baseBranch`, and always on a binary without U6o, which ignores the declared value: `git remote set-head origin -d`, or set it to the real default branch, before init or adopt. With U6o a declared `baseBranch` wins over `origin/HEAD`. | K80, K57 |
