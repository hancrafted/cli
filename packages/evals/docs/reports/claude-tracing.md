---
title: Why Claude Code lost its first trace span
description: The start-up race in Claude Code that dropped the traces of an eval run, and the proof that beta tracing avoids it. Read it before you change how the Claude adapter exports traces.
type: report
date: 2026-12-14
---

# U5g: why the Claude SessionStart delay was needed

The two-second SessionStart hook (D1) hid a start-up race in Claude Code 2.1.332. Under a claude.ai login, the CLI holds its OpenTelemetry init until the remote managed settings fetch settles, and a headless run starts its first interaction before that. The adapter now uses the CLI's beta tracing, which a headless run initialises before the first prompt, and the hook is gone.

## Root cause

All offsets are byte offsets into `strings -n 20` of `/opt/homebrew/Caskroom/claude-code/2.1.332/claude`.

1. `initializeTelemetryAfterTrust` (minified `M2e`, offset 35339700) checks `wlt()`, which is remote managed settings eligibility (`wm`, offset 21184653). When the session is eligible, it logs `[3P telemetry] Waiting for remote managed settings fetch before telemetry init` and initialises telemetry only in `Hh().then(...)`, after the fetch settles. Nothing awaits that promise before the first prompt.
2. Eligibility (`w`, same chunk as `wm`) is true for a first-party claude.ai login. It is false for a custom `ANTHROPIC_BASE_URL` (`custom_base_url`). This is why the U5c2 stub run, which used a localhost base URL and a dummy key, never reproduced the race.
3. The interaction span (`claude_code.interaction`, offset 25106736) is started through `trace.getTracer(...)` and `propagation.extract(TRACEPARENT)`. Before init, both are the OpenTelemetry API no-ops: the tracer returns a non-recording span with an invalid context, and the no-op propagator ignores `TRACEPARENT`.
4. `initializeTelemetry` (`Js`, offset 54141812) sets the W3C propagator and calls `trace.setGlobalTracerProvider` after the meter and log setup. Spans started after that are recorded, but their parent is the invalid no-op interaction span, so each is the root of a new trace.
5. promptfoo's receiver keeps only spans whose trace it linked to a test case (`createTraceRecords`, "Skipping trace record creation for unlinked trace"). The new-root spans are dropped, which is why U5e saw 0 CLI spans rather than misnested ones.
6. A SessionStart hook runs after `M2e` and before the first prompt, and the CLI awaits it. Two seconds was long enough for the fetch (about 400 ms here) and the init to finish.

## Runtime evidence

Live probes under the operator's login, `claude -p` on haiku, `TRACEPARENT` set, OTLP to a local receiver. The levers are `scripts/claude-tracing/probe.sh` (arms `standard`, `standard-hook`, `beta`), `scripts/claude-tracing/receiver.mjs` and `scripts/claude-tracing/nest.mjs`.

| Probe | Arm | Prompt | Result |
| --- | --- | --- | --- |
| p1 | standard, no hook, `--debug-file` | reply with ok | 0 OTLP posts. Debug log: `Waiting for remote managed settings fetch` at 45.107, first `/v1/messages` at 45.342, `Remote managed settings fetch settled, initializing telemetry` at 45.536. The only LLM call ran before init. |
| p2 | standard, sleep hook | reply with ok | 1 post, interaction and llm_request in the run trace, interaction under the run span. |
| p3 | beta, no hook | reply with ok | Spans in the run trace, interaction under the run span. |
| p4 | standard, no hook | one `ls` tool call | 4 CLI spans exported (tool, tool.execution, blocked_on_user, the second llm_request), 0 of them in the run trace; no interaction span. This is the mechanism of step 4. |
| p5, p6, p7 | beta, no hook | one `ls` tool call | 3 of 3 NESTED: 6 of 6 spans in the run trace, 1 interaction under the run span, the run tag on both resources. |
| p8 | beta, no hook, `--debug-file` | one `ls` tool call | NESTED; debug timeline checked for the exit flush. |
| p9 | beta via the stored lever | one `ls` tool call | NESTED. |

Wall time with the beta arm was 3.4 s to 7.9 s per probe. The slow runs carried 99 `tool` events from the operator's claude.ai MCP connectors and the fast one carried none, so connector loading is the likely cause (inferred, not measured). No speed claim is made beyond removing the 2 s sleep.

