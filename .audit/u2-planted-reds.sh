#!/usr/bin/env bash
cd "$(dirname "$0")/.." || exit 9
OUT=.audit/u2-planted-reds.tsv
[ -n "${APPEND:-}" ] || printf 'rule\tplant\tcheck\tclean_exit\tplanted_exit\tresult\n' > "$OUT"
revert() { git checkout -q -- packages package.json harness.config.json .archgate .husky scripts vitest.config.ts vitest.slow.config.ts; git clean -qfd packages scripts >/dev/null; }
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
retired() {
  [ -z "${ONLY_PLANT:-}" ] || [[ "$2" == *"$ONLY_PLANT"* ]] || return 0
  printf '%s\t%s\t-\t-\t-\tRETIRED: %s\n' "$1" "$2" "$3" | tee -a "$OUT"
}
TS='npx tsc -p tsconfig.json'; OX='npx oxlint --type-aware'; FA='npx fallow architecture'; AG='npx archgate check'
V=packages/verify/src
if [ -z "${U2B_ONLY:-}" ]; then
plant '9 host adapter matches kernel port' 'rename Fs.read to readText in nodeFs only' "$TS" "sed -i '' 's/^  read(path) {/  readText(path) {/' packages/host/src/lib/node-fs.impure.ts"
plant '9 host adapter matches kernel port' 'rename Fs.read to readText in memoryFs only' "$TS" "sed -i '' 's/read: (path) => readText/readText: (path) => readText/' packages/host/src/lib/memory-fs.impure.ts"
plant '10 spawn carries environment' 'proc.run without environment in git-facts' "$TS" "sed -i '' 's/args, cwd, environment, output: .capture. as const/args, cwd, output: \"capture\" as const/' $V/facts/git-facts.impure.ts"
plant '22 pool off grants maximum' 'unboundedPool grants minimum' 'npx vitest run --project cli' "sed -i '' 's/request.maximum : 0/request.minimum : 0/' packages/cli/src/lib/unbounded-pool.impure.ts"
plant '11 no step outside a lease (type half)' 'call execStep without a lease' "$TS" "sed -i '' 's/execStep(step, pinned ? { ...lease, timeoutScale: 1 } : lease, context)/execStep(step, context)/' $V/schedule/run-plan.impure.ts"
plant '1 builtin import outside host' 'node:fs in verify shell' "$OX" "printf \"import { readFileSync } from 'node:fs';\nexport const plantedRead = readFileSync;\n\" >> $V/facts/config.impure.ts"
plant '3 package edge' 'verify imports host outside a test' "$FA" "printf \"import { nodeIo } from '@hancrafted/host';\nexport const plantedIo = nodeIo;\n\" >> $V/index.ts"
plant '3 package edge' 'verify zone allows host (ARCH-003 rule)' "$AG" "node -e \"const fs=require('fs');const h=JSON.parse(fs.readFileSync('harness.config.json'));h.zoneGlobs.verify.allow.push('host');fs.writeFileSync('harness.config.json',JSON.stringify(h,null,2)+'\n')\""
plant '8 pure file reads no clock' 'Date.now in plans.pure.ts' "$OX" "printf 'export const plantedNow = () => Date.now();\n' >> $V/plan/plans.pure.ts"
plant '8 pure file reads no clock' 'Date.now in plans.pure.ts (fallow)' "$FA" "printf 'export const plantedNow = () => Date.now();\n' >> $V/plan/plans.pure.ts"
plant 'quirk: step stdin closed' 'nodeProc leaves stdin open without input' 'npx vitest run --project host src/lib/node-proc.test.ts --testTimeout=3000' "sed -i '' \"s/request.input === undefined ? 'ignore' : 'pipe'/'pipe'/\" packages/host/src/lib/node-proc.impure.ts"
G='npm run -s gate'
plant 'gate: typecheck' 'type error' "$G" "printf \"export const plantedType: number = 'x';\\n\" >> packages/cli/src/lib/execute.impure.ts"
plant 'gate: format' 'unformatted line' "$G" "printf 'export const   plantedFormat=1\n' >> packages/cli/src/lib/execute.impure.ts"
plant 'gate: lint' 'unnecessary assertion' "$G" "printf 'export const plantedCast = (value: number): number => value as number;\n' >> packages/cli/src/lib/execute.impure.ts"
plant 'gate: boundaries' 'verify imports host' "$G" "printf \"import { nodeIo } from '@hancrafted/host';\nexport const plantedIo = nodeIo;\n\" >> $V/index.ts"
plant 'gate: archgate' 'prose comment' "$G" "printf '// explains the next line\nexport const plantedComment = 1;\n' >> packages/cli/src/lib/execute.impure.ts"
plant 'gate: test' 'docs matcher breaks change-kind' "$G" "sed -i '' 's/paths.length > 0 \&\& paths.every/paths.length > 0 \&\& paths.some/' $V/plan/change-kind.pure.ts"
plant 'gate: build-bin' 'build:bin points at a missing entry' "$G" "sed -i '' 's#--compile packages/cli/src/main.ts#--compile packages/cli/src/nope.ts#' package.json"
plant 'gate: parity-markdown' 'parity points at /usr/bin/true' "$G" "sed -i '' 's#scripts/parity-markdown.ts\"#scripts/parity-markdown.ts /usr/bin/true\"#' package.json"
plant 'gate: fallow dead-code (extra step)' 'unused export' "$G" "printf 'export const plantedUnused = 1;\n' >> $V/plan/plan-names.pure.ts"
fi

