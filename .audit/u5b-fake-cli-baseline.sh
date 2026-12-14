#!/bin/sh
set -eu

skills=${1:?usage: u5b-fake-cli-baseline.sh <skills-clone> [skills-ref] [strip]}
ref=${2:-95ee16e5d99dbd26f12e2bcbb13425476a7c17ac}
mode=${3:-whole}
audit=$(cd "$(dirname "$0")" && pwd)
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

git clone -q "$skills" "$work/skills"
git -C "$work/skills" checkout -q "$ref"
if [ "$mode" = strip ]; then
  node "$audit/u5b-eval-strip.mjs" strip "$work/skills" >/dev/null
  git -C "$work/skills" -c user.name=u5b -c user.email=u5b@localhost commit -qam "u5b strip"
fi
(cd "$work/skills" && npm ci --ignore-scripts --no-audit --no-fund >/dev/null && npm run evals -- fake-cli >"$work/run.log" 2>&1) || {
  tail -40 "$work/run.log"
  exit 1
}
run=$(ls -d "$work"/skills/evals/skills/fake-cli/results/*/ | tail -1)
node "$audit/u5b-fake-cli-rows.mjs" "$run/promptfoo.json" >"$work/rows.tsv"
status=0
diff "$audit/u5b-fake-cli-baseline.tsv" "$work/rows.tsv" || status=1
diff "$audit/u5b-fake-cli-baseline.report.md" "$run/report.md" || status=1
grep ' spans in ' "$work/run.log"
if [ "$status" -eq 0 ]; then echo "SAME: fake-cli rows and report match the baseline ($mode at $(git -C "$work/skills" rev-parse --short HEAD))"; else echo "DIFFERENT from the baseline"; fi
exit "$status"
