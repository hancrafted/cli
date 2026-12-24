# Evals

Headless evals of skills on plain [promptfoo](https://www.promptfoo.dev/docs/intro): one folder per skill under `evals/skills/`, one shared harness under `evals/harness/`.

Words: a **case** is one test object (a message, a fixture, graders); a **fixture** is the folder a run starts from; a **grader** scores one output and lives in its own folder; an **example** is a small output a grader's test reads with a stated verdict; **not graded** is the verdict of a grader that could not see what it needs; a **case proof** is the known-good and known-bad **round** (one run's output, and for a metadata grader its tool calls and files) that show the case's graders catch what they should; a **run** is one `hancrafted eval` call; a **baseline** is a provider that runs the same cases without one skill, the **principle** under test.

## Layout

```text
evals/
  harness/                      what promptfoo lacks; skill folders import it, never the reverse
    proofs.test.ts              runs the proof rounds and fixture claims offline
    smoke/                      stand-in suite for hancrafted eval fake-cli
    adapters/                   claude.ts, copilot.ts, fake.ts (+ fake-cli.sh): one per CLI; copilot-judge.ts
    promptfoo/                  run.ts (hancrafted eval), provider-call.ts, judge-call.ts: the command and the processes its shims spawn
    report.pure.ts              the pass@3 / pass^3 report run.ts prints and writes
    graders/                    grader.types.ts (Grader), verdict.pure.ts (verdict, notGraded): the contract
    comparison-report.pure.ts  the report section that sets a baseline beside its partner
    graders/{code,llm-judge,human}/<name>/   graders every skill may share, shaped as below
    graders/lib/markdown-blocks.pure.ts      the paragraphs, list items and table rows of a written file
    graders/lib/reply-and-files.pure.ts      the shared assertion transform: the judge reads the reply and the changed files
    phoenix/                    phoenix.sh, export.ts (hancrafted eval export)
  .promptfoo/db/                git-ignored: the store promptfoo's viewer reads
  skills/<skill>/               the eval of the skill of that name
    promptfooconfig.yaml        providers, prompt, repeat: 3, tracing
    cases/<suite>/              one folder per suite
      <suite>.json              promptfoo test objects: vars.fixture, assert, metadata id, suite, why
      proof/                    the suite's case proof: proof.json and the rounds it names
    fixtures/fixtures.json      expected starting state and case IDs for each fixture
    fixtures/<subject>-<state>/ files a run starts from, named for the state they set up
    graders/<kind>/<name>/      one grader; <kind> is code, llm-judge or human; <name> says what a pass does
      grade.ts                  code: the entry (rubric.md for an LLM judge, instructions.md for a human)
      grade.test.ts             code: "passes when …" and "fails when …" cases, on examples/ and hand-built contexts
      examples/                 small outputs the test reads, only as much as the grader reads
    graders/lib/                helpers several graders share (`*.pure.ts`), each with its own test; not a grader
    results/<timestamp>-<run id>/     git-ignored: promptfoo.json, report.md, traces.json
```

Helpers several of a skill's graders share sit in `graders/lib/`, for example refine's round reader `graders/lib/round.pure.ts`. The optional `evl` ADR pack checks the layout, case IDs, fixture assignments, file coverage and grader references. Select it with `hancrafted adr sync --pack evl`. `evals/skills/refine/` is the full example; `evals/harness/smoke/` is the smallest.

### Fixture claims

`fixtures/fixtures.json` maps each fixture folder to its expected case IDs and claims. Write the assignments from the case intent, not by copying `vars.fixture`. EVL-003 checks both directions so swapping two valid folders fails offline.

```json
{
  "note-present": {
    "cases": ["ECHO01", "ECHO02"],
    "claims": [{ "kind": "content", "inputs": ["NOTE.md"], "text": "a saved note" }]
  }
}
```

Use paths relative to the fixture folder, with `/` separators and no empty, `.` or `..` segments. `content` checks that each input contains the expected text. `absence` checks that a path is missing. `comparison` names two fixture paths in `sides` and says which fixture holds the text in `heldBy`.

`derived` runs a supported skill check. `coverage.sh` checks the contents of the named spec. `phase.sh` checks which session file exists, not what it says. Name only the marker for the expected phase, such as `explore.md` for `Phase: explore`. Give that file a separate content or comparison claim. See [the refine claims](skills/refine/fixtures/fixtures.json) for all four forms.

## Run it

