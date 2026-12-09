# Tracing refine Sessions in Phoenix

Local Arize Phoenix receives the OpenTelemetry traces that `claude` and `copilot` export themselves. No hooks, no plugin. Story A of the refine eval Epic.

Nothing here changes user-level settings. Phoenix runs from `uvx`; each eval run sets the export variables on its own process only.

## Use

```bash
evals/tracing/tracing.sh start      # Phoenix 22.2.0 on http://127.0.0.1:6006
npm run evals -- run --suite refine/calibration --case d --runs 3
```

With Phoenix up, `npm run evals` turns tracing on for every run and the report links each run's trace. `--no-trace` turns it off. Traces land in the Phoenix projects `claude-code` and `copilot`; data stays in `~/.phoenix`. `tracing.sh stop` stops Phoenix.

The variables live in `evals/agents/trace-environment.pure.ts`. By hand:

```bash
CLAUDE_CODE_ENABLE_TELEMETRY=1 CLAUDE_CODE_ENHANCED_TELEMETRY_BETA=1 \
OTEL_TRACES_EXPORTER=otlp OTEL_METRICS_EXPORTER=none OTEL_LOGS_EXPORTER=none \
OTEL_LOG_USER_PROMPTS=1 OTEL_LOG_TOOL_DETAILS=1 \
OTEL_EXPORTER_OTLP_PROTOCOL=http/protobuf OTEL_EXPORTER_OTLP_ENDPOINT=http://127.0.0.1:6006 \
OTEL_RESOURCE_ATTRIBUTES=openinference.project.name=claude-code,eval.run_id=r1 \
  claude -p "/refine idea: ..." --session-id "$(uuidgen | tr A-Z a-z)"

COPILOT_OTEL_ENABLED=1 COPILOT_OTEL_EXPORTER_TYPE=otlp-http \
OTEL_INSTRUMENTATION_GENAI_CAPTURE_CONTENT=SPAN_ONLY \
OTEL_EXPORTER_OTLP_PROTOCOL=http/protobuf OTEL_EXPORTER_OTLP_ENDPOINT=http://127.0.0.1:6006 \
OTEL_RESOURCE_ATTRIBUTES=openinference.project.name=copilot,eval.run_id=r1 \
  copilot -p "/refine idea: ..." --session-id "$(uuidgen | tr A-Z a-z)"
```

## Native export (2026-12-09)

Evidence: `claude -p` (Claude Code 2.1.332) and `copilot -p` (Copilot CLI 1.0.123) into Phoenix 22.2.0, spans read back through Phoenix's REST and GraphQL APIs.

|                                 | `claude -p`                                                                 | `copilot -p`                                                                                    |
| ------------------------------- | --------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| Span kinds                      | AGENT `claude_code.interaction` → LLM `claude_code.llm_request`, TOOL spans | AGENT `invoke_agent`, LLM `chat <model>`; tool and setup timing spans show as UNKNOWN           |
| Model input on LLM spans        | no: prompt text and request bodies go to the logs signal only               | yes: system prompt, input and output messages (Phoenix maps `gen_ai.*` to `llm.input_messages`) |
| Tokens, model                   | yes                                                                         | yes, model name correct                                                                         |
| `--session-id` → `session.id`   | yes, one trace per run                                                      | yes, two traces per run: a 1-span startup trace and the agent trace; the link picks the larger  |
| `OTEL_RESOURCE_ATTRIBUTES` tags | copied onto every span (`eval.run_id`, `eval.cli`)                          | route the project, but do not show as span attributes                                           |

- Phoenix's OTLP endpoint takes protobuf only (JSON gets 415), so both CLIs need `OTEL_EXPORTER_OTLP_PROTOCOL=http/protobuf`. A plain `http://` endpoint works for Copilot despite the docs' warning.
- Claude spans carry `user.email` and account ids. Phoenix stays on loopback for that reason.
- `OTEL_LOG_RAW_API_BODIES` stays off: Phoenix takes no logs, and the bodies would hold whole prompts.
- Sources: https://code.claude.com/docs/en/monitoring-usage, https://docs.github.com/en/copilot/reference/enterprise-administrators/opentelemetry-reference.

## Superseded: Arize hooks findings (2026-12-08)

