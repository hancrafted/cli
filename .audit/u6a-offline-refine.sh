#!/usr/bin/env bash
set -u
PROJECT=${1:?usage: u6a-offline-refine.sh <project> <binary>}
BINARY=${2:?usage: u6a-offline-refine.sh <project> <binary>}
HERE=$(cd "$(dirname "$0")" && pwd)
cd "$PROJECT" || exit 9
mkdir -p .scratch
cp "$HERE/u6a-proof-claude-stub.mjs" .scratch/claude-stub.mjs
failed=0
for id in WF01 WF02 WF03 WF04 WF05 WF06 CAL01 CAL02 CAL03 CAL04 CAL05 CAL06 CAL07 CAL08 CAL09; do
  echo "$id" > .scratch/case-id
  EVALS_CLAUDE_BIN="$PWD/.scratch/claude-stub.mjs" "$BINARY" eval refine -- --filter-providers '^claude$' --filter-metadata "id=$id" > ".scratch/offline-$id.log" 2>&1
  code=$?
  printf '%s\texit %s\n' "$id" "$code"
  [ "$code" -eq 0 ] || failed=$((failed + 1))
done
echo "cases failing: $failed"
exit $failed
