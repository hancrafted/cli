---
type: decision-record
title: Evals live in one folder per skill, run by plain promptfoo
status: accepted
---

# Evals live in one folder per skill, run by plain promptfoo

The Refiner approved this on 2026-12-09 (decisions 3 and 7 amended 2026-12-10: `--regrade` replays stored rows; `--ref` takes one ref per run), in the refine Session for epic #179 ("Readable evals: one folder per skill on plain promptfoo"). It supersedes `0003-evals-live-in-root-evals.md`. Under 0003 the Refiner could not say where a skill's cases, fixtures and results were: suites were TypeScript objects, names such as `fixtures/fresh` and `recorded/` hid their meaning, and a runner-neutral core rebuilt the run loop, judge and config that promptfoo ships. The next skill to get evals copies whatever layout it finds, so the layout is settled before it spreads.

## Decisions

1. **Root `evals/` stays.** 0003 decision 1 holds: a skill folder ships whole, so evals stay out of `skills/<skill>/`.
2. **One folder per skill.** Each skill with evals has `evals/skills/<skill>/`, mirroring `skills/<skill>/`. Its names say what each part is:
   - `promptfooconfig.yaml`: the run's settings, in promptfoo's published format.
   - `cases/<suite>.json`: the cases, as promptfoo test objects; each names its fixture (`vars.fixture`), its graders (`assert`) and its proof (`metadata.proof`: the labeled outputs its checks must pass and fail).
   - `fixtures/<subject>-<state>/`: the files a run starts from, named by the state they set up (`saved-profile-expired`).
   - `graders/code/`, `graders/llm-judge/`, `graders/human/`: the skill's own graders by kind, each file named for what a passing output does.
   - `labeled-outputs/`: agent outputs with a known verdict, named by the behaviour they show.
   - `results/<timestamp>-<run id>/`: git-ignored; the run's promptfoo results and its traces (`traces.json`).
     A later eval spanning several skills gets a sibling folder named for what it tests (`evals/routing/`).
3. **promptfoo is the runner, used plainly.** Replaces 0003 decisions 2 and 3. Its config, matrix, filters, assertions, `llm-rubric` and viewer are used as published. `evals/harness/` keeps only what promptfoo lacks: the agent provider and workspace, shared graders by the same three kinds, the pass@3 / pass^3 report, trace storage and the Phoenix export. A run is `npm run evals -- <skill>`; the harness adds two flags, `--ref` (one ref per run) and `--regrade`.
4. **Ports and adapters.** The harness core depends on small interfaces (`Agent`, `TraceStore`); Claude, Copilot, promptfoo and Phoenix are adapters. Skill folders import the harness, never the reverse, and never another skill folder. dependency-cruiser checks all three in `npm run verify`.
5. **Grader kinds.** Code: a promptfoo `javascript` assertion file, `(output, context) => {pass, score, reason}`, reading tool calls and written files from the metadata the provider fills. LLM judge: a Markdown rubric run by `llm-rubric`, judged by a TypeScript provider wrapping `claude -p`. Human: promptfoo's viewer rating, with the reviewer's instructions in `graders/human/`.
6. **Traces are stored with the run.** Replaces 0003 decision 4. promptfoo's tracing is on; the provider passes promptfoo's `traceparent` to the CLI, which exports OTLP to promptfoo's loopback receiver; the harness writes `traces.json` into the run's results. One command loads a stored run into Phoenix on loopback, in a project named for the skill. Phoenix need not run during an eval.
7. **Scoring.** Amends 0003 decision 5: three runs per case per CLI, pass@3 and pass^3, scored runs uncached. `--regrade` re-scores the last run's outputs without calling a CLI: the harness replays the stored rows (output and metadata) from that run's `promptfoo.json` and marks them re-graded. promptfoo's cache is not used.
8. **Tests.** 0003 decision 6 holds, with labeled outputs in place of recorded outputs: a fast test runs every case's code graders on its `metadata.proof` outputs; provider, workspace and trace tests run in `npm run test:slow`; real CLIs only under `EVALS_LIVE=1`.

## Considered options

- **Keep the runner-neutral core.** Rejected: it rebuilt what promptfoo ships, and readers had to learn our code instead of promptfoo's public docs.
- **`evals/single-skill/<skill>/`.** Rejected: a level for a category that does not exist yet; a sibling folder covers it when it does.
- **`expected-output/` for labeled outputs.** Rejected: in evals it means a reference answer, not an output with a known verdict.
- **promptfoo's cache or `--model-outputs` for `--regrade`.** Rejected (2026-12-10): scored runs are uncached, so the cache is empty; `--model-outputs` passes output strings only and drops the metadata code graders read (tool calls, changed files).
- **Results in a shared `evals/.promptfoo/`.** Rejected: far from the skill whose run it is; the shared promptfoo database stays in the harness, the run's files move next to its cases.

## Consequences

- A later Phoenix Experiments runner (#166) can reuse the cases, the `Agent` adapters and the code graders; the `llm-rubric` judge wiring is promptfoo's and does not carry over.
- Old results in `evals/.promptfoo/` stay unconverted.
- If Node's type stripping cannot load `.ts` assertion files, `tsx` joins as a devDependency after an ARCH-001 screen.
- `skills/to-review/evals/` still predates root `evals/`; moving it stays separate work.