The section below records the first approach, Arize's `coding-harness-tracing` hooks. Their LLM spans held no model input either, and Copilot's model name was wrong. Native export replaced them.

Evidence: one `claude -p` run (Claude Code 2.1.332) and one `copilot -p` run (Copilot CLI 1.0.122). Each invoked `/refine` with an idea Source and dispatched one explore subagent. Spans were read back through Phoenix's REST and GraphQL APIs.

|                                          | `claude -p`                                                                                             | `copilot -p`                                                                              |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| Traced headless                          | yes                                                                                                     | yes                                                                                       |
| Span kinds                               | AGENT turn → LLM per model call → TOOL; Agent tool → `Subagent: Explore` AGENT → its LLM and TOOL spans | one LLM span per turn (`Agent Stop`) → TOOL; subagent is a CHAIN span with no children    |
| Subagent nesting                         | nested in the same trace                                                                                | the subagent's own tool calls land in a separate trace under its own `session.id`         |
| Tokens                                   | per LLM span: prompt, completion, cache read, cache write                                               | none                                                                                      |
| Cost                                     | computed by Phoenix from model and tokens: $0.50 for a run the CLI billed at $0.72                      | none; the CLI prints AI credits (21.49) on stderr                                         |
| Model name                               | correct (`claude-opus-5-5`, `claude-haiku-5-5` for the subagent)                                        | wrong: the span says `claude-haiku-4.5`; the session's main model was `claude-sonnet-5.5` |
| `--session-id` → `session.id`            | yes                                                                                                     | yes                                                                                       |
| Run attributes via `EVAL_RUN_ATTRIBUTES` | yes, on all 29 spans                                                                                    | yes, on all 14 spans                                                                      |

### Open Question 1: custom session id or metadata for the run id

**Yes, both ways.**

- Both CLIs accept `--session-id <uuid>`, and the hooks copy it into `session.id`. `getProjectSessionById(sessionId:)` in Phoenix GraphQL resolves it to the session and its traces.
- The hooks add every `OTEL_RESOURCE_ATTRIBUTES` pair to every span (`core/common.py`, `custom_attributes`). Claude Code drops `OTEL_*` variables from a hook's environment, from the process and from `--settings` env alike (probed: a hook that dumped its env saw none). So `tracing.sh` writes each hook command as `OTEL_RESOURCE_ATTRIBUTES="${EVAL_RUN_ATTRIBUTES:-}" arize-harness hook …`.
- Deep link to a trace: `http://127.0.0.1:6006/projects/<project GlobalID>/traces/<trace id>`, checked in the UI. The trace id is known only after the run, so Story B looks it up by `session.id` or `eval.run_id`.

### Open Question 2: tokens and cost on spans

**Claude: tokens yes, cost computed by Phoenix. Copilot: neither.**

- The Claude hooks put `llm.token_count.*` on each LLM span, read from the transcript. They set no `llm.cost`. Phoenix prices tokens from its own model table, and that price can differ from what Claude Code reports (`total_cost_usd` 0.724 vs Phoenix 0.505 for the same run). Use the CLI's figure when cost matters.
- The Copilot hooks set no token attributes (`tracing/copilot/hooks/handlers.py`). Per-call `inputTokens` and the model are in `~/.copilot/session-state/<session id>/events.jsonl`, so Story B can read them from there.

### Open Question 3: headless `copilot -p`

**Yes.** `copilot -p` fired the `.github/hooks/*.json` hooks and produced the trace above. Caveats:

- Copilot runs repository hooks only in a trusted folder (`copilot help hooks`). The run here used a trusted checkout. Story B's temporary workspaces must be trusted, or use hooks from a separate `COPILOT_HOME`. Not yet tested.
- The span shape is flatter than Claude's (see the table), so AC-2 ("the same span kinds") holds only partly: there are no AGENT spans, and the subagent isn't nested.

### Sources

- coding-harness-tracing@e75fb46: `README.md`, `tracing/claude_code/README.md`, `tracing/copilot/README.md`, `tracing/copilot/hooks/handlers.py`, `core/common.py`
- arize-phoenix 22.2.0 (PyPI): `phoenix/config.py` (`PHOENIX_HOST` defaults to `127.0.0.1`; gRPC binds the same host)
- `copilot help hooks`, `copilot help permissions`, `copilot --help`, `claude --help`