## The fix

`ENABLE_BETA_TRACING_DETAILED=1` and `BETA_TRACING_ENDPOINT=<receiver>` make `WL()` true. In a headless run `M2e` then starts the init at once (`Eager telemetry init (beta tracing)`), and `bootstrapTelemetry` registers the beta tracer provider synchronously.

This is not an ordering guarantee. `M2e` starts the eager init as a promise it never awaits (`R(o,e).catch(...)`). Inside it, `initializeTelemetry` (`Js`) reaches `setGlobalPropagator` only after `await mr()`, and nothing before the first prompt awaits the init. The init wins because the CLI's own start-up before the first interaction (settings, plugin and MCP loading) takes far longer than those awaited steps, not because an `await` orders them. That is a timing margin, not a guarantee.

### Residual race

If the first `claude_code.interaction` span starts before the eager init reaches `setGlobalPropagator`, the no-op propagator ignores `TRACEPARENT`. The interaction then starts a new trace, and promptfoo drops it as unlinked. The faster the CLI's start-up (no connectors, no plugins, cached settings), the smaller the margin. A CLI release that moves the first prompt earlier, or adds an await to the init, can lose it. The margin was never measured. The live-lane test `claude-span-nesting.live.test.ts` and the U5e lever show a loss as an interaction outside the run trace, or as `parent.source` other than `env`. It won in every beta run recorded: p3, p5 to p9, and the two fix-round runs below.

Tradeoffs, all visible in the probes:

- Spans go out as OTLP/JSON to `BETA_TRACING_ENDPOINT/v1/traces`; promptfoo's receiver accepts JSON. The `OTEL_EXPORTER_OTLP_*` variables from `exportEnvironment` no longer carry Claude's spans; `OTEL_RESOURCE_ATTRIBUTES` still tags them.
- The beta path also posts Claude's events to `/v1/logs` (23 to 119 per probe), and promptfoo stores each as a 1 ms span named after the event. `traces.json` grows, and gains `api_request` (with `cost_usd`), `tool_result`, `user_prompt` and `assistant_response`. With the U5g fix-round pins their prompt and response fields hold `<REDACTED>`. The file was already git-ignored for prompts and emails.
- The content each span carries depends on the `OTEL_LOG_*` switches. The fix round below pins them.
- The harness depends on the CLI keeping the eager beta path. If a release drops it, spans go missing again, and the U5e lever shows it as 0 nested rows.

## Fix round: the shell no longer decides what a trace holds

The review found that the harness passed the operator's whole shell to the CLI, and the probes ran under `env -i`, so they never saw it. In a shell that exports `CLAUDE_CODE_ENABLE_TELEMETRY=1`, `OTEL_METRICS_EXPORTER=otlp`, `OTEL_LOG_USER_PROMPTS=1`, `OTEL_LOG_TOOL_DETAILS=1` and `OTEL_LOG_TOOL_CONTENT=1`, the beta path adds the full system prompt, model output on every `llm_request`, tool input and tool output. An `OTEL_EXPORTER_OTLP_HEADERS` in the shell would also have reached the child.

How 2.1.332 reads the switches (`strings -n 20` of the binary):

- `OTEL_LOG_USER_PROMPTS`, `OTEL_LOG_TOOL_DETAILS` and `OTEL_LOG_TOOL_CONTENT` are `L.bool()`, which is `He()`: only `1`, `true`, `yes` and `on` turn them on. `0` is off, the same as unset.
- `OTEL_LOG_ASSISTANT_RESPONSES` is `L.triBool()` and falls back to `OTEL_LOG_USER_PROMPTS` when unset (`LNo`).
- The `system_prompt` event, `system_prompt_preview` and `response.model_output` need `OTEL_LOG_USER_PROMPTS`. `tool_input` needs `OTEL_LOG_TOOL_DETAILS`. A `new_context` of `[TOOL RESULT: ...]` needs `OTEL_LOG_TOOL_CONTENT`.
- A project settings file can only turn these off, and a value set in the starting environment wins over it. Pinning `0` in the environment is therefore stronger than leaving the variable unset.

The fix:

