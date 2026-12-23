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
  differs=0
  diff "$audit/u5b-fake-cli-baseline.tsv" "$work/rows.tsv" || differs=1
  grep -Eq '^Tested commit: `[0-9a-f]{40}`$' "$run/report.md" || { echo 'report names no tested commit'; differs=1; }
  sed '/^Tested commit: /{N;d;}' "$run/report.md" | diff "$audit/u5b-fake-cli-baseline.report.md" - || differs=1
  if [ "$differs" -eq 0 ]; then echo "SAME: fake-cli rows, span names per row and report match the baseline ($label)"; else echo "DIFFERENT from the baseline ($label)"; fi
  return "$differs"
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
    if [ -n "${2:-}" ]; then run_command="$2"; else run_command="node $root/packages/cli/src/main.ts"; fi
    runs=${U5D_RUNS:-2}
    n=1
    while [ "$n" -le "$runs" ]; do
      (
        code=0
        cd "$root" && $run_command eval fake-cli --repo packages/eval >"$work/run-$n.log" 2>&1 || code=$?
        echo "$code" >"$work/run-$n.code"
      ) &
      n=$((n + 1))
    done
    wait
    failures=0
    n=1
    while [ "$n" -le "$runs" ]; do
      code=$(cat "$work/run-$n.code" 2>/dev/null || echo unknown)
      if [ "$code" != 0 ]; then
        echo "run $n of $runs failed (exit $code)"
        tail -40 "$work/run-$n.log"
        failures=$((failures + 1))
      else
        grep ' spans in ' "$work/run-$n.log"
        created=$(sed -n 's/^fake-cli at .*results in \(.*\)$/\1/p' "$work/run-$n.log" | head -1)
        compare "$eval_folder/$created" "run $n of $runs, ${2:-node packages/cli/src/main.ts} on $(git -C "$root" rev-parse --short HEAD)" || failures=$((failures + 1))
        rm -rf "${eval_folder:?}/$created"
      fi
      n=$((n + 1))
    done
    [ "$failures" -eq 0 ] || echo "$failures of $runs runs failed or differ"
    [ "$failures" -eq 0 ]
    ;;
  *)
    echo "$usage" >&2
    exit 2
    ;;
esac
