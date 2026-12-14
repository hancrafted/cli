#!/usr/bin/env bash
AUDIT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$AUDIT_DIR/.." || exit 9
. "$AUDIT_DIR/lib/plant.sh"
PLANT_FORMAT=vitest
OUT=.audit/u5g-fix-planted-reds.tsv
[ -n "${APPEND:-}" ] || printf 'rule\tplant\tcheck\tclean_exit\tplanted_exit\tresult\tfailed\tfirst\tassertion\n' > "$OUT"

revert() {
  git reset -q
  git checkout -q HEAD -- .
}

HARNESS=packages/eval/evals/harness
SPAWN="npx vitest run --project eval $HARNESS/adapters/agent-environment.test.ts $HARNESS/launcher.test.ts"
NESTING="npx vitest run --project eval $HARNESS/adapters/claude-span-nesting.test.ts"
REPLAY="npx vitest run --config vitest.slow.config.ts $HARNESS/phoenix/replay.slow.test.ts"
LIVE_TEST="EVALS_LIVE=1 npx vitest run --config vitest.live.config.ts $HARNESS/adapters/claude-span-nesting.live.test.ts"
LAUNCHER=$HARNESS/launcher.ts
TELEMETRY=$HARNESS/traces/export-environment.pure.ts
CLAUDE=$HARNESS/adapters/claude.ts
AGENT=$HARNESS/cli-agent.ts
PURE=$HARNESS/adapters/claude-span-nesting.pure.ts

STRIP="    (name) => isOmitted(name) || isTelemetryVariable(name),"
PINS="    OTEL_METRICS_EXPORTER: 'none',
    OTEL_LOGS_EXPORTER: 'none',
    OTEL_LOG_USER_PROMPTS: '0',
    OTEL_LOG_ASSISTANT_RESPONSES: '0',
    OTEL_LOG_TOOL_DETAILS: '0',
    OTEL_LOG_TOOL_CONTENT: '0',
"

plantswap "1 the shell cannot steer agent telemetry" "the launcher keeps the shell's telemetry variables" "$SPAWN" "$LAUNCHER" "$STRIP" "    isOmitted,"
plantswap "1 the shell cannot steer agent telemetry" "COPILOT_OTEL_ variables are no longer dropped" "$SPAWN" "$TELEMETRY" "'OTEL_', 'COPILOT_OTEL_', " "'OTEL_', "
plantswap "1 the shell cannot steer agent telemetry" "CLAUDE_CODE_ENABLE_TELEMETRY is no longer dropped" "$SPAWN" "$TELEMETRY" "  'CLAUDE_CODE_ENABLE_TELEMETRY',
" ""
plantswap "1 the shell cannot steer agent telemetry" "Claude loses the OTEL_LOG_USER_PROMPTS pin" "$SPAWN" "$CLAUDE" "    OTEL_LOG_USER_PROMPTS: '0',
" ""
plantswap "1 the shell cannot steer agent telemetry" "Claude loses the OTEL_LOG_TOOL_CONTENT pin" "$SPAWN" "$CLAUDE" "    OTEL_LOG_TOOL_CONTENT: '0',
" ""
plantswap "1 the shell cannot steer agent telemetry" "Claude loses the metrics exporter pin" "$SPAWN" "$CLAUDE" "    OTEL_METRICS_EXPORTER: 'none',
" ""
plantswap "1 the shell cannot steer agent telemetry" "the content switches are pinned on" "$SPAWN" "$CLAUDE" "    OTEL_LOG_TOOL_DETAILS: '0'," "    OTEL_LOG_TOOL_DETAILS: '1',"
plantswap "2 the spawn environment is pinned" "traceEnvironment is handed a fixed endpoint, not the run receiver" "$SPAWN" "$AGENT" "spec.traceEnvironment?.(receiverEndpoint(options.receiverPort))" "spec.traceEnvironment?.('http://127.0.0.1:4318')"
plantswap "2 the spawn environment is pinned" "an untraced run still gets the tracing variables" "$SPAWN" "$AGENT" "  if (traceparent === undefined) return {};
" ""
plantswap "2 the spawn environment is pinned" "the export variables are left out" "$SPAWN" "$AGENT" "    ...exportEnvironment(options.runId, options.receiverPort),
" ""
plantswap "2 the spawn environment is pinned" "Copilot is handed the Claude variables" "$SPAWN" "$HARNESS/adapters/copilot.ts" "  traceEnvironment: () => ({" "  traceEnvironment: (receiver) => ({
    BETA_TRACING_ENDPOINT: receiver,"
plantswap "2 the spawn environment is pinned" "Copilot loses its own tracing switch" "$SPAWN" "$HARNESS/adapters/copilot.ts" "    COPILOT_OTEL_ENABLED: '1',
" ""
plantswap "3 the live check sees content and the parent source" "tool_input is not a content attribute" "$NESTING" "$PURE" "['tool_input', " "["
plantswap "3 the live check sees content and the parent source" "the system_prompt event is not checked" "$NESTING" "$PURE" "const SYSTEM_PROMPT_EVENT = 'system_prompt';" "const SYSTEM_PROMPT_EVENT = 'never';"
plantswap "3 the live check sees content and the parent source" "parent.source is read from the wrong key" "$NESTING" "$PURE" "stringAttribute(span.attributes, 'parent.source')" "stringAttribute(span.attributes, 'parent_source')"
plantswap "3 the live check sees content and the parent source" "log records are never read" "$NESTING" "$PURE" "if (!isJsonPost(url, '/v1/logs', body)) return [];" "if (isJsonPost(url, '/v1/logs', body)) return [];"
plantswap "5 Phoenix replay is batched" "the replay posts everything in one request" "$REPLAY" "$HARNESS/phoenix/replay.ts" "const SPANS_PER_REQUEST_COUNT = 100;" "const SPANS_PER_REQUEST_COUNT = 1_000;"
plantswap "5 Phoenix replay is batched" "the replay drops the last partial batch" "$REPLAY" "$HARNESS/phoenix/replay.ts" "start < readable.length;" "start + SPANS_PER_REQUEST_COUNT <= readable.length;"

if [ "${LIVE:-}" = 1 ]; then
  if [ -n "${LIVE_CLEAN_EXIT:-}" ]; then
    printf '%s\n' "$LIVE_CLEAN_EXIT" > "$PLANT_BASELINES/$(printf '%s' "$LIVE_TEST" | shasum | cut -d' ' -f1)"
  fi
  export PLANT_PINS="$PINS" PLANT_STRIP="$STRIP"
  plant "3 the live check sees content and the parent source" "the fix is reverted: shell telemetry kept and Claude's pins gone (paid)" "$LIVE_TEST" \
    "swap $LAUNCHER \"\$PLANT_STRIP\" '    isOmitted,' && swap $CLAUDE \"\$PLANT_PINS\" ''"
fi
