# Evals

Headless evals of skills on plain [promptfoo](https://www.promptfoo.dev/docs/intro): one folder per skill under `evals/skills/`, one shared harness under `evals/harness/`. Design: [decision record 0003](../docs/decision-records/0003-evals-one-folder-per-skill-on-plain-promptfoo.md).

Words: a **case** is one test object (a message, a fixture, graders); a **fixture** is the folder a run starts from; a **grader** scores one output; a **labeled output** is an output with a known verdict; a **run** is one `npm run evals` call.

## Layout

```text
evals/
  harness/                      what promptfoo lacks; skill folders import it, never the reverse
    adapters/                   claude.ts, copilot.ts, fake.ts (+ fake-cli.sh): one per CLI
    promptfoo/                  cli.ts (npm run evals), provider.ts, judge-provider.ts
    report.pure.ts              the pass@3 / pass^3 report cli.ts prints and writes
    graders/{code,llm-judge,human}/   graders every skill may share
    phoenix/                    phoenix.sh, export.ts (npm run evals:export)
  .promptfoo/db/                git-ignored: the store promptfoo's viewer reads (npm run evals:view)
  skills/<skill>/               mirrors skills/<skill>/
    promptfooconfig.yaml        providers, prompt, repeat: 3, tracing
    cases/<suite>.json          promptfoo test objects: vars.fixture, assert, metadata.proof
    fixtures/<subject>-<state>/ files a run starts from, named for the state they set up
    graders/{code,llm-judge,human}/   this skill's graders, by kind; a grader's helpers (`*.pure.ts`) and
                                      its unit test (`<grader>.test.ts`) sit beside it
    labeled-outputs/            outputs with a known verdict, named for the behaviour they show
    results/<timestamp>-<run id>/     git-ignored: promptfoo.json, report.md, traces.json
```

A skill's own helpers (for example `questions.pure.ts` beside `cases/`) sit at the skill root as `*.pure.ts`. `evals/skills/layout.test.ts` checks the names, paths, proofs and rubric files. `evals/skills/refine/` is the full example; `evals/skills/fake-cli/` is the smallest.

## Run it

```bash
npm run evals -- refine                       # refine names claude and copilot: needs EVALS_LIVE=1
EVALS_LIVE=1 npm run evals -- refine          # real CLIs spend subscription runs; this opts in
EVALS_LIVE=1 npm run evals -- refine --ref 'a639531^1'   # compare two refs: two runs, one per ref
EVALS_LIVE=1 npm run evals -- refine --ref a639531
npm run evals -- refine --regrade             # score the last run's outputs again; no CLI call
EVALS_LIVE=1 npm run evals -- refine --filter-metadata suite=calibration    # one suite
EVALS_LIVE=1 npm run evals -- refine --filter-metadata id=CAL02 --filter-providers claude   # one case, one CLI
EVALS_LIVE=1 npm run evals -- refine --filter-metadata id=CAL01 --filter-providers 'copilot-claude-.*'   # one case, three Copilot models
EVALS_LIVE=1 npm run evals -- refine --filter-metadata id=CAL01 --filter-providers 'claude-claude-.*'    # one case, three Claude models
npm run evals -- fake-cli                     # the fake CLI: no subscription, no EVALS_LIVE
npm run evals:view                            # promptfoo's viewer on this repo's saved runs
```

- `<skill>` is the folder name under `evals/skills/`. The harness adds `--ref` and `--regrade`; every other argument goes to `promptfoo eval` as published: `--filter-metadata <key>=<value>` (`id`, `suite`), `--filter-pattern <regex>` (on case descriptions), `--filter-providers`, `--filter-first-n`, `--filter-failing <run>`.
- `--ref <git ref>` takes one ref; a second `--ref` is an error. To compare refs, run twice and read the two `report.md` files.
- `--ref <git ref>` is the commit the run installs the skill from (default `HEAD`); the harness resolves it to one SHA, so a commit made mid-run changes nothing.
- A real CLI without `EVALS_LIVE=1` fails at start. `EVALS_CLAUDE_BIN` or `EVALS_COPILOT_BIN` names a stand-in binary instead and lifts the guard for that CLI.
- Each case runs three times per CLI (`evaluateOptions.repeat: 3`). **pass@3**: some of the three rows pass. **pass^3**: all three pass. Read both; pass^3 is the one that says the behaviour is reliable. After every run, and after `--regrade`, `cli.ts` prints both per provider and case, overall and per grader, and writes the same table as `results/<run>/report.md` (`evals/harness/report.pure.ts` builds it from `promptfoo.json`).
- Scored runs are uncached. `--regrade` replays the last run's stored rows (output and metadata) without calling a CLI and without promptfoo's cache; tags its rows `regradedFrom=<run>`.
- Live Claude runs carry a 2-second SessionStart delay so the CLI's spans nest under the run's span. Tech debt: https://github.com/hancrafted/skills/issues/193.
- Permissions: Claude gets an allow-list; Copilot gets scoped `--allow-tool` rules. Neither gets allow-all or a bypass.

## Traces

Every run exports the CLI's own OpenTelemetry spans to promptfoo's receiver on `127.0.0.1:4318`; the harness stores them as `results/<run>/traces.json` (`{ runId, spans }`). The file is git-ignored: it holds prompts and user emails. Only one run holds port 4318 at a time.

Load a stored run into a local Phoenix, loopback only:

```bash
evals/harness/phoenix/phoenix.sh start          # Phoenix on http://127.0.0.1:6006 (uvx; data in ~/.phoenix)
npm run evals:export -- refine                  # the skill's latest run
npm run evals:export -- refine a1b2c3d4         # a run id or its results folder name
evals/harness/phoenix/phoenix.sh stop
```

The spans land in the Phoenix project named for the skill. Phoenix need not run during an eval. What each CLI exports: [harness/phoenix/README.md](harness/phoenix/README.md).

## Tests

`npm run verify` runs the fast tests: every grader on its labeled outputs, every metadata grader's unit test. `npm run test:slow` adds the ones that spawn the fake CLI, promptfoo, git and dependency-cruiser. Real CLIs run only with `EVALS_LIVE=1`.

## Add a skill

Goal: `evals/skills/<skill>/` with at least one case a person can read, and one code grader that reads the run's metadata. Touch nothing under `evals/harness/`.

1. **Commit the skill first, or pass `--ref`.** A run installs `skills/<skill>` from a git ref (default `HEAD`), not from your working tree. An uncommitted skill is not installed.
2. **Config.** `evals/skills/<skill>/promptfooconfig.yaml`, copied from `evals/skills/fake-cli/promptfooconfig.yaml`: a provider (`file://../../harness/promptfoo/provider.ts`) whose `config` holds `agent` (`claude`, `copilot` or `fake`) and `skill` (the folder under `skills/` to install; omit it when it equals the eval folder's name), and optionally `model` (passed to the CLI's `--model`) and `effort` (Copilot's `--reasoning-effort`: `none`, `minimal`, `low`, `medium`, `high`, `xhigh` or `max`; Claude's `--effort`: `low` to `max`; a level the CLI lacks, or any effort on `fake`, fails at start), a prompt (`'{{message}}'`), the `tracing` block, and `tests: file://cases/*.json`. Keep the `tracing` block exactly as in `fake-cli`, port included: the harness's receiver listens on `127.0.0.1:4318` (one port source: https://github.com/hancrafted/skills/issues/195). Keep `repeat: 3` for real CLIs. `agent: fake` runs the stand-in CLI: it echoes the first line of the installed skill's `SKILL.md` (`---`, the frontmatter fence) and of the fixture's `NOTE.md`, writes `out/result.md` and makes one `Write` tool call. It installs a real skill, so a toy eval sets `skill: refine`.
3. **Fixture.** `fixtures/<subject>-<state>/`, for example `note-present`. The name says the state it sets up. A case selects it with `vars.fixture`; the folder is copied over the run's workspace root. No company data, no secrets.
4. **Case.** `cases/<suite>.json` is a list of promptfoo test objects: `description`, `vars` (`message` plus `fixture`), `assert`, and `metadata` with `id`, `suite`, `why` and `proof`. The ID is a short code for the suite plus two digits (`CAL01`, `WF01`), the same code for every case of the file, and opens `description` (`CAL01 · an expired profile: …`); `suite` is the file name; `why` says in one sentence why the case exists, since JSON has no comments. Give a new case the next number and never reuse one: runs are compared by ID. `layout.test.ts` fails a case that breaks any of this.
5. **One code grader that reads metadata.** A file under `graders/code/`, named for what a passing run does, default-exporting `(output, context) => ({ pass, score, reason })` and referenced from `assert` as `{ "type": "javascript", "value": "file://graders/code/<name>.ts", "config": {...} }`. Type `context` as `GraderContext` from `evals/harness/metadata.pure.ts`: `context.metadata` carries `toolCalls` (`{ name, input }`), `files` (the files the run added or changed, by relative path), `exitCode`, `stderr`, `timedOut` and `toolCallsObserved`; `context.config` is the assertion's `config`. Lint caps a function's complexity at 7: split a grader into small helpers. Example: `evals/skills/refine/graders/code/workflow-dispatch-names-model.ts`. A grader that reads `toolCalls` must pass a skipped grade when `toolCallsObserved` is `false` (Copilot hides tool calls). A run that failed, timed out or printed nothing never reaches a grader.
6. **Prove it.** Labeled outputs prove output-text graders only: they are text, with no metadata. Two proofs, by what the grader reads:
   - An output-text grader: put one passing and one failing output in `labeled-outputs/` and list them as `metadata.proof: { "passes": ["<name>.md"], "fails": ["<name>.md"] }`. `layout.test.ts` runs every code grader of the case on both. A `fails` name must fail every code grader of the case; to hold one grader apart from the others, list `{ "output": "<name>.md", "grader": "file://graders/code/<name>.ts" }` (the grader as written in `assert`): only that grader must fail it, and the case's other graders are not checked on it.
   - A metadata grader: write a fast unit test beside it (`graders/code/<name>.test.ts`) that calls the grader with a hand-built `GraderContext` that passes and one that fails (a missing or wrong tool call, a missing file). `npm run verify` runs every `*.test.ts` beside a grader. Give its case `metadata.proof: { "passes": [], "fails": [] }` (the case holds only metadata graders, since every labeled output runs through every code grader of the case): every case with a `file://` code grader declares a proof, and `layout.test.ts` fails an empty one whose grader has no `<grader>.test.ts` beside it. Example: `evals/skills/fake-cli/graders/code/wrote-result.ts`.
7. **Run it.** `npm run evals -- <skill>` (add `EVALS_LIVE=1` for a real CLI; `results/` is git-ignored, leave it uncommitted), then `npm run verify` and `npm run test:slow`.

LLM-judge graders are Markdown rubrics in `graders/llm-judge/`, referenced as `file://` from `vars.rubric` and run by `llm-rubric`; human graders are instructions in `graders/human/` for promptfoo's viewer rating: each names the cases it applies to, and [harness/graders/human/viewer-rating.md](harness/graders/human/viewer-rating.md) says how to open the viewer and rate. Examples: `evals/skills/refine/`.