```bash
hancrafted eval refine                       # refine names claude and copilot: needs EVALS_LIVE=1
EVALS_LIVE=1 hancrafted eval refine          # real CLIs spend subscription runs; this opts in
EVALS_LIVE=1 hancrafted eval refine --ref 'a639531^1'   # compare two refs: two runs, one per ref
EVALS_LIVE=1 hancrafted eval refine --ref a639531
hancrafted eval refine --regrade             # score the last run's outputs again; no CLI call
EVALS_LIVE=1 hancrafted eval refine --filter-metadata suite=calibration    # one suite
EVALS_LIVE=1 hancrafted eval refine --filter-metadata id=CAL02 --filter-providers claude   # one case, one CLI
EVALS_LIVE=1 hancrafted eval refine --filter-metadata id=CAL01 --filter-providers 'copilot-claude-.*'   # one case, three Copilot models
EVALS_LIVE=1 hancrafted eval refine --filter-metadata id=CAL01 --filter-providers 'claude-claude-.*'    # one case, three Claude models
EVALS_LIVE=1 EVALS_JUDGE_AGENT=copilot hancrafted eval refine   # the llm-rubric judge runs on the Copilot CLI
hancrafted eval fake-cli                     # runs evals/harness/smoke unless evals/skills/fake-cli has a config
```

