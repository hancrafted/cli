---
type: decision-record
title: Evals live in one folder per skill, run by plain promptfoo
status: accepted
---

# Evals live in one folder per skill, run by plain promptfoo

The Maintainer approved root `evals/` on 2026-12-08, in the refine Session for epic #160 ("Trace refine in a local Phoenix and evaluate it headless across agent CLIs"). The Refiner approved the layout and plain promptfoo on 2026-12-09, in the refine Session for epic #179 ("Readable evals: one folder per skill on plain promptfoo"); decisions 3 and 7 were amended on 2026-12-10 (`--regrade` replays stored rows; `--ref` takes one ref per run), and decision 2 the same day (case IDs and metadata, approved by the Maintainer). A skill folder ships whole to every consumer, so evals live outside it. A first layout hid where a skill's cases, fixtures and results were (suites as TypeScript objects, names such as `fixtures/fresh` and `recorded/`) and rebuilt the run loop, judge and config that promptfoo ships. The next skill to get evals copies whatever layout it finds, so the layout is settled before it spreads.

## Decisions

1. **Root `evals/`.** Evals of any skill live in `evals/` at the repo root, as in agent-skills@8c99fa3:evals/. A skill ships only the reference files its own steps read at runtime (for refine, its Review step).
2. **One folder per skill.** Each skill with evals has `evals/skills/<skill>/`, mirroring `skills/<skill>/`. Its names say what each part is:
   - `promptfooconfig.yaml`: the run's settings, in promptfoo's published format.
   - `cases/<suite>.json`: the cases, as a list of promptfoo test objects in JSON; each names its fixture (`vars.fixture`), its graders (`assert`) and its proof (`metadata.proof`: the labeled outputs its checks must pass and fail).
     Each case carries an ID, a short code for its suite plus a two-digit number (`CAL01`, `WF01`), unique across the skill's cases. The ID is `metadata.id` and opens `description` (`CAL01 · an expired profile: …`), so `--filter-metadata id=CAL01` or `--filter-pattern '^CAL01 '` runs one case. `metadata.suite` names the suite (`calibration`) for `--filter-metadata suite=calibration`. `metadata.why` says in one sentence why the case exists, for the human reading the file or rating in the viewer; it takes the place of comments, which JSON has none of.
   - `fixtures/<subject>-<state>/`: the files a run starts from, named by the state they set up (`saved-profile-expired`).
   - `graders/code/`, `graders/llm-judge/`, `graders/human/`: the skill's own graders by kind, each file named for what a passing output does.
   - `labeled-outputs/`: agent outputs with a known verdict, named by the behaviour they show.
   - `results/<timestamp>-<run id>/`: git-ignored; the run's promptfoo results and its traces (`traces.json`).
     A later eval spanning several skills gets a sibling folder named for what it tests (`evals/routing/`).
3. **promptfoo is the runner, used plainly.** Its config, matrix, filters, assertions, `llm-rubric` and viewer are used as published. `evals/harness/` keeps only what promptfoo lacks: the agent provider and workspace, shared graders by the same three kinds, the pass@3 / pass^3 report, trace storage and the Phoenix export. A run is `npm run evals -- <skill>`; the harness adds two flags, `--ref` (one ref per run) and `--regrade`.
4. **Ports and adapters.** The harness core depends on small interfaces (`Agent`, `TraceStore`); Claude, Copilot, promptfoo and Phoenix are adapters. Each agent adapter creates a temporary workspace, installs the skill from a git ref, sends one headless message and removes the workspace. Skill folders import the harness, never the reverse, and never another skill folder. dependency-cruiser checks all three in `npm run verify`.
5. **Grader kinds.** Code: a promptfoo `javascript` assertion file, `(output, context) => {pass, score, reason}`, reading tool calls and written files from the metadata the provider fills. LLM judge: a Markdown rubric run by `llm-rubric`, judged by a TypeScript provider wrapping `claude -p`. Human: promptfoo's viewer rating, with the reviewer's instructions in `graders/human/`.
6. **Traces are stored with the run.** promptfoo's tracing is on; the provider passes promptfoo's `traceparent` to the CLI, which exports OTLP to promptfoo's loopback receiver; the harness writes `traces.json` into the run's results. One command loads a stored run into Phoenix on loopback, in a project named for the skill. Phoenix observes and need not run during an eval.
7. **Scoring.** Three runs per case per CLI; the harness reports pass@3 and pass^3. Scored runs never use a cached response. `--regrade` re-scores the last run's outputs without calling a CLI: the harness replays the stored rows (output and metadata) from that run's `promptfoo.json` and marks them re-graded. promptfoo's cache is not used.
8. **Tests.** A fast test in `npm run verify` runs every case's code graders on its `metadata.proof` labeled outputs (a passing and a failing one per check), and fails a case whose `metadata.id`, `metadata.suite` or `metadata.why` is missing, whose ID is not unique in its skill, or whose `description` does not open with its ID. Provider, workspace and trace tests create real repositories on disk and start processes, so they run in `npm run test:slow` (`*.slow.test.ts`), as ARCH-003 requires. Runs against real CLIs are opt-in (`EVALS_LIVE=1`) and never in `verify`, `test:slow` or CI.

## Considered options

- **`skills/<skill>/evals/`.** Rejected: it ships cases and fixtures to every consumer.
- **A runner-neutral core with promptfoo as one adapter.** Built first, then rejected: it rebuilt what promptfoo ships, and readers had to learn our code instead of promptfoo's public docs.
- **Phoenix as the runner.** Deferred to #166: it does not manage isolated workspaces, and promptfoo's matrix, built-in assertions and viewer serve the evals today.
- **Gating CI on evals.** Rejected for now: real runs cost subscription and AIS spend and are non-deterministic.
- **`evals/single-skill/<skill>/`.** Rejected: a level for a category that does not exist yet; a sibling folder covers it when it does.
- **`expected-output/` for labeled outputs.** Rejected: in evals it means a reference answer, not an output with a known verdict.
- **promptfoo's cache or `--model-outputs` for `--regrade`.** Rejected (2026-12-10): scored runs are uncached, so the cache is empty; `--model-outputs` passes output strings only and drops the metadata code graders read (tool calls, changed files).
- **Letters as case IDs (`a ·` … `i ·`).** Rejected (2026-12-10): carried over from the first layout; they run out at `z`, name no suite and match too much in a search.
- **Cases in YAML, for comments.** Rejected (2026-12-10): promptfoo drops comments at parse time, so the viewer and reports never show them; `metadata.why` reaches both. YAML also adds indentation and type-guessing errors, and the fast tests parse cases as JSON.
- **Cases as an object keyed by name.** Rejected (2026-12-10): promptfoo reads a list, so the harness would need a loader; a key duplicates `description`, and `JSON.parse` keeps only the last of two equal keys, so a copied case vanishes without an error.
- **One file per case.** Rejected (2026-12-10): a case is about twenty lines that point at fixtures and graders kept in their own files, and a filter already runs one case.
- **Results in a shared `evals/.promptfoo/`.** Rejected: far from the skill whose run it is; the shared promptfoo database stays in the harness, the run's files move next to its cases.

## Consequences

- promptfoo is a devDependency (ARCH-001 screen recorded on 2026-12-08), and `security.yml` scans its tree.
- A later Phoenix Experiments runner (#166) can reuse the cases, the `Agent` adapters and the code graders; the `llm-rubric` judge wiring is promptfoo's and does not carry over.
- Old results in `evals/.promptfoo/` stay unconverted.
- Eval cost and duration are read from Phoenix, not enforced.
- `skills/to-review/evals/` predates root `evals/`; moving it stays separate work.