G='npm run -s gate'
SL='npx vitest run --project slots'
SLOW='npx vitest run --config vitest.slow.config.ts'
GRANT=packages/slots/src/pool/grant.pure.ts
RECLAIM=packages/slots/src/pool/reclaim.pure.ts
# TEST GAP: the slow lane stays green on this plant since the U3i capacity test fixes the idle reading, which caps every grant below the capacity; the unit plant below keeps the guarantee proven.
plant '11 pool never exceeds capacity' 'decide allows capacity + 1' "$SLOW" "sed -i '' 's/let cpu = conditions.capacity;/let cpu = conditions.capacity + 1;/' $GRANT"
plant '11 pool never exceeds capacity' 'decide allows capacity + 1 (slots unit tests)' "npx vitest run --project slots src/pool/grant.test.ts" "sed -i '' 's/let cpu = conditions.capacity;/let cpu = conditions.capacity + 1;/' $GRANT"
plant '21 only cli imports slots' 'verify imports @hancrafted/slots (fallow zone)' "$FA" "printf \"import { slotPool } from '@hancrafted/slots';\nexport const plantedPool = slotPool;\n\" >> $V/schedule/run-plan.impure.ts"
plant '21 only cli imports slots' 'verify imports @hancrafted/slots (ARCH-005 slot-seam)' "$AG" "printf \"import { slotPool } from '@hancrafted/slots';\nexport const plantedPool = slotPool;\n\" >> $V/schedule/run-plan.impure.ts"
plant '21 only cli imports slots' 'verify imports @hancrafted/slots (knip unlisted dependency)' 'npx knip' "printf \"import { slotPool } from '@hancrafted/slots';\nexport const plantedPool = slotPool;\n\" >> $V/schedule/run-plan.impure.ts"
plant '21 only cli imports slots' 'verify imports @hancrafted/slots (gate)' "$G" "printf \"import { slotPool } from '@hancrafted/slots';\nexport const plantedPool = slotPool;\n\" >> $V/schedule/run-plan.impure.ts"
plant '21 only cli imports slots' 'verify zone allows slots (ARCH-003 rule)' "$AG" "node -e \"const fs=require('fs');const h=JSON.parse(fs.readFileSync('harness.config.json'));h.zoneGlobs.verify.allow.push('slots');fs.writeFileSync('harness.config.json',JSON.stringify(h,null,2)+'\n')\""
EQ='npx vitest run --project cli src/lib/pool-equivalence.test.ts'
plant '22 pool off and on behave the same' 'unboundedPool grants minimum' "$EQ" "sed -i '' 's/request.maximum : 0/request.minimum : 0/' packages/cli/src/lib/unbounded-pool.impure.ts"
plant '22 pool off and on behave the same' 'slotPool grants minimum' "$EQ" "sed -i '' 's/return cpu >= minimum ? { kind: .cpu., cpu } : undefined;/return cpu >= minimum ? { kind: \"cpu\", cpu: minimum } : undefined;/' $GRANT"
plant 'reclaim: dead pid' 'a lease of a dead pid is never reclaimed' "$SL" "sed -i '' 's/return !alive || now - record.heartbeatAt > RECORD_STALE_MILLISECONDS;/return now - record.heartbeatAt > RECORD_STALE_MILLISECONDS;/' $RECLAIM"
plant 'reclaim: stale heartbeat' 'a lease of a live pid with a stale heartbeat is never reclaimed' "$SL" "sed -i '' 's/return !alive || now - record.heartbeatAt > RECORD_STALE_MILLISECONDS;/return !alive;/' $RECLAIM"
plant 'reclaim: never' 'no lease is ever reclaimed' "$SL" "sed -i '' 's/return !alive || now - record.heartbeatAt > RECORD_STALE_MILLISECONDS;/return false;/' $RECLAIM"
plant 'mutex: dead owner' 'a mutex whose owner is dead is not broken' "$SL" "sed -i '' 's/return !generation.alive || waitedMilliseconds > MUTEX_STALE_MILLISECONDS;/return waitedMilliseconds > MUTEX_STALE_MILLISECONDS;/' packages/slots/src/mutex/lock-state.pure.ts"
plant 'mutex: older than 10 s' 'a mutex a live owner holds for over 10 s is not broken' "$SL" "sed -i '' 's/return !generation.alive || waitedMilliseconds > MUTEX_STALE_MILLISECONDS;/return !generation.alive;/' packages/slots/src/mutex/lock-state.pure.ts"
plant 'mutex: no owner file' 'a mutex directory with no owner file is never broken' "$SL" "sed -i '' 's/^      return waitedMilliseconds > MUTEX_STALE_MILLISECONDS;/      return false;/' packages/slots/src/mutex/lock-state.pure.ts"
plant 'nesting: inherited lease' 'HANCRAFTED_LEASE is never parsed' 'npx vitest run --project cli' "sed -i '' 's/const match = FORMAT.exec(value ?? .*);/const match = null;/' packages/cli/src/lib/inherited-lease.pure.ts"
plant 'nesting: lease environment' 'execStep drops the lease environment' 'npx vitest run --project verify' "sed -i '' '/^    \.\.\.lease\.environment,\$/d' $V/schedule/exec-step.impure.ts"
plant 'flag: HANCRAFTED_SLOTS off' 'the off value is ignored' 'npx vitest run --project cli' "sed -i '' \"s/if (isSetting(forced)) return forced === 'on';/if (isSetting(forced)) return true;/\" packages/cli/src/lib/slots-setting.pure.ts"
plant 'windows: shell spawn' 'the win32 branch spawns without a shell' 'npx vitest run --project host src/lib/node-proc.test.ts' "sed -i '' \"s/if (platform !== 'win32') return spawn/if (platform) return spawn/\" packages/host/src/lib/node-proc.impure.ts"
plant 'windows: tool names' 'which ignores the .cmd suffix' 'npx vitest run --project host src/lib/windows-spawn.test.ts' "sed -i '' \"s/return platform === 'win32' ? WINDOWS_EXECUTABLE_SUFFIXES/return platform === 'never' ? WINDOWS_EXECUTABLE_SUFFIXES/\" packages/host/src/lib/windows-spawn.pure.ts"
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
VT='npx vitest run --project verify'
LOAD=$V/budget/load.pure.ts
EXEC=$V/schedule/exec-step.impure.ts
RUNPLAN=$V/schedule/run-plan.impure.ts
PLANS=$V/plan/plans.pure.ts
STAMP=$V/stamp/stamp.pure.ts
STAMPIO=$V/stamp/stamp.impure.ts
plantswap '23 verify never lowers the project test timeout' 'U2e: load.pure.ts passes --testTimeout again' "$VT" "$LOAD" '${lease.cpu}`];' '${lease.cpu}`, "--testTimeout=5000"];'
plantswap '23 verify never lowers the project test timeout' 'U2e: execStep drops the timeout scale from the environment' "$VT" "$EXEC" '[TIMEOUT_SCALE_VARIABLE]: String(lease.timeoutScale),' ''
plantswap '23 vitest configs stretch by the scale' 'U2e: the fast config ignores the timeout scale' 'npx vitest run --project tooling' vitest.config.ts 'Math.round(30_000 * timeoutScale)' '30_000'
plantswap '23 vitest configs stretch by the scale' 'U2e: the slow config ignores the timeout scale for hooks' 'npx vitest run --project tooling' vitest.slow.config.ts 'Math.round(10_000 * timeoutScale)' '10_000'
plantswap '24 test budget stretches by the load' 'U2e: the budget is unscaled under a scale of 3' "$VT" "$RUNPLAN" 'const budget = scaledBudget(context.testBudgetMilliseconds, run.timeoutScale);' 'const budget = context.testBudgetMilliseconds;'
plantswap '24 budget breach is a warning in the hook plans' 'U2e: a budget breach fails a local plan (one branch decides it by plan audience since U3i, so the commit plan and the push plan share this plant)' "$VT" $RUNPLAN "    if (plan.audience === 'ci') {" "    if (true) {"
retired '24 budget breach is a warning in the hook plans' 'U2e: a budget breach fails the push plan' 'the budget verdict is one branch on the plan audience in runPlan, no longer a budgetBreach field per plan; the commit-plan plant above covers every local plan'
plantswap '25 pass stamp never matches changed inputs' 'U2e: the fingerprint leaves harness.config.json out' "$VT" "$STAMP" "['harness.config.json', ...DEPENDENCY_INPUTS]" '[...DEPENDENCY_INPUTS]'
plantswap '25 pass stamp vouches for a clean tree only' 'U2e: a stamp is written for a dirty tree' "$VT" "$STAMPIO" "if (!before.clean || !after.clean) return 'the working tree has uncommitted changes';" ''
plant '26 preflight catches a missing hook' 'U2e: .husky/pre-push is removed' 'node packages/cli/src/main.ts verify commit' 'rm .husky/pre-push'
plantswap '26 preflight catches a missing hook' 'U2e: preflight stops looking for hook files' "$VT" "$V/facts/checkout-facts.impure.ts" "const missingHooks = required.filter((name) => ports.fs.kindOf(hookSource(hooks, name), true) !== 'file');" 'const missingHooks: string[] = [];'
plantswap '27 verify push runs the gate steps' 'U2e: harness.config.json lists fallow-dead-code for all only' 'npx vitest run --project cli src/lib/repo-plans.test.ts' harness.config.json '"plans": ["all", "push"],' '"plans": ["all"],'
plantswap '27 verify commit checks format and lint' 'U2e: harness.config.json drops the commit format step' 'npx vitest run --project cli src/lib/repo-plans.test.ts' harness.config.json '"plans": ["commit"],' '"plans": [],'
GITFACTS=$V/facts/git-facts.impure.ts
plantswap '28 pass stamp sees every untracked file' 'U2f: the stamp clean check obeys status.showUntrackedFiles' "$VT" "$GITFACTS" "'--untracked-files=all', " ''
CIRULE=packages/host/src/lib/continuous-integration.pure.ts
plantswap '29 CI=false and CI=0 are not CI' 'U2f: the CI rule counts any non-empty value' 'npx vitest run --project host src/lib/continuous-integration.test.ts' "$CIRULE" "return !NOT_CI.has((variables['CI'] ?? '').trim().toLowerCase());" "return (variables['CI'] ?? '') !== '';"
# TEST GAP: stays green. run-plan.test.ts pins a CI plan's timeout scale only under CI=1; no test runs a CI plan under CI=false or CI=0, so a raw read of CI there goes unseen.
plantswap '29 CI=false and CI=0 are not CI' 'U2f: runPlan reads CI raw for the timeout pin' "$VT src/schedule/run-plan.test.ts" "$RUNPLAN" "plan.audience === 'ci' && context.ports.machine.continuousIntegration" "plan.audience === 'ci' && (context.ports.machine.variables.CI ?? '') !== ''"
plantswap '29 CI=false and CI=0 are not CI' 'U2f: slotsEnabled reads CI raw' 'npx vitest run --project cli src/lib/slots-setting.test.ts' packages/cli/src/lib/slots-setting.pure.ts 'if (machine.continuousIntegration) return false;' "if ((machine.variables.CI ?? '') !== '') return false;"
plantswap '29 CI=false and CI=0 are not CI' 'U2f: slotsEnabled reads CI raw' 'npx vitest run --project cli src/lib/slots-setting.test.ts' packages/cli/src/lib/slots-setting.pure.ts 'if (machine.continuousIntegration) return false;' 'if (machine.variables.CI) return false;'
plantswap '30 slow tests stretch their own timeouts' 'U2f: pool-capacity passes a fixed 60 s timeout again' 'npx vitest run --project tooling' packages/cli/src/lib/pool-capacity.slow.test.ts '      scaled(60_000),' '      60_000,'
plantswap '30 slow tests stretch their own timeouts' 'U2f: the slow config stops handing the scale to the tests' 'npx vitest run --project tooling' vitest.slow.config.ts $'        provide: { timeoutScale },\n' ''
WSPAWN=packages/host/src/lib/windows-spawn.pure.ts
WST='npx vitest run --project host src/lib/windows-spawn.test.ts'
plantswap '31 win32 command line keeps every argument' 'U2f: an empty argument is dropped again' "$WST" "$WSPAWN" "argument === '' || NEEDS_QUOTES.test(argument)" 'NEEDS_QUOTES.test(argument)'
plantswap '31 win32 command line keeps every argument' 'U2f: a trailing backslash is not doubled before the closing quote' "$WST" "$WSPAWN" $'.replace(/(\\\\*)$/, \'$1$1\')' ''
plantswap '31 win32 command line keeps every argument' 'U2f: percent signs reach cmd unescaped' "$WST" "$WSPAWN" 'const CMD_METACHARACTERS = /[()[\]%!' 'const CMD_METACHARACTERS = /[()[\]!'
BASEENV=packages/host/src/lib/base-environment.pure.ts
plantswap '32 step children get no git repository variables' 'U2f: base environment keeps GIT_INDEX_FILE' "npx vitest run --project host --project verify" "$BASEENV" $'  \'GIT_INDEX_FILE\',\n' ''
plantswap '32 step children get no git repository variables' 'U2f: base environment keeps GIT_DIR' "npx vitest run --project host --project verify" "$BASEENV" $'  \'GIT_DIR\',\n' ''
plantswap '33 pass stamp covers only the steps it ran' 'U2f: stampCovers ignores the steps' "$VT" "$STAMP" $'  if (!push.steps.every((step) => stamp.steps.includes(step))) return false;\n' ''
RH='npx vitest run --project cli src/lib/repo-hooks.test.ts'
plantswap '35 prepare installs the hooks' 'U2f: prepare points git at a folder with no hooks' "$RH" package.json 'core.hooksPath .husky ||' 'core.hooksPath .husk ||'
plantswap '35 prepare installs the hooks' 'U2f: prepare is gone' "$RH" package.json $'    "prepare": "git config core.hooksPath .husky || true",\n' ''
plantswap '35 prepare installs the hooks' 'U2f: prepare fails outside a git repository' "$RH" package.json 'core.hooksPath .husky || true' 'core.hooksPath .husky'
plantswap '35 prepare installs the hooks' 'U2f: the pre-push hook drops --from-hook' "$RH" .husky/pre-push 'verify push --from-hook' 'verify push'
plantswap '36 preflight catches hooks git does not run' 'U2f: checkout facts never report hooks-not-installed' "$VT src/facts/checkout-facts.test.ts" "$V/facts/checkout-facts.impure.ts" 'if (hooks === undefined) return { hooksNotInstalled: true, missingHooks: [] };' 'if (hooks === undefined) return { hooksNotInstalled: false, missingHooks: [] };'
plantswap '36 preflight catches hooks git does not run' 'U2f: preflight drops the hooks-not-installed violation' "$VT src/plan/preflight.test.ts" "$V/plan/preflight.pure.ts" 'facts.hooksNotInstalled' 'facts.hooksNotInstalled && false'
HOOK=$V/snapshot/hook.impure.ts
SNAP=$V/snapshot/snapshot.pure.ts
SGIT=$V/snapshot/snapshot-git.impure.ts
WTREE=$V/snapshot/worktree.impure.ts
VC=$V/command/verify-command.impure.ts
HP="$VT src/snapshot"
SH='npx vitest run --project cli src/lib/snapshot-hooks.test.ts'
plantswap '25 pass stamp never matches another commit' 'U2g: stampCovers ignores the commit' "$VT" "$STAMP" 'return push.commit === stamp.commit;' 'return true;'
plantswap '25 pass stamp never matches changed inputs' 'U2g: stampCovers ignores the inputs' "$VT" "$STAMP" ' || stamp.inputs !== push.inputs' ''
plantswap '25 manual verify push always runs in full' 'U2g: a manual push takes the hook path' "$VT" $V/command/args.pure.ts "hook: flags.includes('--from-hook') ? hook : null" 'hook: hook'
plantswap '32 verify commit reads the index the hook commits' 'U2g: the manual staged diff drops the hook GIT_INDEX_FILE' 'npx vitest run --project cli src/lib/commit-hook.test.ts' "$GITFACTS" "{ args: ['diff', '--cached', '--name-only'], variables }" "{ args: ['diff', '--cached', '--name-only'] }"
plantswap '33 pass stamp covers only the steps it ran' 'U2g: the hook asks the stamp to cover no steps' "$VT" "$HOOK" 'const steps = stepNames(planned.plan);' 'const steps: string[] = [];'
plantswap '37 a hook verifies a snapshot, never the checkout' 'U2g: the pushed commit runs in the checkout' "$HP" "$HOOK" 'return await gateAt(session, worktree, snapshot);' 'return await gateAt(session, cwd, snapshot);'
plantswap '37 a hook verifies a snapshot, never the checkout' 'U2g: pre-commit runs the plan in the checkout' "$SH" "$HOOK" 'return runSnapshot({ ...snapshot, plan: splitAtSnapshot(snapshot.plan).onSnapshot }, session);' 'return runAt(session, { root: session.cwd, plan: splitAtSnapshot(snapshot.plan).onSnapshot, config: snapshot.config });'
plantswap '37 a hook verifies a snapshot, never the checkout' 'U2g: pre-commit snapshots the default index' "$SH" "$SGIT" "{ args: ['write-tree'], variables }" "['write-tree']"
plantswap '37 a hook verifies a snapshot, never the checkout' 'U2g: only the first pushed commit is verified' "$HP" "$HOOK" 'for (const pushed of await pushedCommits(session))' 'for (const pushed of (await pushedCommits(session)).slice(0, 1))'
plantswap '37 a hook verifies a snapshot, never the checkout' 'U2g: lint-staged runs in the snapshot' "$SH" "$PLANS" $'  beforeSnapshot: true,\n};' '};'
plantswap '38 a lockfile drift fails closed' 'U2g: lockfile drift is ignored' "$HP" "$SNAP" 'return compared.filter((name) => snapshot[name] !== checkout[name]);' 'return [];'
plantswap '38 a lockfile drift fails closed' 'U2g: the stamp is read after the drift check' "$HP" "$HOOK" 'if ((await coveringStamp(ports, cwd, { commit: pushed.commit, steps })) !== undefined) {' 'if ((await dependencyDriftOf(ports, cwd, pushed.commit)).length === 0 && (await coveringStamp(ports, cwd, { commit: pushed.commit, steps })) !== undefined) {'
plantswap '39 hidden index bits count as uncommitted' 'U2g: ls-files -v tags are ignored' "$VT src/stamp" "$V/facts/git-facts.pure.ts" 'const HIDDEN_TAG = /^[a-zS] /;' 'const HIDDEN_TAG = /^\0/;'
plantswap '40 node_modules is linked entry by entry' 'U2g: .bin is linked whole' "$HP" "$WTREE" "if (entry.name === '.bin') linkBins(linking, from, to);" "if (entry.name === '.bin') linking.ports.fs.link(from, to);"
plantswap '40 node_modules is linked entry by entry' 'U2g: a workspace nested node_modules is linked whole' "$HP" "$WTREE" "    linkModules(linking, source, join(into, 'node_modules') as AbsolutePath);" "    if (workspace === '') linkModules(linking, source, join(into, 'node_modules') as AbsolutePath); else ports.fs.link(source, join(into, 'node_modules') as AbsolutePath);"
plantswap '40 node_modules is linked entry by entry' 'U2g: dot-directories are linked to the checkout' "$HP" "$WTREE" "else if (!entry.name.startsWith('.')) linkPackage(linking, from, to);" 'else linkPackage(linking, from, to);'
plantswap '40 node_modules is linked entry by entry' 'U2g: workspace links and bins point at the checkout' "$HP" "$WTREE" 'if (inside === undefined) return { target: real };' 'if (inside !== undefined || real !== undefined) return { target: real };'
plantswap '41 empty pre-push stdin passes' 'U2g: an empty stdin fails' "$HP" "$HOOK" "if (lines.length === 0) io.out('✔ verify:push: nothing to verify, git sends no ref\n');" "if (lines.length === 0) throw new Error('no ref');"
plantswap '42 pushed objects are peeled to commits' 'U2g: the pushed object is not peeled' "$HP" "$SGIT" '`${object}^{commit}`' 'object'
plantswap '43 leftover worktrees are swept by owner' 'U2g: a reused pid keeps its worktree' "$HP" "$SNAP" 'return bothProbed && recorded.startUtc !== now.startUtc;' 'return false;'
plantswap '43 leftover worktrees are swept by owner' 'U2g: no owner is ever gone' "$HP" "$SNAP" 'if (recorded === undefined || !now.alive) return true;' 'if (recorded === undefined) return true;'
plantswap '43 leftover worktrees are swept by owner' 'U2g: startTime reads one value for every pid' 'npx vitest run --project host src/lib/ports-contract.test.ts' packages/host/src/lib/node-proc.impure.ts "  if (platform === 'win32' || !isAlive(pid)) return undefined;" "  return 'same';"
plantswap '44 a hook pass stamps its commit' 'U2g: the hook writes no stamp' "$HP" "$HOOK" '  io.out(`${await stampCommit(ports, cwd, { commit: pushed.commit, steps })}\n`);' ''
plantswap '45 the hooks call verify in hook mode' 'U2g: the pre-commit hook drops --from-hook' "$RH" .husky/pre-commit 'verify commit --from-hook' 'verify commit'
plantswap '45 the hooks call verify in hook mode' 'U2g: --from-hook is accepted for a plan with no hook' "$VT src/command/args.test.ts" "$V/command/args.pure.ts" "hook === null ? ['--dry-run'] : ['--dry-run', '--from-hook']" "['--dry-run', '--from-hook']"
npm run -s build:bin >/dev/null 2>&1
