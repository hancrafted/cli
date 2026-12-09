---
type: decision-record
title: Evals live in root evals/, behind a runner-neutral core
status: superseded
---

# Evals live in root evals/, behind a runner-neutral core

Superseded by `0004-evals-one-folder-per-skill-on-plain-promptfoo.md` (2026-12-09); decisions 1 and 6 carry over there.

The Maintainer approved this on 2026-12-08, in the refine Session for epic #160 ("Trace refine in a local Phoenix and evaluate it headless across agent CLIs"). A skill folder ships whole to every consumer, so eval cases, fixtures and runner config placed there would ship too. Evals also need a runner, and the first choice (promptfoo) should not become the shape of every eval.

## Decisions

1. **Root `evals/`.** Evals of any skill live in `evals/` at the repo root, as in agent-skills@8c99fa3:evals/. A skill ships only the reference files its own steps read at runtime (for refine, its Review step).
2. **Runner-neutral core.** `evals/` holds a core that builds and tests without any runner:
   - **Cases**: a fixture skill home, the Source, the targeted Phase and the expectations.
   - **Agent adapters**, one per CLI (`claude -p`, `copilot -p`, later `agy -p`): each creates a temporary workspace, installs the skill from a git ref, sends one headless message, stamps a run id and removes the workspace.
   - **Graders**: pure functions over a run's output, returning pass or fail with a reason; code checks and LLM-judge checks alike.
3. **Runners are adapters.** promptfoo is the first runner and grader UI: its `exec:` provider calls an Agent adapter and its `javascript` assertions call Graders. A Phoenix Experiments runner (#166) plugs into the same core.
4. **Phoenix observes, it does not run.** Traces go to a local Phoenix on loopback; each eval row links to its trace by run id.
5. **Scoring.** Three runs per case per CLI; the core computes pass@3 and pass^3. Scored runs never use a cached response.
6. **Tests.** Grader unit tests on recorded outputs (a passing and a failing one per check) run in `npm run verify`. Adapter contract tests with a fake CLI, and workspace tests, create real repositories on disk and start git, so they run in `npm run test:slow` (`*.slow.test.ts`), as ARCH-003 requires; amended 2026-12-09 by the Operator. Runs against real CLIs are opt-in (`EVALS_LIVE=1`) and never in `verify`, `test:slow` or CI.

## Considered options

- **`skills/<skill>/evals/`.** Rejected: it ships cases and fixtures to every consumer.
- **promptfoo as the core.** Rejected: switching runners would rewrite cases and graders.
- **Phoenix as the runner.** Deferred to #166: it does not manage isolated workspaces either, and promptfoo's matrix, built-in assertions and viewer serve the first demo.
- **Gating CI on evals.** Rejected for now: real runs cost subscription and AIS spend and are non-deterministic.

## Consequences

- `skills/to-review/evals/` predates this record and stays where it is; moving it is separate work.
- promptfoo becomes a devDependency (ARCH-001 screen recorded on 2026-12-08), and `security.yml` scans its tree.
- Eval cost and duration are read from Phoenix, not enforced.
