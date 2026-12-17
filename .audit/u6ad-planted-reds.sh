#!/usr/bin/env bash
AUDIT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$AUDIT_DIR/.." || exit 9
. "$AUDIT_DIR/lib/plant.sh"
PLANT_FORMAT=plain
OUT=.audit/u6ad-planted-reds.tsv
printf 'rule\tplant\tcheck\tclean_exit\tplanted_exit\tresult\n' > "$OUT"

VERIFY="npx vitest run --project verify packages/verify/src/schedule/archgate-requirement.test.ts"
UPDATE="npx vitest run --project init packages/init/src/update/update-command.test.ts packages/init/src/update/husky-blocks.test.ts"
V=packages/verify/src

R1="U6ad verify skips archgate, naming why, in a repo with no .archgate/adrs folder here or above"
R2="U6ad verify runs archgate when a .archgate/adrs folder sits at the root or any folder above it"
R3="U6ad update tells the user to uninstall a retired dependency only if nothing else uses it"

plantswap "$R1" "verify commit's archgate step ignores the need" "$VERIFY" "$V/plan/plans.pure.ts" "  needs: 'archgate-project',
  args: ['check', ...CONSOLE_REPORT]," "  args: ['check', ...CONSOLE_REPORT],"
plantswap "$R1" "verify all's archgate step ignores the need" "$VERIFY" "$V/plan/plans.pure.ts" "  needs: 'archgate-project',
  args: ['check', '--base'," "  args: ['check', '--base',"
plantswap "$R1" "a bare .archgate folder counts as a project" "$VERIFY" "$V/facts/capabilities.impure.ts" "join(folder, ARCHGATE_ADRS_FOLDER)" "join(folder, '.archgate')"
plantswap "$R1" "an adrs file counts as a project" "$VERIFY" "$V/facts/capabilities.impure.ts" "ARCHGATE_ADRS_FOLDER) as AbsolutePath, true) === 'directory')" "ARCHGATE_ADRS_FOLDER) as AbsolutePath, true) !== undefined)"
plantswap "$R1" "the skip line loses its reason" "$VERIFY" "$V/schedule/step-report.pure.ts" "'archgate-project': 'has no .archgate/adrs folder here or above'," "'archgate-project': 'has no configuration',"
plantswap "$R2" "the walk checks only the root, not the folders above it" "$VERIFY" "$V/facts/capabilities.impure.ts" "if (dirname(folder) === folder) return false;" "return false;"
plantswap "$R3" "the report goes back to the unconditional wording" "$UPDATE" "packages/init/src/update/report.pure.ts" "; if nothing else uses it, remove with" "; remove with"
