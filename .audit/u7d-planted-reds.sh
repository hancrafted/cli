#!/usr/bin/env bash
AUDIT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$AUDIT_DIR/.." || exit 9
. "$AUDIT_DIR/lib/plant.sh"
PLANT_FORMAT=vitest
OUT=.audit/u7d-planted-reds.tsv
printf 'rule\tplant\tcheck\tclean_exit\tplanted_exit\tresult\tfailed\tfirst\tassertion\n' > "$OUT"

FROZEN="npx vitest run --project init packages/init/src/update/frozen-inits.test.ts"
MIGRATE="npx vitest run --project init packages/init/src/update/migrate.test.ts"
UPDATE_CASES="npx vitest run --project init packages/init/src/update/update-command.test.ts -t 'older init wrote without a record'"
PIN="npx vitest run scripts/promptfoo-pin.test.ts"
PROMPTFOO_TESTS="npx vitest run scripts/promptfoo-pin.test.ts packages/init/src/integrations/eval.test.ts packages/eval/evals/harness/promptfoo/promptfoo-version.pure.test.ts packages/init/src/update/frozen-inits.test.ts"
PARITYINIT="npm run -s gen:embedded >/dev/null && npm run -s build:bin >/dev/null && npm run -s parity:init"
SOURCES="npx vitest run packages/eval/skills/hancrafted-setup/tests/"
M=packages/init/src/update/migrate.pure.ts
E=packages/init/src/integrations/eval.pure.ts
V=packages/eval/evals/harness/promptfoo/promptfoo-version.pure.ts

R1="U7d update reads an unrecorded promptfoo at the range the first manifest's init wrote as the tool's, so the frozen inits update with no conflict"
R2="U7d the migration adopts only the exact older text"
R3="U7d init, eval and the eval package pin promptfoo 0.128.0, whose tree carries no cross-spawn advisory"
R4="U7d the init notice and the kit README no longer claim npm audit advisories in promptfoo's tree"
R5="U7d the setup skill cites the knowledge entry for the cross-spawn trivy failure as K84"

ROW="  {
    key: 'json:package.json#/devDependencies/promptfoo' as PartKey,
    text: '\"~0.127.0\"',
    writtenWith: 'json:package.json#/scripts/eval' as PartKey,
  },
"
P=packages/init/src/update/propose.impure.ts
GUARD="  if (onDisk === undefined || recordsDevDependency(onDisk)) return owned;"
EVIDENCE="onDisk.parts[writtenWith]?.policy === 'tool' && "
PATHS="npx vitest run --project init packages/init/src/update/update-command.test.ts packages/init/src/command/init-existing.test.ts -t"
INIT_PATH="$PATHS 'refuses a promptfoo range the project wrote by hand'"
ADOPT_PATH="$PATHS 'asks --adopt for an answer, since an adopt takes no base'"
NO_GIT_PATH="$PATHS 'reads it as unknown in a repo with no manifest and no git history'"
INIT_COMMIT_PATH="$PATHS 'reads it as unknown in a repo with no manifest whose init commit held no dev dependency'"
NO_EVAL_CASE="$PATHS 'refuses it when a manifest that records dev dependencies has no eval record'"
WARNING="npx vitest run packages/eval/evals/harness/promptfoo/promptfoo-version.pure.test.ts"

