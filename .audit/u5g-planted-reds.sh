#!/usr/bin/env bash
AUDIT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$AUDIT_DIR/.." || exit 9
. "$AUDIT_DIR/lib/plant.sh"
PLANT_FORMAT=vitest
OUT=.audit/u5g-planted-reds.tsv
[ -n "${APPEND:-}" ] || printf 'rule\tplant\tcheck\tclean_exit\tplanted_exit\tresult\tfailed\tfirst\tassertion\n' > "$OUT"

revert() {
  git reset -q
  git checkout -q HEAD -- .
}

TEST='npx vitest run packages/eval/evals/harness/adapters/claude-tracing.test.ts'
CLAUDE=packages/eval/evals/harness/adapters/claude.ts

plantswap "1 Claude tracing starts before the first prompt" "the SessionStart sleep hook is back" "$TEST" "$CLAUDE" "    '--setting-sources',
    'project,local',
" "    '--setting-sources',
    'project,local',
    '--settings',
    '{\"hooks\":{\"SessionStart\":[{\"hooks\":[{\"type\":\"command\",\"command\":\"sleep 2\"}]}]}}',
"
plantswap "1 Claude tracing starts before the first prompt" "Claude is back on the standard OTLP path" "$TEST" "$CLAUDE" "    ENABLE_BETA_TRACING_DETAILED: '1',
    BETA_TRACING_ENDPOINT: receiver," "    CLAUDE_CODE_ENABLE_TELEMETRY: '1',
    CLAUDE_CODE_ENHANCED_TELEMETRY_BETA: '1',"
plantswap "1 Claude tracing starts before the first prompt" "the beta endpoint is not the run receiver" "$TEST" "$CLAUDE" "BETA_TRACING_ENDPOINT: receiver," "BETA_TRACING_ENDPOINT: 'http://127.0.0.1:4318',"
plantswap "1 Claude tracing starts before the first prompt" "Copilot is handed the Claude variables" "$TEST" packages/eval/evals/harness/adapters/copilot.ts "  traceEnvironment: () => ({" "  traceEnvironment: (receiver) => ({
    BETA_TRACING_ENDPOINT: receiver,"
