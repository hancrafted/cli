#!/usr/bin/env bash
cd "$(dirname "$0")/.." || exit 9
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
  $I/apply/conflicts.pure.ts 'return [...new Set(actions.flatMap((action) => conflictsOf(action, project)))];' 'return [];'
plantswap 'T3.4 a failed init is undone' 'U3g: no restore after a failure' "$INIT" \
  $I/command/init-command.impure.ts '    await restore();
' ''
plantswap 'T3.4 a failed init is undone' 'U3g: restore keeps the paths init created' "$INIT" \
  $I/apply/rollback.impure.ts 'if (!before.has(entry)) ports.fs.remove' 'if (before.has(entry)) ports.fs.remove'
plantswap 'T3.4 a failed init is undone' 'U3g: restore leaves .git/config as init left it' "$INIT" \
  $I/apply/rollback.impure.ts "if (config.kind === 'text') ports.fs.write(configPath, config.text);" ''
plantswap 'T3.5 no terminal and no --yes' 'U3g: init asks without a terminal again' "$INIT" \
  $I/command/init-command.impure.ts 'if (!args.yes && !session.ports.machine.interactive) {' 'if (args.yes && !args.yes) {'
plantswap 'T3.6 init plans with the adr planner' 'U3g: an unlink change is dropped' "$INIT" \
  $I/integrations/archgate.pure.ts "unlink: (change) => ({ kind: 'remove', path: change.path })," "unlink: (change) => ({ kind: 'notice', message: change.path }),"
plantswap 'T3.6 init plans with the adr planner' 'U3g: a link blocked by a file is not planned' "$INIT" \
  $I/integrations/archgate.pure.ts '      ...linksInTheWay.map(' '      ...[].map('
plantswap 'T3.6 init plans with the adr planner' 'U3g: the symlink step removes a file at a link path again' "$INIT" \
  $I/apply/apply-files.impure.ts "if (existing !== undefined && existing !== 'symlink') {" "if (existing === 'directory') {"

REPRO_C1='npm run build:bin >/dev/null 2>&1 && bash .audit/u3g-repro-c1.sh'
REPRO_P='npm run build:bin >/dev/null 2>&1 && bash .audit/u3g-repro-p.sh'
R='U3g review'

plantswap "$R 1 rollback from the plan" 'U3g review: restore skips the planned paths' "$INIT" \
  $I/apply/rollback.impure.ts '    putBack(ports, cwd, priors);
' ''
plantswap "$R 1 rollback from the plan" 'U3g review: C1 replay, restore skips the planned paths' "$REPRO_C1" \
  $I/apply/rollback.impure.ts '    putBack(ports, cwd, priors);
' ''
plantswap "$R 1 rollback from the plan" 'U3g review: the untracked backstop excludes ignored paths' "$INIT" \
  $I/apply/rollback.impure.ts "['ls-files', '--others', '--directory', '-z']" "['ls-files', '--others', '--exclude-standard', '--directory', '-z']"
plantswap "$R 2 a folder git does not hold" 'U3g review: an ignored folder counts as a clean repository' "$INIT" \
  $I/detect/tree.impure.ts "!untracked.split('\0').includes(FOLDER_ITSELF)" 'true'
plantswap "$R 2 a folder git does not hold" 'U3g review: P replay, an ignored folder counts as a clean repository' "$REPRO_P" \
  $I/detect/tree.impure.ts "!untracked.split('\0').includes(FOLDER_ITSELF)" 'true'
plantswap "$R 2 a folder git does not hold" 'U3g review: folder mode leaves the parent git config' "$INIT" \
  $I/apply/rollback.impure.ts '    restoreConfig();
' ''
plantswap "$R 3 npm init placeholders" 'U3g review: the npm test placeholder is a conflict again' "$INIT" \
  $I/apply/conflicts.pure.ts "    if (name === 'test' && existing === NPM_TEST_PLACEHOLDER) return [];
" ''
plantswap "$R 3 npm init placeholders" 'U3g review: type commonjs is replaced over JavaScript files' "$INIT" \
  $I/apply/conflicts.pure.ts "current === 'commonjs' && !signs.javaScriptFiles" "current === 'commonjs'"
plantswap "$R 4 one test per conflict judge" 'U3g review: the writeFile judge is dropped' "$INIT" \
  $I/apply/conflicts.pure.ts '  writeFile: replacedFile,' '  writeFile: () => [],'
plantswap "$R 4 one test per conflict judge" 'U3g review: the symlink judge is dropped' "$INIT" \
  $I/apply/conflicts.pure.ts '  symlink: replacedLink,' '  symlink: () => [],'
plantswap "$R 4 one test per conflict judge" 'U3g review: the remove judge is dropped' "$INIT" \
  $I/apply/conflicts.pure.ts '  remove: (action, { existingAt }) =>' '  remove: (action, { existingAt }) => [] ||'
plantswap "$R 4 one test per conflict judge" 'U3g review: the mergePackageJson judge is dropped' "$INIT" \
  $I/apply/conflicts.pure.ts '  mergePackageJson: replacedScripts,' '  mergePackageJson: () => [],'
plantswap "$R 4 one test per conflict judge" 'U3g review: the mergeJson judge is dropped' "$INIT" \
  $I/apply/conflicts.pure.ts '  mergeJson: replacedJson,' '  mergeJson: () => [],'
plantswap "$R 4 one test per conflict judge" 'U3g review: the runCommand judge is dropped' "$INIT" \
  $I/apply/conflicts.pure.ts '  runCommand: (action, { existingAt }) =>' '  runCommand: (action, { existingAt }) => [] ||'
plantswap "$R 5 D8 vitest imports carry .ts" 'U3g review: the timeout-scale import loses its extension' "$INIT" \
  $I/integrations/vitest-template.pure.ts "from './vitest.timeout-scale.ts';" "from './vitest.timeout-scale';"
plantswap "$R 5 D8 vitest imports carry .ts" 'U3g review: the mutation config imports vitest.config without an extension' "$INIT" \
  $I/integrations/mutation-template.pure.ts "import base from './vitest.config.ts';" "import base from './vitest.config';"
plantswap "$R 6 D9 conflict message" 'U3g review: the conflict refusal blames an existing harness again' "$INIT" \
  $I/detect/guard.pure.ts "'Move or rename each file named, and remove or rename each script or value named; then commit, and run init ' +" "'Upgrading an existing harness is not supported yet. ' +"
plantswap "$R 7 a failed restore is reported" 'U3g review: a restore error replaces the cause' "$INIT" \
  $I/command/init-command.impure.ts '  } catch (restoreError) {' '  } catch (restoreError) {
    throw restoreError;'
