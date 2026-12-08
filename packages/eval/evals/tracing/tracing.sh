#!/usr/bin/env bash
set -euo pipefail

readonly PHOENIX_VERSION=22.2.0
readonly HARNESS_TRACING_REF=e75fb46fb7b3c2fb70b926b08a1f9362d2551719
readonly PYTHON_VERSION=3.12
readonly PHOENIX_URL=http://127.0.0.1:6006

tracing_dir=$(cd "$(dirname "$0")" && pwd)
phoenix_dir=${PHOENIX_WORKING_DIR:-$HOME/.phoenix}
pid_file=$phoenix_dir/phoenix.pid
log_file=$phoenix_dir/phoenix.log
harness_venv=$tracing_dir/.venv
harness_bin=$harness_venv/bin/arize-harness

readonly CLAUDE_EVENTS="SessionStart:session-start SessionEnd:session-end UserPromptSubmit:user-prompt-submit UserPromptExpansion:user-prompt-expansion PreToolUse:pre-tool-use PostToolUse:post-tool-use PostToolUseFailure:post-tool-use-failure Stop:stop StopFailure:stop-failure SubagentStart:subagent-start SubagentStop:subagent-stop Notification:notification PermissionRequest:permission-request PermissionDenied:permission-denied PreCompact:pre-compact PostCompact:post-compact"
readonly COPILOT_EVENTS="SessionStart:session-start UserPromptSubmit:user-prompt PreToolUse:pre-tool PostToolUse:post-tool Stop:stop SubagentStop:subagent-stop"

usage() {
  cat <<EOF
Usage: evals/tracing/tracing.sh <command>

  start                 start Phoenix $PHOENIX_VERSION on $PHOENIX_URL (loopback, auth off)
  stop                  stop it
  status                say whether it is up
  install               install the Arize hooks into $harness_venv
  claude-settings       print a settings JSON for: claude --settings <file>
  copilot-hooks <dir>   write <dir>/.github/hooks/arize-tracing.json

Hooks copy EVAL_RUN_ATTRIBUTES (k1=v1,k2=v2) onto every span; Claude Code
drops OTEL_* variables before it runs a hook, so the run sets this name.
EOF
}

is_up() {
  curl -sf "$PHOENIX_URL/healthz" >/dev/null 2>&1
}

start() {
  if is_up; then
    echo "Phoenix is already up: $PHOENIX_URL"
    return
  fi
  mkdir -p "$phoenix_dir"
  PHOENIX_HOST=127.0.0.1 PHOENIX_PORT=6006 PHOENIX_GRPC_PORT=4317 \
    PHOENIX_WORKING_DIR="$phoenix_dir" PHOENIX_TELEMETRY_ENABLED=false \
    nohup uvx --python "$PYTHON_VERSION" "arize-phoenix==$PHOENIX_VERSION" serve \
    >"$log_file" 2>&1 &
  echo $! >"$pid_file"
  for _ in $(seq 1 120); do
    if is_up; then
      echo "Phoenix is up: $PHOENIX_URL (data: $phoenix_dir, log: $log_file)"
      return
    fi
    sleep 1
  done
  echo "Phoenix did not come up; see $log_file" >&2
  exit 1
}

stop() {
  if [[ -f $pid_file ]] && kill "$(cat "$pid_file")" 2>/dev/null; then
    rm -f "$pid_file"
    echo "Phoenix stopped"
  else
    rm -f "$pid_file"
    echo "Phoenix was not started by this script"
  fi
}

status() {
  if is_up; then echo "up: $PHOENIX_URL"; else echo "down"; fi
}

install() {
  uv venv --quiet --allow-existing --python "$PYTHON_VERSION" "$harness_venv"
  uv pip install --quiet --python "$harness_venv/bin/python" \
    "coding-harness-tracing @ git+https://github.com/Arize-ai/coding-harness-tracing@$HARNESS_TRACING_REF"
  echo "Installed $harness_bin"
}

require_harness() {
  if [[ ! -x $harness_bin ]]; then
    echo "Run 'evals/tracing/tracing.sh install' first" >&2
    exit 1
  fi
}

hook_prefix() {
  # shellcheck disable=SC2016
  printf 'OTEL_RESOURCE_ATTRIBUTES=\\\"${EVAL_RUN_ATTRIBUTES:-}\\\" '
}

tracing_env_json() {
  printf '{"PHOENIX_ENDPOINT":"%s","ARIZE_LOG_PROMPTS":"true","ARIZE_LOG_TOOL_DETAILS":"true","ARIZE_LOG_TOOL_CONTENT":"true"}' "$PHOENIX_URL"
}

claude_settings() {
  require_harness
  local entries=() pair
  for pair in $CLAUDE_EVENTS; do
    entries+=("\"${pair%%:*}\":[{\"hooks\":[{\"type\":\"command\",\"command\":\"$(hook_prefix)'$harness_bin' hook claude ${pair#*:}\"}]}]")
  done
  local IFS=,
  printf '{"env":%s,"hooks":{%s}}\n' "$(tracing_env_json)" "${entries[*]}"
}

copilot_hooks() {
  require_harness
  local workspace=${1:?copilot-hooks needs a workspace directory}
  local entries=() pair
  for pair in $COPILOT_EVENTS; do
    entries+=("\"${pair%%:*}\":[{\"type\":\"command\",\"command\":\"$(hook_prefix)'$harness_bin' hook copilot ${pair#*:}\",\"env\":$(tracing_env_json)}]")
  done
  local IFS=,
  mkdir -p "$workspace/.github/hooks"
  printf '{"version":1,"hooks":{%s}}\n' "${entries[*]}" >"$workspace/.github/hooks/arize-tracing.json"
  echo "Wrote $workspace/.github/hooks/arize-tracing.json"
}

case ${1:-} in
  start) start ;;
  stop) stop ;;
  status) status ;;
  install) install ;;
  claude-settings) claude_settings ;;
  copilot-hooks) copilot_hooks "${2:-}" ;;
  *) usage; exit 2 ;;
esac
