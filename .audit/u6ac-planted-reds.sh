#!/usr/bin/env bash
AUDIT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$AUDIT_DIR/.." || exit 9
. "$AUDIT_DIR/lib/plant.sh"
PLANT_FORMAT=plain
OUT=.audit/u6ac-planted-reds.tsv
printf 'rule\tplant\tcheck\tclean_exit\tplanted_exit\tresult\n' > "$OUT"

VERIFY="npx vitest run --project verify packages/verify/src/schedule/typescript-input-requirement.test.ts"
V=packages/verify/src

R1="U6ac verify skips typecheck, naming why, when tsc has no TypeScript input"
R2="U6ac verify runs typecheck when git lists any .ts, .mts, .cts or .tsx file, even outside the tsconfig include"
R3="U6ac verify keeps typecheck for an allowJs project whose only inputs are .js files"
R4="U6ac verify runs typecheck when tsc reports another error code beside TS18003"
R5="U6ac verify skips typecheck with no TypeScript input even when the environment forces colored tsc output"

plantswap "$R1" "typecheck ignores the input requirement" "$VERIFY" "$V/plan/plans.pure.ts" "  requires: { bin: 'tsc', needs: 'typescript-input' },
" ""
plantswap "$R1" "the tsc probe treats every project as having input" "$VERIFY" "$V/facts/typescript-input.pure.ts" "return !(codes.size === 1 && codes.has(TSC_NO_INPUTS_CODE));" "return true;"
plantswap "$R1" "the skip line loses its reason" "$VERIFY" "$V/schedule/step-report.pure.ts" "'typescript-input': 'found no TypeScript input to check'," "'typescript-input': 'has no configuration',"
plantswap "$R2" "the listing ignores .mts, .cts and .tsx" "$VERIFY" "$V/facts/typescript-input.pure.ts" "['.ts', '.mts', '.cts', '.tsx']" "['.ts']"
plantswap "$R2" "the listing is never consulted" "$VERIFY" "$V/facts/capabilities.impure.ts" "if (listed.status === 0 && listed.stdout !== '') return true;" "if (listed.status === 0 && false) return true;"
plantswap "$R3" "the tsc probe treats every project as having no input" "$VERIFY" "$V/facts/typescript-input.pure.ts" "return !(codes.size === 1 && codes.has(TSC_NO_INPUTS_CODE));" "return false;"
plantswap "$R4" "TS18003 alongside another error code reads as no input" "$VERIFY" "$V/facts/typescript-input.pure.ts" "codes.size === 1 && codes.has(TSC_NO_INPUTS_CODE)" "codes.has(TSC_NO_INPUTS_CODE)"
plantswap "$R5" "the probe drops --pretty false" "$VERIFY" "$V/facts/typescript-input.pure.ts" "['--listFilesOnly', '--pretty', 'false']" "['--listFilesOnly']"
