# U5h adopter friction

What an adopter hits running `hancrafted eval` in a project made by `hancrafted init`, found while building `scripts/adopter-eval.ts`. Input for U6. Items 1 to 11 were not fixed in U5h. The review round added A to D below, and fix round 1 closed A (see its note).

1. `init` has no eval integration. After `init --yes` the project has no `promptfoo` dependency, no `eval` script in `package.json`, no `evals/skills/` or `skills/` scaffold and no suite template. The adopter writes all of it from `packages/eval/evals/README.md` ("Add a skill").
2. `init` does not ignore the eval outputs. After one run `git status` shows `evals/.promptfoo/` and `evals/skills/<name>/results/` untracked. The generated `.gitignore` holds only `node_modules/`, `.env`, `coverage/`, `.fallow/`, `.worktrees/`, `.scratch/`.
3. The provider id is a path that does not exist in an adopter project. `file://../../harness/promptfoo/provider.ts` is rewritten by `prepareConfig` to a shim in the run folder, but it looks like a file reference, and any other path ending `harness/promptfoo/provider.ts` works too. The README says "copied from fake-cli", which an adopter has no copy of.
4. promptfoo lookup (`findPromptfoo`, `run.ts:66`) is `ports.proc.which`, which checks `<folder>/node_modules/.bin` for each ancestor of the repo and then every `PATH` entry. A global promptfoo, or the `node_modules/.bin` that `npm run` prepends, masks a missing project install. The error "promptfoo is not installed for <repo>; add it to the project's dependencies" names neither the command nor the version the harness was built against (`~0.127.0`), and no version check exists.
5. `eval` creates `evals/skills/<name>/results/<run>/` and prints `results in ...` before it looks for promptfoo, so a missing promptfoo leaves an empty results folder.
6. A skill that is not committed, or is missing, is not checked up front. Each row fails with `cannot install demo at <40-char sha>: fatal: pathspec 'skills/demo' did not match any files`. The console table truncates the sha and wraps the text, and nothing says "commit skills/<name> or pass --ref". The full text is only in `promptfoo.json`.
7. A repository with no commit fails with "cannot find the ref 'HEAD' ... name a branch, tag or commit with --ref", which does not say the run needs a commit.
8. A grader in an adopter project cannot import `Grader`, `verdict` or `notGraded`: they live in `evals/harness/`, which the adopter lacks. The adopter returns a plain `{ pass, score, reason }`, so the not-graded verdict and `layout.test.ts` do not apply to it.
9. The fake agent needs `bash`, `curl`, `git` and `tar` on `PATH`; nothing checks for them.
10. `init --yes` runs `npm install`, `npx husky`, `npx skills ... experimental_install` and `node .agents/skills/drive/scripts/drive.ts setup`. With the network down it rolls back cleanly, but the adopter check has to stub `npm`, `npx`, `gh` and `node` (as `scripts/binary-smoke.ts` does). `npx husky` is stubbed, so the husky commit hooks init installs were never exercised by an adopter commit; the check commits with `core.hooksPath=/dev/null`.
11. The check installs promptfoo with `npm ci --offline` from a lock cut from this repository's `package-lock.json`, so it needs a warm npm cache (any `npm ci` in the repository warms it) and no network. A real adopter runs `npm i -D promptfoo` and needs the network; `init`'s `.npmrc` sets `save-prefix=~`.

## Added by the U5h review

A. A stale skill is graded silently. `hancrafted eval <skill>` without `--ref` installs the skill from the committed `HEAD` (`git archive`), so uncommitted edits under `skills/<skill>/` are never graded and nothing says so. An adopter iterating on a skill reads a green run as a verdict on the edit. Closed in the U5h fix round: eval warns on stderr, naming the dirty files and that `HEAD` is graded, and suggests commit or `--ref`. It still runs (warn, not refuse).
B. promptfoo version drift. The harness is built against `promptfoo ~0.127.0` (`packages/eval/package.json`) and the check installs 0.127.0 from the repository lock. The npm registry's latest was 0.128.0 on 2026-12-14. An adopter's `npm i -D promptfoo` takes the latest, and `findPromptfoo` runs whatever it finds with no version check (item 4), so the check proves nothing about the version an adopter gets.
C. Phoenix has no start script for adopters. `evals/harness/phoenix/phoenix.sh` exists only in this repository, and its README says `evals/harness/phoenix/phoenix.sh start`. An adopter has the `hancrafted eval export` command but no way to start the Phoenix it exports to.
D. The check's project is not what `init` produces. `init --yes` runs with `npm`, `npx`, `gh` and `node` stubbed (item 10), so the project has no `node_modules`, no husky hooks and no real `package-lock.json`. The check cuts a lock from this repository and installs promptfoo into it. A real `init` project could differ in `package.json`, `.npmrc` (`save-prefix=~`) and hooks, and the check would not see it.

## Blocking ranking for U6

Blocks U6 (an adopter cannot reach a trustworthy eval without it):

1. Item 1, no eval integration in `init`: promptfoo dependency, `eval` script, `evals/skills/` and `skills/` scaffold, suite template.
2. D, the check does not run on a real `init` project: U6 must run `init` with a working `npm` and make the check consume that project.
3. B and item 4, no promptfoo version check: pin the dependency `init` writes and warn on a version other than the one built against.
4. Item 2, eval outputs are not git-ignored.
5. Item 3, the provider id looks like a file reference that does not exist in an adopter project.

Does not block U6:

6. A, closed in U5h fix round 1.
7. C, the Phoenix start script: export is optional.
8. Items 5 to 9 and 11: error-message and cleanliness issues. Item 6 (uncommitted or missing skill) is mostly covered by A for the dirty case.
9. Item 10: part of D.
