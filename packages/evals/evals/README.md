# Evals

Headless evals of skills on plain [promptfoo](https://www.promptfoo.dev/docs/intro): one folder per skill under `evals/skills/`, one shared harness under `evals/harness/`.

Words: a **case** is one test object (a message, a fixture, graders); a **fixture** is the folder a run starts from; a **grader** scores one output and lives in its own folder; an **example** is a small output a grader's test reads with a stated verdict; **not graded** is the verdict of a grader that could not see what it needs; a **case proof** is the known-good and known-bad **round** (one run's output, and for a metadata grader its tool calls and files) that show the case's graders catch what they should; a **run** is one `hancrafted evals` call.

## Layout

```text
evals/
  harness/                      what promptfoo lacks; skill folders import it, never the reverse
    proofs.test.ts              runs the proof rounds and fixture claims offline
    smoke/                      stand-in suite for hancrafted evals fake-cli
    workspace-agent.ts          installs the skill, runs one agent through the AgentHarness port and reports what changed
    promptfoo/                  run.ts (hancrafted evals), provider-call.ts, judge-call.ts: the command and the processes its shims spawn
    report.pure.ts              the pass@3 / pass^3 report run.ts prints and writes
    graders/                    grader.types.ts (Grader), verdict.pure.ts (verdict, notGraded): the contract
    graders/{code,llm-judge,human}/<name>/   graders every skill may share, shaped as below
    phoenix/                    phoenix.sh, export.ts (hancrafted evals export)
  .promptfoo/db/                git-ignored: the store promptfoo's viewer reads
  skills/<skill>/               mirrors skills/<skill>/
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

`derived` runs a supported skill check. `coverage.sh` checks the contents of the named spec. `phase.sh` checks which session file exists, not what it says. Name only the marker for the expected phase, such as `explore.md` for `Phase: explore`. Give that file a separate content or comparison claim. See [the refine claims](../../../evals/skills/refine/fixtures/fixtures.json) for all four forms.

## Run it

```bash
hancrafted evals refine                       # refine names real CLIs only: needs EVALS_LIVE=1
EVALS_LIVE=1 hancrafted evals refine          # real CLIs spend subscription runs; this opts in
EVALS_LIVE=1 hancrafted evals refine --ref 'a639531^1'   # compare two refs: two runs, one per ref
EVALS_LIVE=1 hancrafted evals refine --ref a639531
hancrafted evals refine --regrade             # score the last run's outputs again; no CLI call
EVALS_LIVE=1 hancrafted evals refine --filter-metadata suite=calibration    # one suite
EVALS_LIVE=1 hancrafted evals refine --filter-metadata id=CAL02 --filter-providers claude   # one case, one CLI
EVALS_LIVE=1 hancrafted evals refine --filter-metadata id=CAL01 --filter-providers 'copilot-claude-.*'   # one case, three Copilot models
EVALS_LIVE=1 hancrafted evals refine --filter-metadata id=CAL01 --filter-providers 'claude-claude-.*'    # one case, three Claude models
EVALS_LIVE=1 hancrafted evals refine --filter-metadata suite=calibration --filter-providers '^codex-gpt-6.1-terra-medium$'   # one suite on Codex
EVALS_LIVE=1 hancrafted evals refine --filter-metadata suite=calibration --filter-providers '^antigravity-gemini-helium-medium$'   # one suite on Antigravity
EVALS_LIVE=1 EVALS_JUDGE_AGENT=copilot hancrafted evals refine   # the llm-rubric judge runs on the Copilot CLI
hancrafted evals fake-cli                     # runs evals/harness/smoke unless evals/skills/fake-cli has a config; the repo needs skills/sample-skill
```

- `<skill>` is the folder name under `evals/skills/` of the repo `--repo` names (default: the current folder, which must hold the suite and `skills/<skill>`). The harness adds `--ref`, `--regrade` and `--trace-content`; of the options of `promptfoo eval` it takes only these seven, each with one value: `--filter-metadata <key>=<value>` (`id`, `suite`), `--filter-providers <regex>`, `--filter-pattern <regex>` (on case descriptions), `--filter-first-n <number>`, `--filter-failing <run>`, `--repeat <number>` and `--max-concurrency <number>`. Only `--filter-metadata` may be repeated, and a case must then match every one. Every other option, a second word and `--` end with exit code 2, so whoever may start an eval cannot make promptfoo load code from another file or share results. A lasting setting belongs in the `promptfooconfig.yaml` of the suite.
- **Suites in another folder.** `evals.suiteFolders` in `hancrafted.config.yaml` names the folders that hold suites, and each folder in them is one suite. Each name ends with a slash and takes no wildcard. The default is `[evals/skills/]`, and your list replaces it:

  ```yaml
  evals:
    suiteFolders: [suites/, packages/shop/suites/]
  ```

  `hancrafted evals <skill>` and `hancrafted evals export <skill>` look for `<skill>` in each of them, and exit with 2 when two of them hold a suite of that name. The skill still comes from `skills/<skill>`. Add the `results/` folders of these suites to `.gitignore` yourself. The `evl` ADR pack finds such a suite by its `promptfooconfig.yaml`, so it does not see a suite there that lacks the file.
- A run in which no row ran exits 1 with `no row ran: ...`: filters that match no case or provider, or `--filter-failing <run>` on a run with no failed row.
- Exit code 2 means a wrong call or a wrong config, such as an option that is not allowed, an unknown suite, ref, judge or stored run, or a real CLI without `EVALS_LIVE=1`. Exit code 3 means that promptfoo, Phoenix, git or the disk failed.
- `--ref <git ref>` takes one ref; a second `--ref` is an error. To compare refs, run twice and read the two `report.md` files.
- `--ref <git ref>` is the commit the run installs the skill from (default `HEAD`); the harness resolves it to one SHA, so a commit made mid-run changes nothing.
- A real CLI without `EVALS_LIVE=1` fails at start. `EVALS_CLAUDE_BIN`, `EVALS_COPILOT_BIN`, `EVALS_ANTIGRAVITY_BIN` or `EVALS_CODEX_BIN` names a stand-in binary instead and lifts the guard for that CLI. The guard looks only at the providers `--filter-providers` keeps, so `EVALS_CLAUDE_BIN=<stand-in> hancrafted evals refine --filter-providers '^claude$'` runs the real suite offline although its config also names Copilot.
- `EVALS_JUDGE_AGENT` names the CLI that runs the `llm-rubric` judge: `claude` (the default) or `copilot`. Any other value fails at start. The judge's config names the same model for both: on Copilot, `sonnet`, `opus` and `haiku` become `claude-sonnet-5.5`, `claude-opus-5.5` and `claude-haiku-5.5`, and any other name is passed as written. The `EVALS_LIVE=1` guard and the stand-in binary are those of the CLI the variable names, checked at each judge call, not at start. A `--regrade` runs the judge again, so the variable applies there too.
- `hancrafted evals` looks for promptfoo in the project's `node_modules/.bin` and on `PATH`, and warns on stderr when its version is not `0.128.0`, the one it is built against. `hancrafted init` installs `promptfoo@0.128.0`, adds the `eval` script and the grader kit in `evals/harness/`, and seeds an `example` suite.
- Each case runs three times per CLI (`evaluateOptions.repeat: 3`). **pass@3**: some of the three rows pass. **pass^3**: all three pass. Read both; pass^3 is the one that says the behaviour is reliable. After every run, and after `--regrade`, `hancrafted evals` prints both per provider and case, overall and per grader, and writes the same table as `results/<run>/report.md` (`evals/harness/report.pure.ts` builds it from `promptfoo.json`).
- The harness collects no spans from Antigravity and Codex: their tool calls are in the row's metadata, and `traces.json` holds only promptfoo's own spans for them.
- A prompt that opens with `/<skill>` reaches Codex as `$<skill>`, the way Codex names a skill. The other CLIs get it as written, and `promptfoo.json` stores the prompt as written for every CLI.
- Traces hold no prompt, response or tool content by default for Claude, and for Copilot unless its settings turn capture on. `--trace-content` turns it on for that run only (Claude: `OTEL_LOG_USER_PROMPTS`, `OTEL_LOG_ASSISTANT_RESPONSES`, `OTEL_LOG_TOOL_DETAILS`, `OTEL_LOG_TOOL_CONTENT` set to `1`; Copilot: `OTEL_INSTRUMENTATION_GENAI_CAPTURE_CONTENT=SPAN_ONLY`). The run prints a notice on stderr and ends `report.md` with a note; `run.json` records it. `--trace-content` cannot combine with `--regrade`. Copilot's user settings override `NO_CONTENT`: `telemetry.captureContent` and `telemetry.capture.{prompts,responses,toolArguments,toolOutput,policyDetail}` in `$COPILOT_HOME/settings.json` (default `~/.copilot/settings.json`) capture content whatever the run asks, and organization-managed settings override them in turn. When a run includes Copilot and one of those keys is `true` without `--trace-content`, the run warns on stderr and `report.md` names the keys; it does not refuse, since the harness cannot read managed settings and the warning is the honest limit. Without `--trace-content` the harness also drops `gen_ai.evaluation.explanation` (the grader's reason, up to 1024 characters) from the spans it writes to `traces.json`. `evals export` sends what `traces.json` holds and adds each run's prompts and replies from `promptfoo.json`.
- Scored runs are uncached. `--regrade` replays the last run's stored rows (output and metadata) without calling a CLI and without promptfoo's cache; tags its rows `regradedFrom=<run>`.
- In CI: the `eval-manual` init module writes `.github/workflows/eval.yml`, which starts only by hand (`workflow_dispatch` with a `skill` input and a `providers` filter), sets `EVALS_LIVE=1` and never runs on push, pull request or a schedule. It reads two repository secrets, `ANTHROPIC_API_KEY` for the claude provider and `COPILOT_GITHUB_TOKEN` for the copilot provider; add them under Settings, Secrets and variables, Actions. A secret reaches only the run step as an environment variable and nothing prints it. The `skill` input must match `^[a-z0-9][a-z0-9-]*$` and name a folder under `evals/skills`, and the `providers` input is limited to letters, digits and `._|()*+?-`, so neither can pass an option to `hancrafted evals`. The run uploads `results/<run>/report.md` as the `eval-report` artifact and never `traces.json`.
- The eval job runs under a GitHub environment named `evals`, and the repository secrets belong to that environment, not to the repository. Anyone who can push a branch can edit the workflow on it and read repository secrets, so the operator restricts the environment: Settings, Environments, `evals`, Deployment branches and tags, Selected branches, `main`. Without that policy the secrets are open to every contributor with write access.
- `COPILOT_GITHUB_TOKEN` should be a fine-grained personal access token with only the Copilot Requests permission and no repository access. `ANTHROPIC_API_KEY` should be a key kept for evals, with its own spend limit.
- Both secrets reach the one run step, so each provider process inherits both. The harness reads neither by name, so scoping a secret to the provider that needs it would need a change in `packages/host/src/lib/agent-harness/`.
- Permissions: Claude gets an allow-list; Copilot gets `--allow-tool` rules, with writes limited to `.scratch` and `docs`. Neither gets allow-all or a bypass. Copilot 1.0.129 matches no rule that names a script's path, so its rule for the skill's scripts is `shell(bash:*)`, which allows any `bash` command.
- Permissions on Antigravity (`agy`) and Codex come from each CLI's own sandbox. A command can write in the workspace and the temporary folders, `.git` is read-only and there is no network. This is wider than Copilot's `.scratch` and `docs` inside the workspace, and narrower outside it. Codex runs with `--sandbox workspace-write` and never asks for more. Antigravity runs with `toolPermission: proceed-in-sandbox`, and the harness writes `.agents/hooks.json` into the workspace to refuse a command that asks to bypass the sandbox. Without that hook, the allow rules in your own `~/.gemini` settings apply and let such a command out.
- Personal configuration: Claude reads project and local settings only. Codex skips your `config.toml`, rules, connectors, plugins, hooks and memories, but still lists the skills in `~/.agents/skills`. Antigravity 1.6.5 has no switch for personal skills, plugins and hooks, so they load in every run. Turn a plugin hook off with its own variable, for example `PSTACK_SESSION_HOOK=off hancrafted evals refine`.

## Traces

Every run exports the CLI's own OpenTelemetry spans to promptfoo's receiver on `127.0.0.1` at a free port the run picks for itself; the harness stores them as `results/<run>/traces.json` (`{ runId, spans }`). The file is git-ignored: it holds prompts and user emails. Runs hold different ports, so any number of runs, in one checkout or in several, run at once.

Claude exports through its beta tracing (`ENABLE_BETA_TRACING_DETAILED` and `BETA_TRACING_ENDPOINT`), which a headless run starts before its first prompt. The standard OTLP path waits for the remote managed settings fetch under a claude.ai login, so the run's first span is never recorded and the spans after it land in traces promptfoo does not keep. The beta path also sends Claude's events, which promptfoo stores as spans named after the event (`api_request`, `tool_result`, `user_prompt` and others). The harness drops every telemetry variable the shell exports (`OTEL_*`, `COPILOT_OTEL_*`, `CLAUDE_CODE_ENABLE_TELEMETRY` and the tracing switches) before it starts an agent, so the shell cannot send a run's spans elsewhere or turn on more content. Claude also gets `OTEL_METRICS_EXPORTER=none`, `OTEL_LOGS_EXPORTER=none` and `OTEL_LOG_USER_PROMPTS`, `OTEL_LOG_ASSISTANT_RESPONSES`, `OTEL_LOG_TOOL_DETAILS` and `OTEL_LOG_TOOL_CONTENT` set to `0` unless the run passes `--trace-content`: the prompt and the response show as `<REDACTED>`, and no span holds the system prompt, model output, tool input or tool output. `packages/evals/docs/reports/claude-tracing.md` holds the evidence.

Load a stored run into a local Phoenix, loopback only:

```bash
evals/harness/phoenix/phoenix.sh start          # Phoenix on http://127.0.0.1:6006 (uvx; data in ~/.phoenix)
hancrafted evals export refine                  # the newest finished run (holds promptfoo.json); fails naming the run if it stored no traces.json
hancrafted evals export refine a1b2c3d4         # a run id or its results folder name
evals/harness/phoenix/phoenix.sh stop
```

The spans land in the Phoenix project named for the skill. Phoenix need not run during an eval.

The export adds the text of each run, which `promptfoo.json` holds, with or without `--trace-content`: the prompt and the reply of the skill run on the provider's span, and the judge's full prompt, verdict and reason on the span `grader provider agent:<cli>-judge`. Phoenix keeps the first copy of a span: to add the text to a run it already holds, delete that run's traces in Phoenix, then export again. What each CLI exports: [harness/phoenix/README.md](harness/phoenix/README.md).

## Tests

`npm run gate` runs the EVL rules and fast tests. Each `grade.test.ts` checks its own examples and hand-built contexts. `harness/proofs.test.ts` runs each case’s code graders on both proof rounds and checks the fixture claims. Offline rubric tests check the target text independently of the live judge. The slow lane (`vitest.slow.config.ts`, 60 s for each test and each hook) adds the ones that spawn the fake CLI, promptfoo and git. Tests against real CLIs or services sit in `*.live.test.ts` and run only by `EVALS_LIVE=1 npm run test:live`, never in the gate, the slow lane or CI; without `EVALS_LIVE=1` it refuses to start.

## Add a skill

Goal: `evals/skills/<skill>/` with at least one case a person can read, and one assertion on the run's metadata: a built-in one or a code grader. Touch nothing under `evals/harness/`.

1. **Commit the skill first, or pass `--ref`.** A run installs `skills/<skill>` from a git ref (default `HEAD`), not from your working tree. An uncommitted skill is not installed.
2. **Config.** `evals/skills/<skill>/promptfooconfig.yaml`, copied from `evals/harness/smoke/promptfooconfig.yaml`: a provider (`id: hancrafted:provider`; the older `file://../../harness/promptfoo/provider.ts` still works, and `hancrafted:judge` is the id of the `llm-rubric` judge) whose `config` holds `agent` (`claude`, `copilot`, `antigravity`, `codex` or `fake`) and `skill` (the folder under `skills/` to install; omit it when it equals the eval folder's name), and optionally `model` (passed to the CLI's `--model`) and `effort` (Copilot's `--reasoning-effort`: `none`, `minimal`, `low`, `medium`, `high`, `xhigh` or `max`; Claude's `--effort`: `low` to `max`; Antigravity's and Codex's `--effort`: `none`, then `low` to `max`; a level the CLI lacks, or any effort on `fake`, fails at start; an Antigravity model id that ends in an effort, such as `gemini-helium-medium`, must name the same one), and `contextWindow` in tokens (Claude: `1000000`, passed as `--autocompact`, since the window itself is 1M by default from Sonnet 5 on; Copilot: `1000000`, passed as `--context long_context`; Codex: `872000`, passed as `model_context_window`; Antigravity has no setting for it; any other value fails at start), a prompt (`'{{message}}'`), the `tracing` block, and `tests: file://cases/*/*.json`. Keep the `tracing` block exactly as in `fake-cli`, with no `port`: the harness sets the receiver's port per run in the run's copy of the config (`harness/promptfoo/run-config.pure.ts`) and hands the same port to the CLI as `OTEL_EXPORTER_OTLP_ENDPOINT` (`packages/host/src/lib/agent-harness/export-environment.pure.ts`). Keep `repeat: 3` for real CLIs. `agent: fake` runs the stand-in CLI: it echoes the first line of the installed skill's `SKILL.md` (`---`, the frontmatter fence) and of the fixture's `NOTE.md`, writes `out/result.md` and makes one `Write` tool call. It installs a real skill, so a toy eval sets `skill: refine`.
3. **Fixture.** `fixtures/<subject>-<state>/`, for example `note-present`. The name says the state it sets up. A case selects it with `vars.fixture`; the folder is copied over the run's workspace root. With `vars.checkout: "linked-worktree"` the harness commits the fixture in a main checkout and starts the run in a linked git worktree of it, so what the fixture's `.gitignore` names is only in the main checkout. Record the intended case IDs independently in `fixtures/fixtures.json`. Give every file, including hidden files, a content, comparison or derived claim. An absence claim checks a missing path and cannot cover a present file. No company data, no secrets.
4. **Case.** `cases/<suite>/<suite>.json` is a list of promptfoo test objects: `description`, `vars` (`message` plus `fixture`), `assert`, and `metadata` with `id`, `suite` and `why`. The ID is a short code for the suite plus two digits (`CAL01`, `WF01`), the same code for every case of the file, and opens `description` (`CAL01 · an expired profile: …`); `suite` is the file name, which is also its folder's name; `why` says in one sentence why the case exists, since JSON has no comments. Give a new case the next number and never reuse one: runs are compared by ID. EVL-001 and EVL-002 reject a case that breaks any of this, a case file loose in `cases/`, a suite folder without its case file, and a case file named for another suite.
5. **One code grader.** A folder `graders/code/<name>/`, referenced from `assert` as `{ "type": "javascript", "value": "file://graders/code/<name>/grade.ts", "config": {...} }`. Example: `evals/skills/refine/graders/code/asks-workflow/`.
   - **Built-in first.** Use a promptfoo assertion where one fits, and write a grader only for what none covers. `{ "type": "skill-used", "value": "<skill>" }` passes when the run called that skill: it reads `context.metadata.skillCalls`, which the harness fills from the `Skill` calls of Claude and Copilot. Antigravity and Codex report no skill call, so `skill-used` fails every run there: keep them out of such a suite.
   - **Name.** `<name>` says what a passing output does, verb first, kebab-case, with no `not-` or `no-` word: `skips-profile-questions`, not `does-not-ask-profile`. Exemption: the refine graders named `workflow-…` keep that prefix until the domain-modeling Session renames "workflow" (#204, Out of Scope).
   - **Contract.** `grade.ts` default-exports a function typed `Grader` from `evals/harness/graders/grader.types.ts`: `(output, context) => Verdict`. Only `verdict(pass, reason)` and `notGraded(reason)` from `evals/harness/graders/verdict.pure.ts` build a `Verdict`; `tsc` rejects any other result, and lint rejects an `as Verdict` assertion outside that file. `context.metadata` (`GraderContext`, `evals/harness/metadata.pure.ts`) carries `toolCalls` (`{ name, input }`), `files` (the files the run added or changed, by relative path), `removedFiles` (the paths of the files the run deleted), `changedRefs` (the full names of the git refs the run created, moved or deleted), `exitCode`, `stderr`, `timedOut` and `toolCallsObserved`; `removedFiles` and `changedRefs` are absent from a run stored before they existed, so a re-grade of it lacks them. `context.config` is the assertion's `config`.
   - **Markers.** The body holds no comment (HCODE-003): name the steps as constants or helpers. Lint caps a function's complexity at 7: name the steps as small constants or helpers.
   - **Not graded.** When the grader cannot see what it reads (a grader of `toolCalls` when `toolCallsObserved` is `false`, as in Copilot runs stored before the harness read its JSON output), it returns `notGraded(reason)`: promptfoo records `pass: true`, a reason starting `not graded:` and `metadata.outcome: 'not-graded'`, and `report.md` counts the row outside pass@3 and pass^3. A row is not graded when every grader of it is not graded. Never set `weight: 0` on an assertion: promptfoo forces `pass: true` on a weight-0 assertion (`applyAssertionWeight` in `node_modules/promptfoo/dist/src/evaluator-*.js`), so it can never fail a row, and EVL-002 rejects it in a case file. A run that failed, timed out or printed nothing never reaches a grader.
   - **Test.** `grade.test.ts` has the three top-level blocks `success cases`, `failure cases` and `edge cases` (HTEST-002 §1), each holding one `describe` named for the grader, and every case, `.each` ones included, opens "passes when" or "fails when", at least one of each. It runs the grader on each file in `examples/`, which it names as a whole quoted string (`example('asks-concerns-only.md')`), and on hand-built contexts. Each kind has its legal tests in its folder: `grade.test.ts` for code, `rubric.test.ts` plus `rubric.live.test.ts` for an LLM judge, `instructions.test.ts` for a human grader. EVL-004 rejects a folder without its entry, its test or examples, any other file in it, a name with a `not-` or `no-` word, a case that opens otherwise and an example no test reads.
6. **Prove the case.** Each case with a `file://` code grader needs a case proof in `cases/<suite>/proof/`: `proof.json` maps the case ID to one known-good round and one known-bad round stored beside it, `{ "CAL01": { "good": "CAL01.good.md", "bad": "CAL01.bad.md" } }`. A round is a `.md` file holding the output text; for a metadata grader it is a `.json` file `{ "output": "", "metadata": { "toolCalls": [...], "toolCallsObserved": true, "files": {...} } }` (the fields of `RunMetadata`). `harness/proofs.test.ts` runs every code grader, including those nested in `assert-set` groups. All must pass the known-good round, and at least one must fail the known-bad round. A `not-graded` verdict counts as neither. The test rejects a case with a code grader and no entry, an entry for no case, a missing round and a round no entry names. Case files hold no proof and no reference to a round or an example. Each grader's own `examples/` (step 5) prove that grader alone. Share a round between cases only when each relies on all of it; otherwise give every case its own.
7. **Run it.** `hancrafted evals <skill>` (add `EVALS_LIVE=1` for a real CLI; `results/` is git-ignored, leave it uncommitted), then `npm run gate`.

An LLM-judge grader is a folder `graders/llm-judge/<name>/` with its rubric, `rubric.md`, referenced as `file://` from `vars.rubric` and run by `llm-rubric`, and `examples/`: `rubric.test.ts` checks the rubric and its wiring in the gate, and `rubric.live.test.ts` runs the judge on the examples (`EVALS_LIVE=1 npm run test:live`); `report.md` names it for its folder. A human grader is a folder `graders/human/<name>/` with `instructions.md` for promptfoo's viewer rating, `examples/` and `instructions.test.ts`: each names the cases it applies to, and [harness/human-rating.md](harness/human-rating.md) says how to open the viewer and rate. Examples: `evals/skills/refine/`.
