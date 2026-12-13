#!/usr/bin/env bash
cd "$(dirname "$0")/.." || exit 9
OUT=.audit/u3g-verify-planted-reds.tsv
[ -n "${APPEND:-}" ] || printf 'rule\tplant\tcheck\tclean_exit\tplanted_exit\tresult\n' > "$OUT"
revert() {
  git checkout -q -- packages harness.config.json
  git clean -qfd packages >/dev/null
}
plant() {
  local rule="$1" what="$2" check="$3" doit="$4"
  [ -z "${ONLY_PLANT:-}" ] || [[ "$what" == *"$ONLY_PLANT"* ]] || return 0
  bash -c "$check" >/dev/null 2>&1; local clean=$?
  bash -c "$doit"
  local log; log=$(bash -c "$check" 2>&1); local planted=$?
  revert
  local v=RED; [ "$clean" -ne 0 ] && v=DIRTY-BASELINE; [ "$planted" -eq 0 ] && v=STAYED-GREEN
  local failed; failed=$(printf '%s' "$log" | grep -o 'FAIL in [a-z, -]*' | head -1)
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

V=packages/verify/src
HOOKS='npx vitest run --project cli src/lib/snapshot-hooks.test.ts'
PLANS='npx vitest run --project verify src/plan/plans.test.ts'
RUN='npx vitest run --project verify src/schedule/run-plan.test.ts'
POOL='npx vitest run --project cli src/lib/unbounded-pool.test.ts'
KIND='npx vitest run --project verify src/plan/change-kind.test.ts src/plan/plans.test.ts'
CONFIG='npx vitest run --project verify src/plan/config.test.ts'
COMMAND='npx vitest run --project verify src/command/verify-command.test.ts'
OWNER='npx vitest run --project verify src/snapshot/snapshot.test.ts'
PROC='npx vitest run --project host src/lib/node-proc.test.ts'
DRY='node packages/cli/src/main.ts verify all --dry-run'

R1='T1.1 the snapshot preflight reads the hooks folder of the checkout'
plantswap "$R1" 'hook facts read from the snapshot root again' "$HOOKS" $V/facts/checkout-facts.impure.ts '...(await hookFacts(ports, checkout, requiredHooks)),' '...(await hookFacts(ports, root, requiredHooks)),'

R5='T1.5 the slow lane passes with no slow tests when there is no merge-base'
plantswap "$R5" 'no-merge-base slow step without --passWithNoTests' "$PLANS" $V/plan/plans.pure.ts "return vitest('slow', [...SLOW_CONFIG, '--passWithNoTests']);" "return vitest('slow', SLOW_CONFIG);"

R6='T1.6 lint-staged gets the index of git commit -a and git commit <path>'
plantswap "$R6" 'the step before the snapshot loses GIT_INDEX_FILE' "$HOOKS" $V/schedule/exec-step.impure.ts "    ...(step.beforeSnapshot === true ? hookIndex(machine.variables) : {})," "    ...{},"

R21='T2.1 a live run keeps its worktree whatever TZ or ps says'
plantswap "$R21" 'ps start time follows the caller TZ again' "$PROC" packages/host/src/lib/node-proc.impure.ts "...(timeZone === undefined ? {} : { TZ: timeZone })" "...{}"
plantswap "$R21" 'a failed start probe counts as a dead owner' "$OWNER" $V/snapshot/snapshot.pure.ts "  return bothProbed && recorded.startUtc !== now.startUtc;" "  return recorded.startUtc !== now.startUtc;"
plantswap "$R21" 'the owner record drops the UTC start' "$OWNER" $V/snapshot/snapshot.pure.ts "startUtc: stringOrUndefined(startUtc) };" "startUtc: undefined };"

R22='T2.2 a local CI variable neither fails a developer plan on budget nor pins its timeouts'
plantswap "$R22" 'CI turns a developer budget breach into a failure' "$RUN" $V/schedule/run-plan.impure.ts "    if (plan.audience === 'ci') {" "    if (plan.audience === 'ci' || context.ports.machine.continuousIntegration) {"
plantswap "$R22" 'CI pins every timeout scale to 1 in the unbounded pool' "$POOL" packages/cli/src/lib/unbounded-pool.impure.ts "      const timeoutScale = timeoutScaleFor(await idle());" "      const timeoutScale = ports.machine.continuousIntegration ? 1 : timeoutScaleFor(await idle());"
plantswap "$R22" 'a CI plan under CI keeps the load scale' "$RUN" $V/schedule/run-plan.impure.ts "  const pinned = plan.audience === 'ci' && context.ports.machine.continuousIntegration;" "  const pinned = false;"

R23='T2.3 Markdown outside docsGlobs runs every lane'
plantswap "$R23" 'every Markdown path counts as docs again' "$KIND" $V/plan/change-kind.pure.ts "paths.every((path) => matchers.some((matcher) => matcher.test(path)))" "paths.every((path) => path.endsWith('.md'))"
plantswap "$R23" 'docsGlobs defaults to every Markdown file' "$CONFIG" $V/plan/config.pure.ts "docsGlobs: stringListOr(config.docsGlobs, 'docsGlobs')," "docsGlobs: config.docsGlobs === undefined ? ['**/*.md'] : stringListOr(config.docsGlobs, 'docsGlobs'),"

R24='T2.4 a malformed harness.config.json fails loudly and consistently'
plantswap "$R24" 'invalid JSON parses as {} again' "$COMMAND" $V/facts/config.impure.ts '    throw new Error(`${CONFIG_FILE}: not valid JSON' '    return {};
    throw new Error(`${CONFIG_FILE}: not valid JSON'
plant "$R24" 'trailing comma in this repository harness.config.json (verify all --dry-run)' "$DRY" "swap harness.config.json '\"slots\": \"off\",' '\"slots\": \"off\",,'"
plantswap "$R24" 'NaN, Infinity and wrong types pass as a test budget' "$CONFIG" $V/plan/config.pure.ts "  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) fail(where, 'must be a number above 0');" "  if (typeof value !== 'number') return fallback;"
plantswap "$R24" 'a wrong-typed buildGlobs falls back silently' "$CONFIG" $V/plan/config.pure.ts "  return value === undefined ? [] : listOf<string>(value, null, where);" "  return Array.isArray(value) ? (value as string[]) : [];"

R25='T2.5 a worktree that cannot be removed warns and blocks nothing'
plantswap "$R25" 'the removal after a run throws again' "$HOOKS" $V/snapshot/worktree.impure.ts "export async function removeWorktree(scope: WorktreeScope, path: AbsolutePath): Promise<void> {
  removeOrWarn(scope, path);" "export async function removeWorktree(scope: WorktreeScope, path: AbsolutePath): Promise<void> {
  scope.ports.fs.remove(path);"
plantswap "$R25" 'the sweep throws on a stuck worktree again' "$HOOKS" $V/snapshot/worktree.impure.ts "    if (!abandoned(ports, path)) continue;
    removeOrWarn(scope, path);" "    if (!abandoned(ports, path)) continue;
    ports.fs.remove(path);"
