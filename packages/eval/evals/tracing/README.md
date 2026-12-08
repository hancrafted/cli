# Tracing refine Sessions in Phoenix

Local Arize Phoenix plus Arize's `coding-harness-tracing` hooks, so a `claude` or `copilot` run shows up as an OpenInference trace. Story A of the refine eval Epic.

Nothing here changes user-level settings. Phoenix runs from `uvx`. The hooks live in `evals/tracing/.venv`, which is gitignored. Each run loads them itself.

## Use

```bash
evals/tracing/tracing.sh start      # Phoenix 22.2.0 on http://127.0.0.1:6006, OTLP gRPC on 4317
evals/tracing/tracing.sh install    # hooks, pinned to coding-harness-tracing@e75fb46
```

Claude Code: pass the hooks as per-run settings.

```bash
evals/tracing/tracing.sh claude-settings > /tmp/tracing.json
EVAL_RUN_ATTRIBUTES="eval.run_id=r1" claude -p "/refine idea: ..." \
  --settings /tmp/tracing.json --session-id "$(uuidgen | tr A-Z a-z)"
```

Copilot CLI: write the hooks into the run's workspace (a trusted folder), then run.

```bash
evals/tracing/tracing.sh copilot-hooks "$PWD"
EVAL_RUN_ATTRIBUTES="eval.run_id=r1" copilot -p "/refine idea: ..." \
  --session-id "$(uuidgen | tr A-Z a-z)" --allow-tool='shell(bash)' --allow-tool="write($PWD/.scratch)"
```

Traces land in the Phoenix projects `claude-code` and `copilot`. Data stays in `~/.phoenix`. `tracing.sh stop` stops Phoenix.

## Findings (2026-12-08)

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
