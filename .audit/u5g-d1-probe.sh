#!/usr/bin/env bash
AUDIT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ARM="${1:?usage: u5g-d1-probe.sh standard|standard-hook|beta [runs]}"
RUNS="${2:-1}"
TRACE=0af7651916cd43dd8448eb211c80319c
PARENT=b7ad6b7169203331
DELAY='{"hooks":{"SessionStart":[{"hooks":[{"type":"command","command":"sleep 2"}]}]}}'
SCRATCH="$(mktemp -d)"

one_run() {
  local folder="$SCRATCH/$ARM-$1" port server tracing=() settings=()
  mkdir -p "$folder/work"
  git -C "$folder/work" init -q
  port=$((20000 + RANDOM % 20000))
  node "$AUDIT_DIR/u5g-d1-receiver.mjs" "$port" "$folder/otlp.jsonl" & server=$!
  sleep 0.5
  case "$ARM" in
    standard|standard-hook) tracing=(CLAUDE_CODE_ENABLE_TELEMETRY=1 CLAUDE_CODE_ENHANCED_TELEMETRY_BETA=1 OTEL_TRACES_EXPORTER=otlp OTEL_METRICS_EXPORTER=none OTEL_LOGS_EXPORTER=none) ;;
    beta) tracing=(ENABLE_BETA_TRACING_DETAILED=1 "BETA_TRACING_ENDPOINT=http://127.0.0.1:$port") ;;
    *) echo "unknown arm $ARM" >&2; exit 2 ;;
  esac
  [ "$ARM" = standard-hook ] && settings=(--settings "$DELAY")
  (cd "$folder/work" && env -i PATH="$PATH" HOME="$HOME" USER="$USER" LOGNAME="$LOGNAME" SHELL="$SHELL" TMPDIR="$TMPDIR" \
    TRACEPARENT="00-$TRACE-$PARENT-01" "${tracing[@]}" OTEL_RESOURCE_ATTRIBUTES=eval.run_id=probe \
    OTEL_EXPORTER_OTLP_PROTOCOL=http/protobuf OTEL_EXPORTER_OTLP_ENDPOINT="http://127.0.0.1:$port" \
    claude -p 'Run the shell command: ls. Then reply with ok.' --model haiku --tools Bash --allowedTools 'Bash(ls:*)' \
      --output-format stream-json --verbose --session-id "$(uuidgen | tr 'A-Z' 'a-z')" \
      --permission-mode acceptEdits --setting-sources project,local ${settings[@]+"${settings[@]}"} \
      > "$folder/stdout.jsonl" 2> "$folder/stderr.txt")
  local code=$?
  sleep 2
  kill "$server"; wait "$server" 2>/dev/null
  printf '%s run %s exit %s: ' "$ARM" "$1" "$code"
  node "$AUDIT_DIR/u5g-d1-nest.mjs" "$folder/otlp.jsonl" "$TRACE" "$PARENT" | tr '\n' ' '
  echo
}

claude --version
for run in $(seq 1 "$RUNS"); do one_run "$run"; done
rm -rf "$SCRATCH"
