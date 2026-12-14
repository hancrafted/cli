#!/usr/bin/env bash
AUDIT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$AUDIT_DIR/.." || exit 9
. "$AUDIT_DIR/lib/plant.sh"
PLANT_FORMAT=plain
OUT=.audit/u5f-planted-reds.tsv
SKILLS=${SKILLS:?SKILLS names a skills clone that has 95ee16e and 038909e}
[ -n "${APPEND:-}" ] || printf 'rule\tplant\tcheck\tclean_exit\tplanted_exit\tresult\n' > "$OUT"

revert() {
  git reset -q
  git checkout -q HEAD -- .
  git clean -qfd packages scripts .archgate .audit >/dev/null
}

H=packages/eval/evals/harness
CONFIGS='npx vitest run scripts/vitest-configs.test.ts'
READER='npx vitest run --project eval results-reader'
SYNC=".audit/u5f-sync-skills.sh $SKILLS 95ee16e 038909e --no-merge"

plantswap "1 the eval slow lane gives hooks the 60 s of its tests" "the eval hook timeout is back at 10 s" "$CONFIGS" vitest.slow.config.ts $'testTimeout: Math.round(60_000 * timeoutScale),\n          hookTimeout: Math.round(60_000 * timeoutScale),' $'testTimeout: Math.round(60_000 * timeoutScale),\n          hookTimeout: Math.round(10_000 * timeoutScale),'
plantswap "1 the eval slow lane gives hooks the 60 s of its tests" "the eval hook timeout ignores the timeout scale" "$CONFIGS" vitest.slow.config.ts 'hookTimeout: Math.round(60_000 * timeoutScale)' 'hookTimeout: 60_000'
plantswap "2 a row that only failed a grader carries no run error" "every failed row keeps its error" "$READER" $H/promptfoo/results-reader.pure.ts "row.failureReason === PROMPTFOO_FAILURE_ERROR ? text(row.error) : undefined" "text(row.error)"
plantswap "3 the sync script proves each rewritten commit against its source" "the rewrite lands in another folder" "$SYNC" .audit/u5f-sync-skills.sh 'subdir=packages/eval' 'subdir=packages/evalx'
plantswap "3 the sync script proves each rewritten commit against its source" "the tree comparison reads the wrong path" "$SYNC" .audit/u5f-sync-skills.sh '"$new:$subdir")" ] ||' '"$new:$subdir/evals")" ] ||'
