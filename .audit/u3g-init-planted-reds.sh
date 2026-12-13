#!/usr/bin/env bash
cd ~/Developer/cli/.claude/worktrees/agent-a8f069eb06b26511a || exit 9
OUT=.audit/u3g-init-planted-reds.tsv
[ -n "${APPEND:-}" ] || printf 'rule\tplant\tcheck\tclean_exit\tplanted_exit\tresult\n' > "$OUT"
revert() {
  git checkout -q HEAD -- packages
  git clean -qfd packages >/dev/null
}
plant() {
  local rule="$1" what="$2" check="$3" doit="$4"
  [ -z "${ONLY_PLANT:-}" ] || [[ "$what" == *"$ONLY_PLANT"* ]] || return 0
  bash -c "$check" >/dev/null 2>&1; local clean=$?
  bash -c "$doit" || { revert; printf '%s\t%s\t%s\t-\t-\tPLANT-MISSING\n' "$rule" "$what" "$check" | tee -a "$OUT"; return 0; }
  local log; log=$(bash -c "$check" 2>&1); local planted=$?
  revert
  local v=RED; [ "$clean" -ne 0 ] && v=DIRTY-BASELINE; [ "$planted" -eq 0 ] && v=STAYED-GREEN
  local failed; failed=$(printf '%s' "$log" | grep -oE '(FAIL in [a-z, -]*|[0-9]+ failed)' | head -1)
  printf '%s\t%s\t%s\t%s\t%s\t%s\n' "$rule" "$what" "$check" "$clean" "$planted" "$v${failed:+ ($failed)}" | tee -a "$OUT"
}
swap() {
  python3 -c '
import sys
path, old, new = sys.argv[1:4]
text = open(path).read()
if old not in text:
    sys.exit("plant target missing: " + old)
open(path, "w").write(text.replace(old, new, 1))
' "$1" "$2" "$3"
}
export -f swap
plantswap() { export PLANT_FILE="$4" PLANT_OLD="$5" PLANT_NEW="$6"; plant "$1" "$2" "$3" 'swap "$PLANT_FILE" "$PLANT_OLD" "$PLANT_NEW"'; }

INIT='npx vitest run --project init'
EVAL='cd packages/eval && ../../node_modules/.bin/vitest run --root . skills/drive/scripts/setup/setup.pure.test.ts'
I=packages/init/src

plantswap 'T1.2 drive setup emits hancrafted markdown check' 'U3g: learningsCheckCommand emits mh check again' "$EVAL" \
  packages/eval/skills/drive/scripts/setup/setup.pure.ts 'return `hancrafted markdown check --root' 'return `mh check --root'
plantswap 'T1.3 knip knows the hancrafted binary' 'U3g: knip.json without ignoreBinaries' "$INIT" \
  $I/integrations/knip-template.pure.ts '    ...binariesOutsideTheProject(selected),' ''
plantswap 'T1.3 knip knows the hancrafted binary' 'U3g: knip.json ignores .claude/** again (a hint)' "$INIT" \
  $I/integrations/knip-template.pure.ts "ignore: ['.agents/**']," "ignore: ['.agents/**', '.claude/**'],"
plantswap 'T1.4 tsconfig and module type' 'U3g: tsconfig without allowImportingTsExtensions' "$INIT" \
  $I/integrations/build-plan.pure.ts '    "allowImportingTsExtensions": true,
' ''
plantswap 'T1.4 tsconfig and module type' 'U3g: package.json patch without type module' "$INIT" \
  $I/integrations/build-plan.pure.ts "patch: { type: 'module', engines" "patch: { engines"
plantswap 'T3.3 dirty tree and no overwrite' 'U3g: a dirty repository passes the tree guard' "$INIT" \
  $I/detect/guard.pure.ts "if (tree.kind === 'repository' && !tree.clean)" "if (tree.kind === 'repository' && tree.clean && !tree.clean)"
plantswap 'T3.3 dirty tree and no overwrite' 'U3g: a non-empty folder outside git passes the tree guard' "$INIT" \
  $I/detect/guard.pure.ts "if (tree.kind === 'folder' && !tree.empty)" "if (tree.kind === 'folder' && tree.empty && !tree.empty)"
plantswap 'T3.3 dirty tree and no overwrite' 'U3g: a differing package.json script is no conflict' "$INIT" \
  $I/apply/conflicts.pure.ts 'if (existing === undefined || existing === command) return [];' 'return [];'
plantswap 'T3.3 dirty tree and no overwrite' 'U3g: the plan conflict check finds nothing' "$INIT" \
  $I/apply/conflicts.pure.ts 'return [...new Set(actions.flatMap((action) => conflictsOf(action, existingAt)))];' 'return [];'
plantswap 'T3.4 a failed init is undone' 'U3g: no restore after a failure' "$INIT" \
  $I/command/init-command.impure.ts '    await restore();
' ''
plantswap 'T3.4 a failed init is undone' 'U3g: restore keeps the paths init created' "$INIT" \
  $I/apply/rollback.impure.ts 'if (!before.has(entry)) fs.remove' 'if (before.has(entry)) fs.remove'
plantswap 'T3.4 a failed init is undone' 'U3g: restore leaves .git/config as init left it' "$INIT" \
  $I/apply/rollback.impure.ts "if (config.kind === 'text') fs.write(configPath, config.text);" ''
plantswap 'T3.5 no terminal and no --yes' 'U3g: init asks without a terminal again' "$INIT" \
  $I/command/init-command.impure.ts 'if (!args.yes && !session.ports.machine.interactive) {' 'if (args.yes && !args.yes) {'
plantswap 'T3.6 init plans with the adr planner' 'U3g: an unlink change is dropped' "$INIT" \
  $I/integrations/archgate.pure.ts "unlink: (change) => ({ kind: 'remove', path: change.path })," "unlink: (change) => ({ kind: 'notice', message: change.path }),"
plantswap 'T3.6 init plans with the adr planner' 'U3g: a link blocked by a file is not planned' "$INIT" \
  $I/integrations/archgate.pure.ts '      ...linksInTheWay.map(' '      ...[].map('
plantswap 'T3.6 init plans with the adr planner' 'U3g: the symlink step removes a file at a link path again' "$INIT" \
  $I/apply/apply-files.impure.ts "if (existing !== undefined && existing !== 'symlink') {" "if (existing === 'directory') {"