- `<skill>` is the folder name under `evals/skills/` of the repo `--repo` names (default: the current folder, which must hold `evals/skills`, and `skills/<skill>` unless the config installs a [collection](#install-a-collection-of-skills); this monorepo's is `packages/eval`). The harness adds `--ref`, `--regrade` and `--trace-content`; every other argument goes to `promptfoo eval` as published: `--filter-metadata <key>=<value>` (`id`, `suite`), `--filter-pattern <regex>` (on case descriptions), `--filter-providers`, `--filter-first-n`, `--filter-failing <run>`.
- A run in which no row ran exits 1 with `no row ran: ...`: filters that match no case or provider, or `--filter-failing <run>` on a run with no failed row.
- `--ref <git ref>` takes one ref; a second `--ref` is an error. To compare refs, run twice and read the two `report.md` files.
- `--ref <git ref>` is the commit the run installs the skill from (default `HEAD`); the harness resolves it to one SHA, so a commit made mid-run changes nothing. `report.md` opens with `Tested commit: <sha>`, followed, for a config with variants, by the [agent and judge](#run-a-suite-on-another-cli) lines. A `--regrade` names the commit its stored outputs came from, not today's `HEAD`, and ignores `--ref`.
- A real CLI without `EVALS_LIVE=1` fails at start. `EVALS_CLAUDE_BIN` or `EVALS_COPILOT_BIN` names a stand-in binary instead and lifts the guard for that CLI. The judge of an `llm-rubric` assertion needs the same opt-in for its own CLI, and is checked when it judges, so a refused judge errors the row. The stand-in variable of a CLI covers its agent and its judge alike. The guard looks only at the providers `--filter-providers` keeps, so `EVALS_CLAUDE_BIN=<stand-in> hancrafted eval refine -- --filter-providers '^claude$'` runs the real suite offline although its config also names Copilot.
- `EVALS_JUDGE_AGENT` names the CLI that runs the `llm-rubric` judge of a suite whose judge config names no `agent`: `claude` (the default) or `copilot`. Any other value fails at start. A suite that names an `agent` keeps it, see [Choose the judge](#choose-the-judge). A `--regrade` runs the judge again, so the variable applies there too.
- `hancrafted eval` looks for promptfoo in the project's `node_modules/.bin` and on `PATH`, and warns on stderr when its version is not `0.128.0`, the one it is built against. `hancrafted init` installs `promptfoo@0.128.0`, adds the `eval` script and the grader kit in `evals/harness/`, and seeds an `example` suite.
- Each case runs three times per CLI (`evaluateOptions.repeat: 3`). **pass@3**: some of the three rows pass. **pass^3**: all three pass. Read both; pass^3 is the one that says the behaviour is reliable. After every run, and after `--regrade`, `hancrafted eval` prints both per provider and case, overall and per grader, and writes the same table as `results/<run>/report.md` (`evals/harness/report.pure.ts` builds it from `promptfoo.json`). A config with a [baseline](#compare-with-a-run-without-the-principle) adds a comparison below it.
- Traces hold no prompt, response or tool content by default for Claude, and for Copilot unless its settings turn capture on. `--trace-content` turns it on for that run only (Claude: `OTEL_LOG_USER_PROMPTS`, `OTEL_LOG_ASSISTANT_RESPONSES`, `OTEL_LOG_TOOL_DETAILS`, `OTEL_LOG_TOOL_CONTENT` set to `1`; Copilot: `OTEL_INSTRUMENTATION_GENAI_CAPTURE_CONTENT=SPAN_ONLY`). The run prints a notice on stderr and ends `report.md` with a note; `run.json` records it. `--trace-content` cannot combine with `--regrade`. Copilot's user settings override `NO_CONTENT`: `telemetry.captureContent` and `telemetry.capture.{prompts,responses,toolArguments,toolOutput,policyDetail}` in `$COPILOT_HOME/settings.json` (default `~/.copilot/settings.json`) capture content whatever the run asks, and organization-managed settings override them in turn. When a run includes Copilot and one of those keys is `true` without `--trace-content`, the run warns on stderr and `report.md` names the keys; it does not refuse, since the harness cannot read managed settings and the warning is the honest limit. Without `--trace-content` the harness also drops `gen_ai.evaluation.explanation` (the grader's reason, up to 1024 characters) from the spans it writes to `traces.json`. `eval export` sends whatever `traces.json` holds.
- Scored runs are uncached. `--regrade` replays the last run's stored rows (output and metadata) without calling a CLI and without promptfoo's cache; tags its rows `regradedFrom=<run>`.
- In CI: the `eval-manual` init module writes `.github/workflows/eval.yml`, which starts only by hand (`workflow_dispatch` with a `skill` input and a `providers` filter), sets `EVALS_LIVE=1` and never runs on push, pull request or a schedule. It reads two repository secrets, `ANTHROPIC_API_KEY` for the claude provider and `COPILOT_GITHUB_TOKEN` for the copilot provider; add them under Settings, Secrets and variables, Actions. A secret reaches only the run step as an environment variable and nothing prints it. The `skill` input must match `^[a-z0-9][a-z0-9-]*$` and name a folder under `evals/skills`, and the `providers` input is limited to letters, digits and `._|()*+?-`, so neither can pass an option to `hancrafted eval`. The run uploads `results/<run>/report.md` as the `eval-report` artifact and never `traces.json`.
- The eval job runs under a GitHub environment named `evals`, and the repository secrets belong to that environment, not to the repository. Anyone who can push a branch can edit the workflow on it and read repository secrets, so the operator restricts the environment: Settings, Environments, `evals`, Deployment branches and tags, Selected branches, `main`. Without that policy the secrets are open to every contributor with write access.
- `COPILOT_GITHUB_TOKEN` should be a fine-grained personal access token with only the Copilot Requests permission and no repository access. `ANTHROPIC_API_KEY` should be a key kept for evals, with its own spend limit.
- Both secrets reach the one run step, so each provider process inherits both. The harness reads neither by name, so scoping a secret to the provider that needs it would need a change in the adapters.
- Permissions: Claude gets an allow-list; Copilot gets `--allow-tool` rules, with writes limited to `.scratch`, `docs` and the folders [`writable`](#let-an-eval-write-to-a-source-folder) adds. Neither gets allow-all or a bypass. Copilot 1.0.129 matches no rule that names a script's path, so its rule for the skill's scripts is `shell(bash:*)`, which allows any `bash` command. A run with a [collection](#install-a-collection-of-skills) gets no such rule.

## Install a collection of skills

A provider installs one skill (`skill`) or a folder of skills (`skills`), never both. Use a collection to see whether an agent picks the right skill among its neighbours.

```yaml
providers:
  - id: hancrafted:provider
    label: copilot
    config:
      agent: copilot
      skills:
        from: skills/principles   # relative to the git top level, not to the eval's repo
        except: [principle-shift-left]   # optional; skill folder names to leave out
```

- Each run takes `from` as it is at the tested commit and installs it with `npx --yes skills@1.9.1 add <folder> --skill '*' --copy`, with `DISABLE_TELEMETRY=1` and `DO_NOT_TRACK=1`. It needs `npx` on `PATH` and, until npm has cached the package, the network. An `except` name the folder does not hold at that commit fails the run's rows.
- `skills add` skips a skill it cannot read, for example one with invalid YAML in its frontmatter, and still exits 0. The harness therefore compares the installed skills with every subfolder of `from` that holds a `SKILL.md`, by the content of that file. A missing skill errors the row, which names its folder.
- Copilot reads them from `.agents/skills`, Claude and the fake agent from `.claude/skills`. A fixture must not carry that folder or `skills-lock.json`. Neither counts as a file the agent changed.
- Copilot gets an empty `COPILOT_HOME` inside the workspace, and neither `COPILOT_SKILLS_DIRS` nor `COPILOT_CUSTOM_INSTRUCTIONS_DIRS` from the shell, so it sees the collection and its own built-in skills and none of the operator's personal skills or instructions. It runs with `--output-format json`; the output is the last reply with text.
- The run metadata gains `skillCalls` (`{ name, is_error? }`), which promptfoo's `skill-used` and `not-skill-used` assertions read. A load that reports failure has `is_error: true` and does not count. Copilot's `toolCalls` then name the tools without their input, `toolCallsObserved` stays `false`, and no tool result is stored.
- The dirty-skill warning watches `from`.

```json
{ "assert": [{ "type": "skill-used", "value": "principle-shift-left" }] }
```

A case passes only when all three runs pass (pass^3), so one run that skips the load fails a `skill-used` case. Example: [skills/principle-shift-left](skills/principle-shift-left/promptfooconfig.yaml).

## Compare with a run without the principle

A provider with `baselineFor: <label>` is the baseline of the provider with that label. Both install a [collection](#install-a-collection-of-skills) from the same folder, and the baseline's `except` names one skill more. That skill is the one the report looks for; nothing else names it.

```yaml
providers:
  - id: hancrafted:provider
    label: with-shift-left
    config:
      agent: copilot
      skills:
        from: skills/principles
  - id: hancrafted:provider
    label: without-shift-left
    config:
      agent: copilot
      baselineFor: with-shift-left
      skills:
        from: skills/principles
        except: [principle-shift-left]
```

- Give both the same model and effort, so the skill is the only difference.
- Every provider of such a config needs a `label`. A `baselineFor` that names no provider, or names a baseline, stops the run before an agent starts. So do two baselines for one provider and a baseline that leaves out nothing more than its partner.
- Every case runs on both. A case that only asks whether the skill loads sets `"baseline": "skip"` in its `metadata`, and then runs on the providers with the skill. Do not use a test's own `providers` for this: promptfoo checks it against the providers `--filter-providers` keeps, so a baseline-only run would fail to load.
- `report.md` gains a section `## With and without <skill>`. Its first table has one line for each case that ran on both sides, and says what the two results show. A side passes a case when all of its runs pass.

  | What it shows | Meaning |
  | --- | --- |
  | `no difference shown` | both sides pass; the case does not show what the skill does |
  | `passes with <skill>, not without it` | only the side with the skill passes |
  | `passes without <skill>, not with it` | only the baseline passes |
  | `fails with and without <skill>` | neither side passes |
  | `no comparison: a run errored` | a run or its judge errored on one side, or a code grader threw |
  | `no comparison: a run was not graded` | a grader could not grade a run |
  | `no comparison: fewer than 3 runs on a side` | one or two runs do not show what an agent does reliably; keep `repeat: 3` |

- When one side passes and the other does not, but no run on the side with the skill loaded it, the cell adds `<skill> was never loaded, so at most its description can have had an effect`. The description is in every agent's context whether or not the skill is loaded.
- The second table lists every run of both sides with its verdict and whether the skill was loaded in that run.
- When `--filter-providers` leaves one side, the report says there is no comparison and lists that side's runs. `--filter-providers shift-left` matches both labels above; `'^with-shift-left$'` keeps only the side with the skill.
- A baseline row that fails its assertions does not fail the run when its partner ran as well. In a run of the baseline alone it does. A baseline row that errored does (a run or judge that failed, or a code grader that threw), as does any failure on the other side, and a promptfoo exit that no failed row explains.

## Check that a written record names a person

[`names-decision-maker-beside-risk`](harness/graders/code/names-decision-maker-beside-risk/grade.ts) is a shared code grader. It passes when a changed file states a risk and names one person in the same paragraph, list item or table row. It reads `metadata.files` only, never the reply.

```json
{
  "type": "javascript",
  "value": "file://../../harness/graders/code/names-decision-maker-beside-risk/grade.ts",
  "config": { "decisionMaker": "Noor", "risk": ["delet", "disappear"], "sources": ["docs/meeting-notes.md"] }
}
```

- `risk` lists the words or phrases that state the risk. One of them is enough, matched from the start of a word, whatever the case. List the fair paraphrases: a failing reason quotes what the grader looked for.
- `decisionMaker` matches as a whole word.
- `sources` names files of the fixture to leave unread, since they already hold the name beside the risk.
- A heading is a block of its own. Wrapped lines belong to their paragraph or item. A nested item is read together with the items it sits under, and never with its siblings. A table row does not include the header row.
- A run that changed no file fails, and the reason says so.
- It checks where the name stands, not what the sentence says about the person.

## Let an eval write to a source folder

Copilot may write only to `.scratch/` and `docs/` of the temporary workspace. An eval whose agent has to write code names the folders to add in its provider config:

```yaml
config:
  agent: copilot
  writable: [src]
```

- Each name is a plain folder relative to the workspace, such as `src` or `app/lib`. An absolute path, `.`, `..` or a pattern stops the run before an agent starts.
- Give every provider of the eval the same list, or the runs differ in more than the skill.
- Claude Code has no folder limit on writes, so the setting changes nothing there.

## Run a suite on another CLI

A suite's config may name variants under one top-level key. Each variant says which agent and judge take the place of the ones the providers and judges name:

```yaml
variants:
  claude:
    agent: { agent: claude, model: claude-sonnet-5-6, effort: medium }
    judge: { agent: claude, model: claude-opus-5-6 }
```

```bash
hancrafted eval principle-shift-left                              # the providers and judges as written: Copilot
EVALS_LIVE=1 hancrafted eval principle-shift-left --variant claude   # the same cases on Claude Code
```

- The harness applies the variant and removes `variants` before promptfoo reads the config. Without `--variant` nothing reads it, so the plain command never starts the variant's CLI.
- `agent` replaces `agent`, `model` and `effort` of every `hancrafted:provider`, and `judge` does the same for every `hancrafted:judge`. A value the variant leaves out is dropped, not kept from the other CLI. Everything else (skills, baseline, `writable`, cases, graders) stays, so the two runs differ in the CLIs only.
- A config with a judge needs `judge` in its variant. A name the config does not declare stops the run before an agent starts.
- `--regrade` grades under the variant the stored run had and refuses `--variant`.
- For a config that declares `variants`, `report.md` names the CLI, model and effort of the agents and of the judges under the tested commit. Name providers for what they are (`with-shift-left`), not for a CLI, so the names stay true under a variant.

A variant brings its own judge, and a judge has to earn its verdicts. Behaviour verdicts count only once the person whose judgment the judge stands in for has confirmed the labels of the samples and the judge matches every one of them. Check the judge of a variant against the samples before you use its verdicts:

```bash
EVALS_LIVE=1 npm run test:live -- principle-shift-left/graders/llm-judge   # the judge as written: Copilot
EVALS_LIVE=1 EVALS_JUDGE_VARIANT=claude npm run test:live -- principle-shift-left/graders/llm-judge   # the judge of the variant claude
```

`EVALS_JUDGE_VARIANT` names a variant of the suite's config. A name the config does not declare, or a variant without a judge, fails the test before any judge starts.

## Choose the judge

The judge is the `agent` in the `config` of `hancrafted:judge`, else the one `EVALS_JUDGE_AGENT` names, else Claude Code:

```yaml
defaultTest:
  options:
    provider:
      id: hancrafted:judge
      config:
        agent: copilot # claude or copilot; leave it out to let EVALS_JUDGE_AGENT choose
        model: claude-opus-5.5
```

The same model name works for both judges: on Copilot, `sonnet`, `opus` and `haiku` become `claude-sonnet-5.5`, `claude-opus-5.5` and `claude-haiku-5.5`, and any other name is passed as written.

The Copilot judge runs with no tools and no custom instructions, in an empty temporary `COPILOT_HOME` and working folder that are removed afterwards, without `COPILOT_SKILLS_DIRS` and `COPILOT_CUSTOM_INSTRUCTIONS_DIRS`, and reads its prompt on stdin. Both judges have 5 minutes.

A judge reads only the final reply. To show it what the agent did to the files as well, name the shared transform on the assertion:

```json
{
  "type": "llm-rubric",
  "value": "{{rubric}}",
  "transform": "file://../../harness/graders/lib/reply-and-files.pure.ts:replyAndFiles"
}
```

The path is relative to the eval folder. Keep the `:replyAndFiles` suffix: without it promptfoo reads the file as text while it loads the cases, and the row errors with `Cannot use import statement outside a module`. The transform starts every line of the reply and of each file with `| `, so their text cannot pass for a heading or delimiter around them, and it says when no file changed. It names each file the agent removed, so a `git mv` shows as one removed and one added. The text of a file over 256 KiB is not shown: the transform names such a file when the agent added it or it grew that large in the run, and stays silent about one that was that large before. A run stored before the harness recorded removed files says so on `--regrade`. The Claude judge takes its prompt as one argument, so very large files can exceed the operating system's limit there. `hancrafted init` installs the transform with the grader kit.

## Traces

Every run exports the CLI's own OpenTelemetry spans to promptfoo's receiver on `127.0.0.1` at a free port the run picks for itself; the harness stores them as `results/<run>/traces.json` (`{ runId, spans }`). The file is git-ignored: it holds prompts and user emails. Runs hold different ports, so any number of runs, in one checkout or in several, run at once.

Claude exports through its beta tracing (`ENABLE_BETA_TRACING_DETAILED` and `BETA_TRACING_ENDPOINT`), which a headless run starts before its first prompt. The standard OTLP path waits for the remote managed settings fetch under a claude.ai login, so the run's first span is never recorded and the spans after it land in traces promptfoo does not keep. The beta path also sends Claude's events, which promptfoo stores as spans named after the event (`api_request`, `tool_result`, `user_prompt` and others). The harness drops every telemetry variable the shell exports (`OTEL_*`, `COPILOT_OTEL_*`, `CLAUDE_CODE_ENABLE_TELEMETRY` and the tracing switches) before it starts an agent, so the shell cannot send a run's spans elsewhere or turn on more content. Claude also gets `OTEL_METRICS_EXPORTER=none`, `OTEL_LOGS_EXPORTER=none` and `OTEL_LOG_USER_PROMPTS`, `OTEL_LOG_ASSISTANT_RESPONSES`, `OTEL_LOG_TOOL_DETAILS` and `OTEL_LOG_TOOL_CONTENT` set to `0` unless the run passes `--trace-content`: the prompt and the response show as `<REDACTED>`, and no span holds the system prompt, model output, tool input or tool output. `.audit/u5g-d1-root-cause.md` holds the evidence.

Load a stored run into a local Phoenix, loopback only:

```bash
evals/harness/phoenix/phoenix.sh start          # Phoenix on http://127.0.0.1:6006 (uvx; data in ~/.phoenix)
hancrafted eval export refine                  # the newest finished run (holds promptfoo.json); fails naming the run if it stored no traces.json
hancrafted eval export refine a1b2c3d4         # a run id or its results folder name
evals/harness/phoenix/phoenix.sh stop
```

The spans land in the Phoenix project named for the skill. Phoenix need not run during an eval. What each CLI exports: [harness/phoenix/README.md](harness/phoenix/README.md).

## Tests

`npm run gate` runs the EVL rules and fast tests. Each `grade.test.ts` checks its own examples and hand-built contexts. `harness/proofs.test.ts` runs each case’s code graders on both proof rounds and checks the fixture claims. Offline rubric tests check the target text independently of the live judge. The slow lane (`vitest.slow.config.ts`, 60 s for each test and each hook) adds the ones that spawn the fake CLI, promptfoo and git. Tests against real CLIs or services sit in `*.live.test.ts` and run only by `EVALS_LIVE=1 npm run test:live`, never in the gate, the slow lane or CI; without `EVALS_LIVE=1` it refuses to start.

## Evaluate another principle

A principle's eval needs no change under `evals/harness/`. Make `evals/skills/<principle>/` as in [Add a skill](#add-a-skill), and copy from [principle-shift-left](skills/principle-shift-left/promptfooconfig.yaml):

- two providers that install `skills/principles`, one of them without the principle and naming the other as its [baseline partner](#compare-with-a-run-without-the-principle);
- one suite per question: does the agent load the principle (`skill-used`, `not-skill-used`, with `"baseline": "skip"`), does it keep an invariant (a code grader), does it behave differently (an LLM judge with labelled samples);
- [`writable`](#let-an-eval-write-to-a-source-folder) when the agent has to write code, and [`variants`](#run-a-suite-on-another-cli) when it should also run on a second CLI.

`evals/harness/promptfoo/second-principle.slow.test.ts` builds such an eval in a temporary project and runs it with the stand-in agent.

## Add a skill

Goal: `evals/skills/<skill>/` with at least one case a person can read, and one code grader that reads the run's metadata. Touch nothing under `evals/harness/`.

1. **Commit the skill first, or pass `--ref`.** A run installs `skills/<skill>`, or the collection, from a git ref (default `HEAD`), not from your working tree. An uncommitted skill is not installed.
2. **Config.** `evals/skills/<skill>/promptfooconfig.yaml`, copied from `evals/harness/smoke/promptfooconfig.yaml`: a provider (`id: hancrafted:provider`; the older `file://../../harness/promptfoo/provider.ts` still works, and `hancrafted:judge` is the id of the `llm-rubric` judge, see [Choose the judge](#choose-the-judge)) whose `config` holds `agent` (`claude`, `copilot` or `fake`) and either `skill` (the folder under `skills/` to install; omit it when it equals the eval folder's name) or `skills` (a [collection](#install-a-collection-of-skills)), and optionally `writable` ([extra write folders](#let-an-eval-write-to-a-source-folder)), `model` (passed to the CLI's `--model`) and `effort` (Copilot's `--reasoning-effort`: `none`, `minimal`, `low`, `medium`, `high`, `xhigh` or `max`; Claude's `--effort`: `low` to `max`; a level the CLI lacks, or any effort on `fake`, fails at start), a prompt (`'{{message}}'`), the `tracing` block, and `tests: file://cases/*/*.json`. Keep the `tracing` block exactly as in `fake-cli`, with no `port`: the harness sets the receiver's port per run in the run's copy of the config (`harness/promptfoo/run-config.pure.ts`) and hands the same port to the CLI as `OTEL_EXPORTER_OTLP_ENDPOINT` (`harness/traces/export-environment.pure.ts`). Keep `repeat: 3` for real CLIs. `agent: fake` runs the stand-in CLI: it echoes the first line of the installed skill's `SKILL.md` (`---`, the frontmatter fence) and of the fixture's `NOTE.md`, writes `out/result.md` and makes one `Write` tool call. It installs a real skill, so a toy eval sets `skill: refine`.
3. **Fixture.** `fixtures/<subject>-<state>/`, for example `note-present`. The name says the state it sets up. A case selects it with `vars.fixture`; the folder is copied over the run's workspace root. Record the intended case IDs independently in `fixtures/fixtures.json`. Give every file, including hidden files, a content, comparison or derived claim. An absence claim checks a missing path and cannot cover a present file. No company data, no secrets.
4. **Case.** `cases/<suite>/<suite>.json` is a list of promptfoo test objects: `description`, `vars` (`message` plus `fixture`), `assert`, and `metadata` with `id`, `suite` and `why`. The ID is a short code for the suite plus two digits (`CAL01`, `WF01`), the same code for every case of the file, and opens `description` (`CAL01 · an expired profile: …`); `suite` is the file name, which is also its folder's name; `why` says in one sentence why the case exists, since JSON has no comments. Give a new case the next number and never reuse one: runs are compared by ID. EVL-001 and EVL-002 reject a case that breaks any of this, a case file loose in `cases/`, a suite folder without its case file, and a case file named for another suite.
5. **One code grader.** A folder `graders/code/<name>/`, referenced from `assert` as `{ "type": "javascript", "value": "file://graders/code/<name>/grade.ts", "config": {...} }`. Example: `evals/skills/refine/graders/code/asks-workflow/`.
   - **Name.** `<name>` says what a passing output does, verb first, kebab-case, with no `not-` or `no-` word: `skips-profile-questions`, not `does-not-ask-profile`. Exemption: the refine graders named `workflow-…` keep that prefix until the domain-modeling Session renames "workflow" (#204, Out of Scope).
   - **Contract.** `grade.ts` default-exports a function typed `Grader` from `evals/harness/graders/grader.types.ts`: `(output, context) => Verdict`. Only `verdict(pass, reason)` and `notGraded(reason)` from `evals/harness/graders/verdict.pure.ts` build a `Verdict`; `tsc` rejects any other result, and lint rejects an `as Verdict` assertion outside that file. `context.metadata` (`GraderContext`, `evals/harness/metadata.pure.ts`) carries `toolCalls` (`{ name, input }`), `skillCalls` (collection runs only), `files` (the files the run added or changed, by relative path), `removedFiles` (the paths it removed), `unshownFiles` (the paths it added or changed whose text is over 256 KiB or unreadable, so not in `files`), `changedRefs` (the full names of the git refs the run created, moved or deleted), `exitCode`, `stderr`, `timedOut` and `toolCallsObserved`; `removedFiles`, `unshownFiles` and `changedRefs` are absent from a run stored before they existed, so a re-grade of it lacks them. `context.config` is the assertion's `config`.
   - **Markers.** The body holds no comment (HCODE-003): name the steps as constants or helpers. Lint caps a function's complexity at 7: name the steps as small constants or helpers.
   - **Not graded.** When the grader cannot see what it reads (a grader of `toolCalls` when `toolCallsObserved` is `false`: Copilot hides tool calls), it returns `notGraded(reason)`: promptfoo records `pass: true`, a reason starting `not graded:` and `metadata.outcome: 'not-graded'`, and `report.md` counts the row outside pass@3 and pass^3. A row is not graded when every grader of it is not graded. Never set `weight: 0` on an assertion: promptfoo forces `pass: true` on a weight-0 assertion (`applyAssertionWeight` in `node_modules/promptfoo/dist/src/evaluator-*.js`), so it can never fail a row, and EVL-002 rejects it in a case file. A run that failed, timed out or printed nothing never reaches a grader.
   - **Test.** `grade.test.ts` has the three top-level blocks `success cases`, `failure cases` and `edge cases` (HTEST-002 §1), each holding one `describe` named for the grader, and every case, `.each` ones included, opens "passes when" or "fails when", at least one of each. It runs the grader on each file in `examples/`, which it names as a whole quoted string (`example('asks-concerns-only.md')`), and on hand-built contexts. Each kind has its legal tests in its folder: `grade.test.ts` for code, `rubric.test.ts` plus `rubric.live.test.ts` for an LLM judge, `instructions.test.ts` for a human grader. EVL-004 rejects a folder without its entry, its test or examples, any other file in it, a name with a `not-` or `no-` word, a case that opens otherwise and an example no test reads.
6. **Prove the case.** Each case with a `file://` code grader needs a case proof in `cases/<suite>/proof/`: `proof.json` maps the case ID to one known-good round and one known-bad round stored beside it, `{ "CAL01": { "good": "CAL01.good.md", "bad": "CAL01.bad.md" } }`. A round is a `.md` file holding the output text; for a metadata grader it is a `.json` file `{ "output": "", "metadata": { "toolCalls": [...], "toolCallsObserved": true, "files": {...} } }` (the fields of `RunMetadata`). `harness/proofs.test.ts` runs every code grader, including those nested in `assert-set` groups. All must pass the known-good round, and at least one must fail the known-bad round. A `not-graded` verdict counts as neither. The test rejects a case with a code grader and no entry, an entry for no case, a missing round and a round no entry names. Case files hold no proof and no reference to a round or an example. Each grader's own `examples/` (step 5) prove that grader alone. Share a round between cases only when each relies on all of it; otherwise give every case its own.
7. **Run it.** `hancrafted eval <skill>` (add `EVALS_LIVE=1` for a real CLI; `results/` is git-ignored, leave it uncommitted), then `npm run gate`.

A rubric that judges what an agent did takes labelled samples: each example is a JSON file `{ "label": { "status": "proposed", "verdict": "pass", "why": "..." }, "did": "...", "output": "the reply", "metadata": { "files": {...}, "removedFiles": [] } }`. The live test judges each through the [reply-and-files transform](#choose-the-judge), as it judges a real run, and fails when the judge misses one label. A label stays `proposed` until the person whose judgment the judge stands in for confirms it. Examples: `evals/skills/principle-shift-left/graders/llm-judge/`.

An LLM-judge grader is a folder `graders/llm-judge/<name>/` with its rubric, `rubric.md`, referenced as `file://` from `vars.rubric` and run by `llm-rubric`, and `examples/`: `rubric.test.ts` checks the rubric and its wiring in the gate, and `rubric.live.test.ts` runs the judge on the examples (`EVALS_LIVE=1 npm run test:live`); `report.md` names it for its folder. A human grader is a folder `graders/human/<name>/` with `instructions.md` for promptfoo's viewer rating, `examples/` and `instructions.test.ts`: each names the cases it applies to, and [harness/human-rating.md](harness/human-rating.md) says how to open the viewer and rate. Examples: `evals/skills/refine/`.
