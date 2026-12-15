#!/usr/bin/env bash
AUDIT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$AUDIT_DIR/.." || exit 9
. "$AUDIT_DIR/lib/plant.sh"
PLANT_FORMAT=vitest
OUT=.audit/u6k-planted-reds.tsv
[ -n "${APPEND:-}" ] || printf 'defect\tplant\tcheck\tclean_exit\tplanted_exit\tresult\tred_tests\tfirst_red_test\tfirst_assertion\n' > "$OUT"

I=packages/init/src
E=packages/eval/evals/harness/promptfoo
INIT_FAST="npx vitest run $I/integrations/skills.test.ts $I/update/args.test.ts"
EVAL_SLOW="npx vitest run -c vitest.slow.config.ts $E/run.slow.test.ts"

plantswap 'D1' 'init writes .scratch/ unanchored' "$INIT_FAST" \
  "$I/integrations/skills.pure.ts" "'/.scratch/'" "'.scratch/'"
plantswap 'D2' 'a repeated --force=<path> replaces the paths before it' "$INIT_FAST" \
  "$I/update/args.pure.ts" "paths: [...before.paths, ...next.paths]" "paths: next.paths"
plantswap 'D2' 'a bare --force beside --force=<path> lets the last one win' "$INIT_FAST" \
  "$I/update/args.pure.ts" "if (before.kind !== 'off' && before.kind !== next.kind) return { ...collected, problem: MIXED_FORCE };" ""
plantswap 'D3' 'a run with no row exits with promptfoo code' "$EVAL_SLOW" \
  "$E/run.ts" "  if (storeRun(surroundings, args, prepared) === 0) {" "  if (storeRun(surroundings, args, prepared) === -1) {"
