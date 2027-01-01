# Traces and Phoenix

Every run traces itself and stores its spans; one command loads them into a local Phoenix.

## What a run stores

`hancrafted evals <skill>` turns on promptfoo's tracing (the skill's `promptfooconfig.yaml`). The provider hands promptfoo's `traceparent` to the CLI as `TRACEPARENT`, and the CLI exports its own OpenTelemetry spans to promptfoo's receiver on `127.0.0.1` at a port the run picked free, tagged `eval.run_id=<run id>`. The CLI's spans nest under promptfoo's provider span. After the run the harness writes `results/<timestamp>-<run id>/traces.json`: `{ "runId", "spans" }`, every span carrying its `traceId`. A row of `promptfoo.json` names its trace by the same `traceId`.

`traces.json` holds prompts and user emails; it stays under git-ignored `results/`. Phoenix stays on loopback.

Each run picks its own free port, so runs do not collide. A run whose picked port another process takes between the pick and promptfoo's bind fails at start (`failOnReceiverStartFailure`); run it again.

## Export to Phoenix

```bash
evals/harness/phoenix/phoenix.sh start             # Phoenix 22.2.0 on http://127.0.0.1:6006
hancrafted evals export refine                      # the newest finished run (holds promptfoo.json); fails naming the run if it stored no traces.json
hancrafted evals export refine a1b2c3d4             # a run id, or its results folder name
```

The spans appear in the Phoenix project named for the skill. Phoenix takes OTLP protobuf only, so `replay.ts` encodes with `@opentelemetry/otlp-transformer`. It posts the spans in requests of at most 100 spans each. Phoenix need not run during an eval. `phoenix.sh stop` stops the instance that `start` began; data stays in `~/.phoenix`.

The export adds the text of each run from `promptfoo.json`, matched by `traceId` (`run-content.pure.ts`). It does so with or without `--trace-content`, for any stored run:

| Span | Input | Output |
| --- | --- | --- |
| promptfoo's provider span, named for the provider's label | the prompt of the skill run | its reply, or its error when it gave none |
| `grader provider agent:<cli>-judge` | the judge's full prompt, as messages | the verdict, score and reason |

- A row with more than one judge gets no judge text, since nothing in the stored run says which span belongs to which judge.
- A run folder without `promptfoo.json` is exported without the text.
- Phoenix keeps the first copy of a span. To add the text to a run it already holds, delete that run's traces in Phoenix, then export again.

## What each CLI exports

Evidence 2026-12-09: `claude -p` (Claude Code 2.1.332) and `copilot -p` (Copilot CLI 1.0.123) into Phoenix 22.2.0.

- Claude: AGENT `claude_code.interaction` → LLM `claude_code.llm_request` and TOOL spans; tokens and model yes; prompt text and request bodies go to the logs signal only, so LLM spans hold no model input. `OTEL_RESOURCE_ATTRIBUTES` copy onto every span.
- Copilot: AGENT `invoke_agent`, LLM `chat <model>` with system prompt, input and output messages; tool and setup timing spans show as UNKNOWN. Resource attributes do not show as span attributes.
- Antigravity and Codex: the harness turns on no export, so a run stores only promptfoo's own spans for them.
- Claude spans carry `user.email` and account ids.
- `OTEL_LOG_RAW_API_BODIES` stays off: whole prompts, and Phoenix takes no logs. The harness drops it with every other `OTEL_*` variable of the shell.

Sources: https://code.claude.com/docs/en/monitoring-usage, https://docs.github.com/en/copilot/reference/enterprise-administrators/opentelemetry-reference.
