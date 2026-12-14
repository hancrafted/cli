#!/usr/bin/env bash
AUDIT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$AUDIT_DIR/.." || exit 9
. "$AUDIT_DIR/lib/plant.sh"
PLANT_FORMAT=vitest
OUT=.audit/u6c7-planted-reds.tsv
[ -n "${APPEND:-}" ] || printf 'rule\tplant\tcheck\tclean_exit\tplanted_exit\tresult\tfailed\tfirst\tassertion\n' > "$OUT"

APPLY=packages/init/src/apply
RUN="npx vitest run --project init"
CONFLICTS="$RUN $APPLY/conflicts.test.ts"
SAFETY="$RUN packages/init/src/command/init-safety.test.ts"
BLOCK="$RUN $APPLY/managed-block.test.ts"

R1="1 init judges with decide, no judge left behind"
R2="2 a differing existing file is never written by init"
R3="3 npm placeholders are the known bases"
R4="4 managed block markers match whole lines"

plant "$R1" "a per-action judge table is left in the apply folder" "npx oxlint $APPLY/judges.pure.ts && npx fallow" 'printf "export const JUDGES = { writeFile: () => [] as string[] };\n" > '"$APPLY"'/judges.pure.ts'
plantswap "$R2" "the no-base decision runs with --force, so a differing tool file is replaced" "$CONFLICTS" "$APPLY/conflicts.pure.ts" "force: 'off'" "force: 'all'"
plantswap "$R2" "the same plant seen from the command: init overwrites an existing knip.json" "$SAFETY" "$APPLY/conflicts.pure.ts" "force: 'off'" "force: 'all'"
plantswap "$R2" "a differing existing file with no base reads as ours, so decide replaces it" "$SAFETY" "packages/init/src/update/decide.pure.ts" "return base.digest === digest(current) ? 'ours' : 'theirs';" "return 'ours';"
plantswap "$R3" "the failing npm test script is no longer a known base" "$CONFLICTS" "$APPLY/conflicts.pure.ts" "  know({ kind: 'json', path: relPath('package.json'), pointer: '/scripts/test' }, NPM_TEST_PLACEHOLDER);" ""
plantswap "$R3" "the plan's replacing values are no longer known bases" "$CONFLICTS" "$APPLY/conflicts.pure.ts" "      know({ kind: 'json', path: relPath(action.path), pointer: pointerOf(dotted) }, value);" ""
plantswap "$R4" "a marker line that only starts with ours is taken as ours" "$BLOCK" "packages/init/src/update/block.pure.ts" "if (line.trim() === wanted)" "if (line.trim().startsWith(wanted))"
plantswap "$R4" "init matches the begin marker anywhere in the text" "$BLOCK" "$APPLY/managed-block.pure.ts" "  const span = blockSpan(locator, existing);
  if (span === undefined)" "  const at = existing.indexOf('# harness:begin');
  const span = at === -1 ? undefined : { from: at, to: existing.indexOf('# harness:end') + '# harness:end'.length };
  if (span === undefined)"
