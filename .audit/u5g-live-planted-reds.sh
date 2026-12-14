#!/usr/bin/env bash
AUDIT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$AUDIT_DIR/.." || exit 9
. "$AUDIT_DIR/lib/plant.sh"
PLANT_FORMAT=vitest
OUT=.audit/u5g-live-planted-reds.tsv
[ -n "${APPEND:-}" ] || printf 'rule\tplant\tcheck\tclean_exit\tplanted_exit\tresult\tfailed\tfirst\tassertion\n' > "$OUT"

revert() {
  git reset -q
  git checkout -q HEAD -- .
}

TEST='EVALS_LIVE=1 npx vitest run --config vitest.live.config.ts packages/eval/evals/harness/adapters/claude-span-nesting.live.test.ts'
CLAUDE=packages/eval/evals/harness/adapters/claude.ts

plantswap "1 Claude CLI spans nest under the run span" "Claude is back on the standard OTLP path, without the beta variables" "$TEST" "$CLAUDE" "    ENABLE_BETA_TRACING_DETAILED: '1',
    BETA_TRACING_ENDPOINT: receiver," "    CLAUDE_CODE_ENABLE_TELEMETRY: '1',
    CLAUDE_CODE_ENHANCED_TELEMETRY_BETA: '1',
    OTEL_TRACES_EXPORTER: 'otlp',
    OTEL_METRICS_EXPORTER: 'none',
    OTEL_LOGS_EXPORTER: 'none',"