plantswap "$R1" "the table loses the promptfoo row (frozen first-manifest init)" "$FROZEN" "$M" "$ROW" ""
plantswap "$R1" "the table loses the promptfoo row (update on a manifest without the record)" "$UPDATE_CASES" "$M" "$ROW" ""
plantswap "$R1" "propose skips the migration" "$FROZEN" "$P" "  const adopted = adoptUnrecordedDevDependencies(owned, onDisk, observed);
  return adoptDriveAppend(withBases(adopted, bases, observed)" "  return adoptDriveAppend(withBases(owned, bases, observed)"
plantswap "$R2" "the match widens to any present text" "$MIGRATE" "$M" "currents.get(key) === text" "currents.get(key) !== undefined"
plantswap "$R2" "the match widens to any present text (update on \"^0.127.0\")" "$UPDATE_CASES" "$M" "currents.get(key) === text" "currents.get(key) !== undefined"

R6="U7d the migration runs only on a manifest update read from disk, never on init's empty base, an --adopt run or the bootstrap"
plantswap "$R6" "the pure guard falls back to the manifest update built" "$MIGRATE" "$M" "$GUARD" "  onDisk = onDisk ?? owned;
  if (recordsDevDependency(onDisk)) return owned;"
plantswap "$R6" "propose passes the manifest update built (bootstrap, init commit without dev dependencies)" "$INIT_COMMIT_PATH" "$P" "onDisk: recorded" "onDisk: based.owned"
plantswap "$R6" "propose passes the manifest update built (init --check)" "$INIT_PATH" "$P" "onDisk: recorded" "onDisk: based.owned"
plantswap "$R6" "propose passes the manifest update built (--adopt)" "$ADOPT_PATH" "$P" "onDisk: recorded" "onDisk: based.owned"
plantswap "$R6" "propose passes the manifest update built (bootstrap, no git history)" "$NO_GIT_PATH" "$P" "onDisk: recorded" "onDisk: based.owned"
plant "$R6" "propose passes the manifest update built and the eval-record condition is gone (init --check)" "$INIT_PATH" "swap $P 'onDisk: recorded' 'onDisk: based.owned' && swap $M \"$EVIDENCE\" ''"
plant "$R6" "propose passes the manifest update built and the eval-record condition is gone (--adopt)" "$ADOPT_PATH" "swap $P 'onDisk: recorded' 'onDisk: based.owned' && swap $M \"$EVIDENCE\" ''"
plant "$R6" "propose passes the manifest update built and the eval-record condition is gone (bootstrap, no git history)" "$NO_GIT_PATH" "swap $P 'onDisk: recorded' 'onDisk: based.owned' && swap $M \"$EVIDENCE\" ''"

R7="U7d the migration fires only on the legacy gap: no dev dependency recorded, and the eval script the same init wrote recorded as the tool's, not kept"
plantswap "$R7" "the no-dev-dependency-record condition is gone" "$MIGRATE" "$M" "$GUARD" "  if (onDisk === undefined) return owned;"
plantswap "$R7" "the eval-record condition is gone" "$MIGRATE" "$M" "$EVIDENCE" ""
plant "$R7" "both evidence conditions are gone (a manifest without eval records, eval newly enabled)" "$NO_EVAL_CASE" "swap $M '$GUARD' '  if (onDisk === undefined) return owned;' && swap $M \"$EVIDENCE\" ''"
KEPT_CASES="npx vitest run --project init packages/init/src/update/update-command.test.ts -t 'kept every package.json part'"
plantswap "$R7" "the eval record counts though the user kept it" "$MIGRATE" "$M" "$EVIDENCE" "onDisk.parts[writtenWith] !== undefined && "
plantswap "$R7" "the eval record counts though the user kept it (update after a legacy --keep=package.json)" "$KEPT_CASES" "$M" "$EVIDENCE" "onDisk.parts[writtenWith] !== undefined && "

R8="U7d hancrafted eval warns for an installed promptfoo older or newer than the one it is built against"
plantswap "$R8" "the warning skips a newer promptfoo" "$WARNING" "$V" "  if (installed === PROMPTFOO_BUILT_AGAINST) return undefined;" "  if (installed === PROMPTFOO_BUILT_AGAINST) return undefined;
  if (installed !== undefined && installed.localeCompare(PROMPTFOO_BUILT_AGAINST, undefined, { numeric: true }) > 0) return undefined;"
plantswap "$R8" "the warning skips an older promptfoo" "$WARNING" "$V" "  if (installed === PROMPTFOO_BUILT_AGAINST) return undefined;" "  if (installed === PROMPTFOO_BUILT_AGAINST) return undefined;
  if (installed !== undefined && installed.localeCompare(PROMPTFOO_BUILT_AGAINST, undefined, { numeric: true }) < 0) return undefined;"

plantswap "$R3" "init pins 0.127.0 again, alone" "$PIN" "$E" "PROMPTFOO_VERSION = '0.128.0'" "PROMPTFOO_VERSION = '0.127.0'"
plant "$R3" "init, eval and the eval package all pin 0.127.0 again" "$PROMPTFOO_TESTS" "swap $E \"PROMPTFOO_VERSION = '0.128.0'\" \"PROMPTFOO_VERSION = '0.127.0'\" && swap $V \"PROMPTFOO_BUILT_AGAINST = '0.128.0'\" \"PROMPTFOO_BUILT_AGAINST = '0.127.0'\" && swap packages/eval/package.json '\"promptfoo\": \"~0.128.0\"' '\"promptfoo\": \"~0.127.0\"'"
plantswap "$R4" "the init notice claims npm audit advisories again" "$PARITYINIT" "$E" "a newer one runs with a warning. npm warns" "a newer one runs with a warning. npm audit reports advisories in its dependency tree and npm warns"
plantswap "$R4" "the kit README claims npm audit advisories again" "$PARITYINIT" "$E" "promptfoo is pinned to ~\${PROMPTFOO_VERSION}. npm warns" "promptfoo is pinned to ~\${PROMPTFOO_VERSION}. npm audit reports advisories in its dependency tree, and npm warns"
plantswap "$R5" "sources.md drops the K84 row" "$SOURCES" "packages/eval/skills/hancrafted-setup/references/sources.md" "| K84 | The Security workflow fails on cross-spawn 7.0.6 that promptfoo 0.127.0 pulls in | compiled |
" ""
