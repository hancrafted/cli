---
type: decision-record
title: Evals live in one folder per skill, run by plain promptfoo
status: accepted
---

# Evals live in one folder per skill, run by plain promptfoo

The Maintainer approved root `evals/` on 2026-12-08, in the refine Session for epic #160 ("Trace refine in a local Phoenix and evaluate it headless across agent CLIs"). The Refiner approved the layout and plain promptfoo on 2026-12-09, in the refine Session for epic #179 ("Readable evals: one folder per skill on plain promptfoo"); decisions 3 and 7 were amended on 2026-12-10 (`--regrade` replays stored rows; `--ref` takes one ref per run), and decision 2 the same day (case IDs and metadata, approved by the Maintainer). Decisions 2, 5, 7 and 8 were amended on 2026-12-13, in the refine Session for epic #204 ("Graders read like unit tests"): one folder per grader with its own tests and examples, a not-graded outcome, and a slim case proof in place of `metadata.proof` and `labeled-outputs/`. A skill folder ships whole to every consumer, so evals live outside it. A first layout hid where a skill's cases, fixtures and results were (suites as TypeScript objects, names such as `fixtures/fresh` and `recorded/`) and rebuilt the run loop, judge and config that promptfoo ships. The next skill to get evals copies whatever layout it finds, so the layout is settled before it spreads.

## Decisions

1. **Root `evals/`.** Evals of any skill live in `evals/` at the repo root, as in agent-skills@8c99fa3:evals/. A skill ships only the reference files its own steps read at runtime (for refine, its Review step).
2. **One folder per skill.** Each skill with evals has `evals/skills/<skill>/`, mirroring `skills/<skill>/`. Its names say what each part is:
   - `promptfooconfig.yaml`: the run's settings, in promptfoo's published format.
   - `cases/<suite>.json`: the cases, as a list of promptfoo test objects in JSON; each names its fixture (`vars.fixture`) and its graders (`assert`), and nothing else a grader reads.
     Each case carries an ID, a short code for its suite plus a two-digit number (`CAL01`, `WF01`), unique across the skill's cases. The ID is `metadata.id` and opens `description` (`CAL01 · an expired profile: …`), so `--filter-metadata id=CAL01` or `--filter-pattern '^CAL01 '` runs one case. `metadata.suite` names the suite (`calibration`) for `--filter-metadata suite=calibration`. `metadata.why` says in one sentence why the case exists, for the human reading the file or rating in the viewer; it takes the place of comments, which JSON has none of.
   - `fixtures/<subject>-<state>/`: the files a run starts from, named by the state they set up (`saved-profile-expired`).
   - `cases/<suite>/proof/`: the suite's case proof: `proof.json` maps each case to one known-good and one known-bad round, stored beside it. A round lives here only when every case that uses it relies on all of it.
   - `graders/<kind>/<name>/`: one folder per grader, `<kind>` being `code`, `llm-judge` or `human`. `<name>` states what a passing output does, verb first, with no `not-` or `no-` word. The folder holds the entry (`grade.ts` for code, `rubric.md` for an LLM judge, `instructions.md` for human), its `examples/` (outputs with a known verdict, only as much as the grader reads), and for a code grader its `grade.test.ts`.
   - `graders/lib/`: helpers several of the skill's graders share, such as one reader of the skill's rounds, each with its own tests; not a grader.
   - `results/<timestamp>-<run id>/`: git-ignored; the run's promptfoo results and its traces (`traces.json`).
     A later eval spanning several skills gets a sibling folder named for what it tests (`evals/routing/`).
