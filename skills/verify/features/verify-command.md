# Verify plans

`hancrafted verify <plan>` runs the checks of a plan in phases under CPU leases and prints one line per check and a verdict. `--dry-run` names the checks of a plan and runs none.

## Sub-features

- `verify-dry-run` prints the phases and checks of a plan and runs none.
- `verify-pass` runs every check of a plan and prints `verify:<plan>: PASS`.
- `verify-fail` names the failing check, prints its output and exits non-zero.
- `verify-unknown-plan` refuses a plan that does not exist.

## How to get to it (user POV)

- `hancrafted verify [quick|commit|all|push|static|unit|nightly|build|mutation]`.
- `hancrafted verify <plan> --dry-run`.
- `hancrafted verify --status`.
- The git hooks, which run `hancrafted verify commit --from-hook` and `verify push --from-hook`.

## Driving it with drive.sh

Preconditions:

- A new run seeded from a plans case, which brings the shared project `project` and its stand-in tools in `node_modules/.bin`: `$D seed "$id" packages/verify/acceptance/cases/plans/success/quick`.
- The case's setup `branch topic`, done by hand: `$D exec "$id" -- sh -c 'git add -A && git commit -qm first && git switch -qc topic'`.

- **Dry run.** Run `$D run "$id" -- verify all --dry-run`. Exit 0, stdout equals `packages/verify/acceptance/cases/plans/success/dry-run/stdout.txt` (`verify:all (with preflight)`, then two phases), and `changes.txt` is empty.
- **Pass.** Run `$D run "$id" -- verify quick`. Exit 0; stdout has `✔ lint`, `✔ typecheck`, `✔ format`, `✔ test`, each with a duration, and ends `✔ verify:quick: PASS`.
- **Unknown plan.** Run `$D run "$id" -- verify nonsense`. Exit 2, stdout is empty, and stderr is the one usage line `usage: hancrafted verify [quick|commit|all|push|…]`.
- **Fail.** In a new run, `$D seed "$id" packages/verify/acceptance/cases/plans/failure/check-fails`. Its `then/commit/` is the change on `topic`, so do `branch topic` with it: `$D exec "$id" -- sh -c 'mv then .git/then && git add -A && git commit -qm first && git switch -qc topic && cp -R .git/then/commit/. . && git add -A && git commit -qm change'`. Run `$D run "$id" -- verify all`. Exit 1, `✖ typecheck` among the `✔` lines, and the sorted stdout equals the sorted case `stdout.txt` once `{{any}}` stands for each duration.

## Gotchas

- The tools in `node_modules/.bin` of the seeded project are the suite's stand-ins. They prove the plan, the phases and the verdict, not oxlint or vitest. To verify real checks, clone the checkout into the project (`$D exec "$id" -- git clone --quiet "$PWD" .`), run `npm ci` there, and expect minutes.
- The order of checks inside a phase is not fixed: compare the lines in any order unless a case says otherwise.
- `seed` does not run a case's `setup:`. Without the `topic` branch, a plan that looks at changed files sees no change. `branch topic` moves `then/` into `.git/then`, commits `first`, switches to `topic`, and commits `then/commit/` as `change` when it exists; `then/branch/<name>/` becomes one more branch each.
- Do not drive `verify` in this checkout to prove a change to `verify` itself: hooks and pass stamps of your working tree would mix with the evidence.
