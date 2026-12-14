#!/usr/bin/env bash
AUDIT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
CLAUDE="${1:-claude}"
RUNS="${2:-3}"
TRACE=0af7651916cd43dd8448eb211c80319c
PARENT=b7ad6b7169203331
DELAY='{"hooks":{"SessionStart":[{"hooks":[{"type":"command","command":"sleep 2"}]}]}}'
SCRATCH="$(mktemp -d)"
SANDBOX="$SCRATCH/localhost-only.sb"
printf '(version 1)\n(allow default)\n(deny network-outbound)\n(allow network-outbound (remote ip "localhost:*"))\n(allow network-outbound (remote unix-socket))\n' > "$SANDBOX"

if sandbox-exec -f "$SANDBOX" curl -s -m 5 -o /dev/null https://api.anthropic.com/; then
  echo "the sandbox let a request leave localhost; stopping" >&2
  exit 9
fi

one_run() {
  local arm="$1" folder="$SCRATCH/$1-$2" api otlp server settings=()
  mkdir -p "$folder/home" "$folder/work/.claude/skills/probe"
  printf -- '---\nname: probe\ndescription: probe skill\n---\nSay ok.\n' > "$folder/work/.claude/skills/probe/SKILL.md"
  git -C "$folder/work" init -q
  api=$((20000 + RANDOM % 20000)); otlp=$((api + 1))
  node "$AUDIT_DIR/u5c2-d1-stub-servers.mjs" "$api" "$otlp" "$folder" & server=$!
  sleep 0.5
  [ "$arm" = delay ] && settings=(--settings "$DELAY")
  (cd "$folder/work" && env -i PATH="$PATH" HOME="$folder/home" TMPDIR="$folder/home" \
    ANTHROPIC_API_KEY=sk-ant-dummy-not-a-key ANTHROPIC_BASE_URL="http://127.0.0.1:$api" \
    CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC=1 DISABLE_AUTOUPDATER=1 \
    TRACEPARENT="00-$TRACE-$PARENT-01" \
    CLAUDE_CODE_ENABLE_TELEMETRY=1 CLAUDE_CODE_ENHANCED_TELEMETRY_BETA=1 \
    OTEL_TRACES_EXPORTER=otlp OTEL_METRICS_EXPORTER=none OTEL_LOGS_EXPORTER=none \
    OTEL_EXPORTER_OTLP_PROTOCOL=http/protobuf OTEL_EXPORTER_OTLP_ENDPOINT="http://127.0.0.1:$otlp" \
    sandbox-exec -f "$SANDBOX" "$CLAUDE" -p 'say ok' --output-format stream-json --verbose \
      --session-id "$(uuidgen | tr 'A-Z' 'a-z')" --permission-mode acceptEdits \
      --allowedTools 'Read,Write,Edit,Glob,Grep,Skill,Bash(ls:*)' --setting-sources project,local \
      ${settings[@]+"${settings[@]}"} > "$folder/stdout.jsonl" 2> "$folder/stderr.txt")
  local code=$?
  sleep 1
  kill "$server"; wait "$server" 2>/dev/null
  printf '%s\t%s\t%s\t%s\t%s\t%s\n' "$arm" "$2" "$code" \
    "$(grep -c '^POST /v1/messages' "$folder/api.log" 2>/dev/null)" \
    "$(grep -o "$TRACE" "$folder/otlp.hex" 2>/dev/null | wc -l | tr -d ' ')" \
    "$(grep -o "$PARENT" "$folder/otlp.hex" 2>/dev/null | wc -l | tr -d ' ')"
}

"$CLAUDE" --version
printf 'arm\trun\texit\tstub_requests\tspans_in_run_trace\tspans_under_run_span\n'
for run in $(seq 1 "$RUNS"); do
  one_run delay "$run"
  one_run none "$run"
done
rm -rf "$SCRATCH"