3. **promptfoo is the runner, used plainly.** Its config, matrix, filters, assertions, `llm-rubric` and viewer are used as published. `evals/harness/` keeps only what promptfoo lacks: the agent provider and workspace, shared graders by the same three kinds, the pass@3 / pass^3 report, trace storage and the Phoenix export. A run is `npm run evals -- <skill>`; the harness adds two flags, `--ref` (one ref per run) and `--regrade`.
4. **Ports and adapters.** The harness core depends on small interfaces (`Agent`, `TraceStore`); Claude, Copilot, promptfoo and Phoenix are adapters. Each agent adapter creates a temporary workspace, installs the skill from a git ref, sends one headless message and removes the workspace. Skill folders import the harness, never the reverse, and never another skill folder. dependency-cruiser checks all three in `npm run verify`.
5. **Grader kinds and contract.** Code: a promptfoo `javascript` assertion file whose default export is typed by `Grader` from `evals/harness/graders/grader.types.ts`, reading tool calls and written files from the metadata the provider fills. It returns a `Verdict`, a branded type only `verdict(pass, reason)` and `notGraded(reason)` in `evals/harness/graders/verdict.pure.ts` build. `grade.ts` holds three markers, `// SETUP`, `// CHECK` and `// VERDICT`, once each and in order, and no other comment. When its input is not observable (`toolCallsObserved: false`), a grader returns **not graded**: promptfoo records `pass: true`, a reason starting `not graded:` and `metadata.outcome: 'not-graded'`; the grader decides, the harness only counts. LLM judge: a Markdown rubric run by `llm-rubric`, judged by a TypeScript provider wrapping `claude -p`. Human: promptfoo's viewer rating, with the reviewer's instructions in `graders/human/`.
6. **Traces are stored with the run.** promptfoo's tracing is on; the provider passes promptfoo's `traceparent` to the CLI, which exports OTLP to promptfoo's loopback receiver; the harness writes `traces.json` into the run's results. One command loads a stored run into Phoenix on loopback, in a project named for the skill. Phoenix observes and need not run during an eval.
7. **Scoring.** Three runs per case per CLI; the harness reports pass@3 and pass^3. A row with a failing grader fails; a row whose graders are all not graded is reported as not graded, outside pass@3 and pass^3, never as a pass. Scored runs never use a cached response. `--regrade` re-scores the last run's outputs without calling a CLI: the harness replays the stored rows (output and metadata) from that run's `promptfoo.json` and marks them re-graded. promptfoo's cache is not used.
8. **Tests.** Each code grader's `grade.test.ts` has a `describe` named for the grader and cases that start "passes when" or "fails when", at least one of each, run on its own `examples/` and on hand-built contexts. A fast test in `npm run verify` fails a grader folder off this shape, and runs every code grader of a case on the case proof's known-good round (all pass) and known-bad round (at least one fails); it fails a case with a code grader and no proof entry, and a case whose `metadata.id`, `metadata.suite` or `metadata.why` is missing, whose ID is not unique in its skill, or whose `description` does not open with its ID. Provider, workspace and trace tests create real repositories on disk and start processes, so they run in `npm run test:slow` (`*.slow.test.ts`), as ARCH-003 requires. Runs against real CLIs are opt-in (`EVALS_LIVE=1`) and never in `verify`, `test:slow` or CI.

## Considered options

- **`skills/<skill>/evals/`.** Rejected: it ships cases and fixtures to every consumer.
- **A runner-neutral core with promptfoo as one adapter.** Built first, then rejected: it rebuilt what promptfoo ships, and readers had to learn our code instead of promptfoo's public docs.
- **Phoenix as the runner.** Deferred to #166: it does not manage isolated workspaces, and promptfoo's matrix, built-in assertions and viewer serve the evals today.
- **Gating CI on evals.** Rejected for now: real runs cost subscription and AIS spend and are non-deterministic.
- **`evals/single-skill/<skill>/`.** Rejected: a level for a category that does not exist yet; a sibling folder covers it when it does.
- **Shared `labeled-outputs/` listed in `metadata.proof`.** Replaced (2026-12-13): cases read as if they fed a judge, and a grader could not be owned without the shared rounds explained. Per-grader examples plus a slim case proof replace it.
- **Dropping case-level proof.** Rejected (2026-12-13): a known-bad round per case proves the case's graders together catch it, which per-grader examples do not.
- **AAA markers in `grade.ts`.** Rejected (2026-12-13): `// SETUP`, `// CHECK`, `// VERDICT` keep a grader from being mistaken for a test.
- **Configured graders (one generic grader taking options from the case).** Rejected (2026-12-13): the case would carry the logic, and the grader's name would stop saying what passes.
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
