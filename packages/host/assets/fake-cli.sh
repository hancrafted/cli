#!/usr/bin/env bash
# A stand-in agent CLI: it echoes the first line of the installed skill and of the fixture's NOTE.md,
# writes out/result.md and emits one tool call, in Claude's stream-json shape.
# With TRACEPARENT and OTEL_EXPORTER_OTLP_ENDPOINT set it also exports one OTLP/JSON span, a child of that
# traceparent, carrying the OTEL_RESOURCE_ATTRIBUTES, as the real CLIs do.
set -euo pipefail

prompt=""
while (($#)); do
  case $1 in
    -p) prompt=$2; shift ;;
  esac
  shift
done

if [[ -n ${FAKE_CLI_LOG:-} ]]; then
  printf '%s|%s|%s|%s\n' "$PWD" "${TRACEPARENT:-}" "${OTEL_RESOURCE_ATTRIBUTES:-}" "${FAKE_CLI_TRACE_CONTENT:-}" >>"$FAKE_CLI_LOG"
fi

export_span() {
  IFS=- read -r _ trace_id parent_id _ <<<"$TRACEPARENT"
  local span_id now attributes=""
  span_id=$(od -An -N8 -tx1 /dev/urandom | tr -d ' \n')
  now=$(($(date +%s) * 1000000000))
  local pair
  IFS=, read -ra pairs <<<"${OTEL_RESOURCE_ATTRIBUTES:-}"
  for pair in "${pairs[@]}"; do
    attributes+=",{\"key\":\"${pair%%=*}\",\"value\":{\"stringValue\":\"${pair#*=}\"}}"
  done
  curl -sS -X POST "$OTEL_EXPORTER_OTLP_ENDPOINT/v1/traces" -H 'content-type: application/json' --data \
    "{\"resourceSpans\":[{\"resource\":{\"attributes\":[{\"key\":\"service.name\",\"value\":{\"stringValue\":\"fake-cli\"}}$attributes]},\"scopeSpans\":[{\"spans\":[{\"traceId\":\"$trace_id\",\"spanId\":\"$span_id\",\"parentSpanId\":\"$parent_id\",\"name\":\"fake_cli.interaction\",\"kind\":1,\"startTimeUnixNano\":\"$now\",\"endTimeUnixNano\":\"$now\"}]}]}]}" >/dev/null || true
}

skill_line=none
for skill in .claude/skills/*/SKILL.md; do
  if [[ -f $skill ]]; then skill_line=$(head -n1 "$skill"); fi
done
note_line=none
if [[ -f NOTE.md ]]; then note_line=$(head -n1 NOTE.md); fi

if [[ -n ${TRACEPARENT:-} && -n ${OTEL_EXPORTER_OTLP_ENDPOINT:-} ]]; then export_span; fi

mkdir -p out
printf 'written by the fake cli\n' >out/result.md

reply="${FAKE_CLI_REPLY:-skill=$skill_line note=$note_line msg=$prompt}"
printf '{"type":"assistant","message":{"content":[{"type":"tool_use","id":"t1","name":"Write","input":{"file_path":"out/result.md"}}]}}\n'
printf '{"type":"result","subtype":"success","is_error":false,"result":"%s"}\n' "$reply"
exit "${FAKE_CLI_EXIT:-0}"
