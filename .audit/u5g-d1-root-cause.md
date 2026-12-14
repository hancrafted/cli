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

Live probes under the operator's login, `claude -p` on haiku, `TRACEPARENT` set, OTLP to a local receiver. The levers are `.audit/u5g-d1-probe.sh` (arms `standard`, `standard-hook`, `beta`), `.audit/u5g-d1-receiver.mjs` and `.audit/u5g-d1-nest.mjs`.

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

`ENABLE_BETA_TRACING_DETAILED=1` and `BETA_TRACING_ENDPOINT=<receiver>` make `WL()` true. In a headless run `M2e` then calls the init at once (`Eager telemetry init (beta tracing)`), and `bootstrapTelemetry` registers the beta tracer provider synchronously. The propagator follows one microtask later, ahead of any later start-up step, so the interaction span always sees both. No timing guess is left.

Tradeoffs, all visible in the probes:

- Spans go out as OTLP/JSON to `BETA_TRACING_ENDPOINT/v1/traces`; promptfoo's receiver accepts JSON. The `OTEL_EXPORTER_OTLP_*` variables from `exportEnvironment` no longer carry Claude's spans; `OTEL_RESOURCE_ATTRIBUTES` still tags them.
- The beta path also posts Claude's events to `/v1/logs` (23 to 119 per probe), and promptfoo stores each as a 1 ms span named after the event. `traces.json` grows, and gains `api_request` (with `cost_usd`), `tool_result`, `user_prompt` and `assistant_response`, prompt and response text included. The file was already git-ignored for prompts and emails.
- Detailed tracing adds the prompt as `new_context` on the interaction span.
- The harness depends on the CLI keeping the eager beta path. If a release drops it, spans go missing again, and the U5e lever shows it as 0 nested rows.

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

9 headless runs, each one trivial prompt on haiku: p1 to p8 above and one run of the stored lever. Logged in `hancrafted-monorepo.tsv` under U5g.
