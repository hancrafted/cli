#!/bin/sh
set -eu

usage='usage: fake-cli-baseline.sh cli [binary] | skills <skills-clone> [skills-ref] [strip] | capture <skills-clone> [skills-ref]'
mode=${1:?$usage}
folder=$(cd "$(dirname "$0")" && pwd)
root=$(cd "$folder/../.." && pwd)
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
default_ref=95ee16e5d99dbd26f12e2bcbb13425476a7c17ac

compare() {
  run=$1
  label=$2
  node "$folder/rows.mjs" "$run/promptfoo.json" >"$work/rows.tsv"
  differs=0
  diff "$folder/baseline.tsv" "$work/rows.tsv" || differs=1
  diff "$folder/baseline.report.md" "$run/report.md" || differs=1
  if [ "$differs" -eq 0 ]; then echo "SAME: fake-cli rows, span names per row and report match the baseline ($label)"; else echo "DIFFERENT from the baseline ($label)"; fi
  return "$differs"
}

skills_run() {
  clone=$1
  ref=${2:-$default_ref}
  git clone -q "$clone" "$work/skills"
  git -C "$work/skills" checkout -q "$ref"
  if [ "${3:-whole}" = strip ]; then
    node "$root/scripts/eval-strip/eval-strip.mjs" strip "$work/skills" >/dev/null
    git -C "$work/skills" -c user.name=u5b -c user.email=u5b@localhost commit -qam "u5b strip"
  fi
  (cd "$work/skills" && npm ci --ignore-scripts --no-audit --no-fund >/dev/null && npm run evals -- fake-cli >"$work/run.log" 2>&1) || {
    tail -40 "$work/run.log"
    exit 1
  }
  grep ' spans in ' "$work/run.log"
  skills_folder=$(ls -d "$work"/skills/evals/skills/fake-cli/results/*/ | tail -1)
}

make_probe() {
  harness="$root/packages/evals/evals/harness"
  mkdir -p "$1/evals" "$1/skills"
  ln -s "$harness" "$1/evals/harness"
  ln -s "$root/node_modules" "$1/node_modules"
  cp -R "$harness/testing/skills/sample-skill" "$1/skills/"
  git -C "$1" init -q
  git -C "$1" add skills
  git -C "$1" -c user.name=probe -c user.email=probe@localhost commit -q -m probe
}

case $mode in
  skills)
    skills_run "${2:?$usage}" "${3:-}" "${4:-whole}"
    compare "$skills_folder" "skills $(git -C "$work/skills" rev-parse --short HEAD), ${4:-whole}"
    ;;
  capture)
    skills_run "${2:?$usage}" "${3:-}"
    node "$folder/rows.mjs" "$skills_folder/promptfoo.json" >"$folder/baseline.tsv"
    cp "$skills_folder/report.md" "$folder/baseline.report.md"
    echo "baseline rewritten from skills $(git -C "$work/skills" rev-parse --short HEAD)"
    ;;
  cli)
    probe="$work/probe"
    make_probe "$probe"
    if [ -n "${2:-}" ]; then run_command="$2"; else run_command="node $root/packages/cli/src/main.ts"; fi
    runs=${U5D_RUNS:-2}
    n=1
    while [ "$n" -le "$runs" ]; do
      (
        code=0
        cd "$root" && $run_command evals fake-cli --repo "$probe" >"$work/run-$n.log" 2>&1 || code=$?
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
        compare "$probe/$created" "run $n of $runs, ${2:-node packages/cli/src/main.ts} on $(git -C "$root" rev-parse --short HEAD)" || failures=$((failures + 1))
        rm -rf "${probe:?}/$created"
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