- `launchCli` drops every shell variable named `OTEL_*`, `COPILOT_OTEL_*` or `CLAUDE_CODE_OTEL_*`, plus `CLAUDE_CODE_ENABLE_TELEMETRY`, `CLAUDE_CODE_ENHANCED_TELEMETRY_BETA`, `ENABLE_ENHANCED_TELEMETRY_BETA`, `ENABLE_BETA_TRACING_DETAILED`, `BETA_TRACING_ENDPOINT`, `TRACEPARENT` and `TRACESTATE`. This applies to every agent child, Copilot and the judge included. The harness then adds its own.
- Claude also gets `OTEL_METRICS_EXPORTER=none`, `OTEL_LOGS_EXPORTER=none`, and `0` for `OTEL_LOG_USER_PROMPTS`, `OTEL_LOG_ASSISTANT_RESPONSES`, `OTEL_LOG_TOOL_DETAILS` and `OTEL_LOG_TOOL_CONTENT`.
- `agent-environment.test.ts` pins the environment that `proc.run` receives for Claude and for Copilot, with and without a traceparent, under a shell that sets all of the above.

`OTEL_LOGS_EXPORTER=none` does not stop the beta path's events. They still reach the receiver on `/v1/logs`.

### Measurement with the pins

Run 2026-12-14T12:56:53Z: one `hancrafted eval` case on haiku (`Run the shell command: ls. Then reply with ok.`, one repeat), Claude Code 2.1.332, under the operator's login, from a scratch eval that was deleted afterwards.

| Measure | Value |
| --- | --- |
| `traces.json` size | 85,148 bytes |
| Spans in `traces.json` | 47, all in 1 trace |
| Claude spans | 7: `interaction` 1, `llm_request` 3, `tool` 1, `tool.execution` 1, `tool.blocked_on_user` 1 |
| Event spans (beta `/v1/logs`) | 37: `tool` 17, `mcp_server_connection` 8, `plugin_loaded` 5, `api_request` 2, `managed_settings_resolved`, `user_prompt`, `tool_decision`, `tool_result`, `assistant_response` 1 each |
| promptfoo spans | 3: provider, grader, test case |
| `parent.source` on the interaction span | `env` |
| `system_prompt` event, `system_prompt_preview`, `response.model_output`, `tool_input`, tool-result `new_context` | none |
| `prompt`, `prompt_text`, `response`, `user_prompt` values | `<REDACTED>` |

The largest span is an `llm_request` at about 2.7 kB. It is dominated by the `tools` attribute, which lists every tool name with a hash. The `tool` and `mcp_server_connection` events come from the operator's claude.ai connectors, which load whatever the setting sources say. Spans still carry `user.email`, `user.account_uuid` and `organization.id`, as before.

The live-lane test ran under the same shell-like environment (2026-12-14T12:56:40Z) and passed: 1 interaction under the run span with `parent.source=env`, no span outside the run trace, and no content leak.

## What upstream would have to change

Draft issue for anthropics/claude-code, not filed:

> **Headless runs drop the first OpenTelemetry spans under a claude.ai login**
>
> With `CLAUDE_CODE_ENABLE_TELEMETRY=1`, `CLAUDE_CODE_ENHANCED_TELEMETRY_BETA=1` and `OTEL_TRACES_EXPORTER=otlp`, `claude -p` (2.1.332) logs "Waiting for remote managed settings fetch before telemetry init" and starts the first interaction before the fetch settles. The `claude_code.interaction` span is created by the no-op tracer and `TRACEPARENT` is ignored by the no-op propagator. Spans started after init are recorded as roots of new traces, so a caller that passes `TRACEPARENT` never sees the run nested under its span. A short run exports nothing. With an API key and a custom `ANTHROPIC_BASE_URL` the session is not eligible for remote settings and the bug does not appear.
>
> Expected: in a headless run, the first interaction waits for telemetry init (as the beta tracing path already does eagerly), or the W3C propagator and a tracer provider are registered before the settings fetch and the exporters are attached after it.
>
> Workaround: a SessionStart hook that sleeps long enough, or `ENABLE_BETA_TRACING_DETAILED=1` with `BETA_TRACING_ENDPOINT`.

## Paid probes

9 headless runs, each one trivial prompt on haiku: p1 to p8 above and one run of the stored lever. Logged in `hancrafted-monorepo.tsv` under U5g. The fix round spent 3 more: the live-lane test, the measurement run and one planted red of the live-lane test.
