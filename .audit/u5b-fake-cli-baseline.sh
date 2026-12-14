#!/bin/sh
set -eu

usage='usage: u5b-fake-cli-baseline.sh cli [binary] | skills <skills-clone> [skills-ref] [strip] | capture <skills-clone> [skills-ref]'
mode=${1:?$usage}
audit=$(cd "$(dirname "$0")" && pwd)
root=$(cd "$audit/.." && pwd)
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
default_ref=95ee16e5d99dbd26f12e2bcbb13425476a7c17ac

compare() {
  run=$1
  label=$2
  node "$audit/u5b-fake-cli-rows.mjs" "$run/promptfoo.json" >"$work/rows.tsv"
  status=0
  diff "$audit/u5b-fake-cli-baseline.tsv" "$work/rows.tsv" || status=1
  diff "$audit/u5b-fake-cli-baseline.report.md" "$run/report.md" || status=1
  if [ "$status" -eq 0 ]; then echo "SAME: fake-cli rows, span names per row and report match the baseline ($label)"; else echo "DIFFERENT from the baseline ($label)"; fi
  return "$status"
}

skills_run() {
  clone=$1
  ref=${2:-$default_ref}
  git clone -q "$clone" "$work/skills"
  git -C "$work/skills" checkout -q "$ref"
  if [ "${3:-whole}" = strip ]; then
    node "$audit/u5b-eval-strip.mjs" strip "$work/skills" >/dev/null
    git -C "$work/skills" -c user.name=u5b -c user.email=u5b@localhost commit -qam "u5b strip"
  fi
  (cd "$work/skills" && npm ci --ignore-scripts --no-audit --no-fund >/dev/null && npm run evals -- fake-cli >"$work/run.log" 2>&1) || {
    tail -40 "$work/run.log"
    exit 1
  }
  grep ' spans in ' "$work/run.log"
  skills_folder=$(ls -d "$work"/skills/evals/skills/fake-cli/results/*/ | tail -1)
}

case $mode in
  skills)
    skills_run "${2:?$usage}" "${3:-}" "${4:-whole}"
    compare "$skills_folder" "skills $(git -C "$work/skills" rev-parse --short HEAD), ${4:-whole}"
    ;;
  capture)
    skills_run "${2:?$usage}" "${3:-}"
    node "$audit/u5b-fake-cli-rows.mjs" "$skills_folder/promptfoo.json" >"$audit/u5b-fake-cli-baseline.tsv"
    cp "$skills_folder/report.md" "$audit/u5b-fake-cli-baseline.report.md"
    echo "baseline rewritten from skills $(git -C "$work/skills" rev-parse --short HEAD)"
    ;;
  cli)
    eval_folder="$root/packages/eval"
    results="$eval_folder/evals/skills/fake-cli/results"
    mkdir -p "$results"
    ls "$results" >"$work/before"
    if [ -n "${2:-}" ]; then run_command="$2"; else run_command="node $root/packages/cli/src/main.ts"; fi
    (cd "$root" && $run_command eval fake-cli --repo packages/eval >"$work/run.log" 2>&1) || {
      tail -40 "$work/run.log"
      exit 1
    }
    grep ' spans in ' "$work/run.log"
    ls "$results" | grep -vxFf "$work/before" | while read -r created; do echo "$results/$created"; done >"$work/created"
    status=0
    compare "$(tail -1 "$work/created")" "${2:-node packages/cli/src/main.ts} on $(git -C "$root" rev-parse --short HEAD)" || status=1
    while read -r created; do rm -rf "$created"; done <"$work/created"
    exit "$status"
    ;;
  *)
    echo "$usage" >&2
    exit 2
    ;;
esac
