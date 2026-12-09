#!/usr/bin/env bash
set -euo pipefail

readonly PHOENIX_VERSION=22.2.0
readonly PYTHON_VERSION=3.12
readonly PHOENIX_URL=http://127.0.0.1:6006

phoenix_dir=${PHOENIX_WORKING_DIR:-$HOME/.phoenix}
pid_file=$phoenix_dir/phoenix.pid
log_file=$phoenix_dir/phoenix.log

usage() {
  cat <<EOF
Usage: evals/tracing/tracing.sh <command>

  start                 start Phoenix $PHOENIX_VERSION on $PHOENIX_URL (loopback, auth off)
  stop                  stop it
  status                say whether it is up

The CLIs export their own OpenTelemetry traces to $PHOENIX_URL; the eval
adapters set the variables (evals/agents/trace-environment.pure.ts).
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

case ${1:-} in
  start) start ;;
  stop) stop ;;
  status) status ;;
  *) usage; exit 2 ;;
esac
