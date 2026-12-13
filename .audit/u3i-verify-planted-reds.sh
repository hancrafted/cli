#!/usr/bin/env bash
cd "$(dirname "$0")/.." || exit 9
OUT=.audit/u3i-verify-planted-reds.tsv
[ -n "${APPEND:-}" ] || printf 'rule\tplant\tcheck\tclean_exit\tplanted_exit\tresult\n' > "$OUT"
revert() {
  git checkout -q HEAD -- packages harness.config.json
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
RUN="npx vitest run --project verify src/schedule/run-plan.test.ts"
GATE="npx vitest run --project verify src/schedule/gate-at.test.ts"
PUSH="npx vitest run --project verify src/snapshot/hook-push.test.ts"
STAMPGIT="npx vitest run --project verify src/stamp/stamp-git.test.ts"
STAMPS="npx vitest run --project verify src/command/pass-stamp.test.ts src/stamp/stamp-git.test.ts"
ARGS="npx vitest run --project verify src/command/args.test.ts src/command/verify-command.test.ts"
OUTSIDE="npx vitest run --project verify src/plan/preflight.test.ts src/facts/checkout-facts.test.ts src/command/verify-command.test.ts"
PLANS="npx vitest run --project verify src/plan/plans.test.ts"
CPU="npx vitest run --project verify src/schedule/cpu-request.test.ts src/snapshot/hook-push.test.ts"
FACTS="npx vitest run --project verify src/facts/git-facts.test.ts"
HOOKS="npx vitest run --project verify src/snapshot/hook-commit.test.ts"
SCHEDULE="npx vitest run --project verify src/schedule/run-plan.test.ts src/schedule/gate-at.test.ts"
BUDGET="npx vitest run --project verify src/budget/budget.test.ts"
CHECKOUT="npx vitest run --project verify src/facts/checkout-facts.test.ts"
MUTATION="npx vitest run --project verify src/mutation/mutation.test.ts"
SNAPSHOT="npx vitest run --project verify src/snapshot/snapshot.test.ts"
LOCKFILES="npx vitest run --project verify src/snapshot/snapshot.test.ts src/command/pass-stamp.test.ts"
SOURCE="npx vitest run --project verify src/stamp src/snapshot src/command src/facts src/schedule src/mutation"

B1='VQ12: a vitest report of another shape is no report, and the plan reaches its verdict'
plantswap "$B1" 'the shape check on the report is gone' "$RUN" $V/budget/budget.pure.ts "  if (!isRecord(parsed) || !Array.isArray(parsed.testResults) || !parsed.testResults.every(isFileResult))
    return undefined;" "  if (!isRecord(parsed)) return undefined;"
plantswap "$B1" 'the assertion shape is not checked' "$BUDGET" $V/budget/budget.pure.ts "  Array.isArray(value.assertionResults) &&
  value.assertionResults.every(isAssertion);" "  Array.isArray(value.assertionResults);"
plantswap "$B1" 'exec-step casts the parsed JSON again' "$RUN" $V/schedule/exec-step.impure.ts "return text.kind === 'text' ? parseVitestReport(text.text) : undefined;" "return text.kind === 'text' ? (JSON.parse(text.text) as VitestJsonReport) : undefined;"

B2='VB11: the worktree sweep leaves another run staging file alone'
plantswap "$B2" 'the sweep removes a .tmp staging file again' "$PUSH" $V/snapshot/worktree.impure.ts "    .filter(({ name }) => !isStagingFile(name))
" ""

B3='VB9: a manual verify push stamps only when the lockfiles match the commit'
plantswap "$B3" 'the drift check before the stamp is gone' "$STAMPGIT" $V/stamp/stamp.impure.ts "const drift = await dependencyDriftOf(ports, cwd, before.commit);" "const drift: string[] = [];"

B4='VB12: a tool the checkout has but the run root lost fails the plan'
plantswap "$B4" 'a lost bin is a skip again' "$RUN" $V/schedule/run-plan.impure.ts "const lost = requires !== undefined && 'bin' in requires && !here.has(requires) && there.has(requires);" "const lost = false;"
plantswap "$B4" 'a bin neither side has counts as lost' "$SCHEDULE" $V/schedule/run-plan.impure.ts "!here.has(requires) && there.has(requires);" "!here.has(requires);"
plantswap "$B4" 'a script only the checkout has counts as lost' "$RUN" $V/schedule/run-plan.impure.ts "requires !== undefined && 'bin' in requires && !here.has(requires)" "requires !== undefined && !here.has(requires)"
plantswap "$B4" 'the gate compares the run root with itself' "$GATE" $V/schedule/gate-at.impure.ts "checkout: cwd," "checkout: root,"

B5='E D9: verify --help prints the usage on stdout and exits 0'
plantswap "$B5" 'the args parser no longer reads --help' "$ARGS" $V/command/args.pure.ts "  if (argv.some((arg) => HELP_FLAGS.includes(arg))) return { kind: 'help' };
" ""
plantswap "$B5" 'help prints to stderr and exits 2' "$ARGS" $V/index.ts "        io.out(\`\${USAGE}\\n\`);
        return 0;" "        io.err(\`\${USAGE}\\n\`);
        return 2;"
plantswap "$B5" '-h is not a help flag' "$ARGS" $V/command/args.pure.ts "['--help', '-h']" "['--help']"

B6='E D10: outside a git repository the preflight says so'
plantswap "$B6" 'the missing repository is not reported' "$OUTSIDE" $V/plan/preflight.pure.ts "  if (!facts.inRepository) return [NOT_A_REPOSITORY];
" ""
plantswap "$B6" 'the repository fact is always true' "$OUTSIDE" $V/facts/checkout-facts.impure.ts "inRepository: (await gitCommonDir(ports, root)) !== null," "inRepository: true,"

P1='VQ2: a plan keeps every step its table row gave it'
plantswap "$P1" 'quick loses format' "$PLANS" $V/plan/plans.pure.ts "phases: [[LINT_FAST, FORMAT, TYPECHECK, vitest('fast', ['--changed'])]]" "phases: [[LINT_FAST, TYPECHECK, vitest('fast', ['--changed'])]]"
plantswap "$P1" 'commit loses docs' "$PLANS" $V/plan/plans.pure.ts "[ARCHGATE_CHANGED_ADRS, DOCS, TYPECHECK, vitest('fast', ['--changed'])]" "[ARCHGATE_CHANGED_ADRS, TYPECHECK, vitest('fast', ['--changed'])]"
plantswap "$P1" 'all loses boundaries' "$PLANS" $V/plan/plans.pure.ts "[LINT, TYPECHECK, vitest('fast', []), KNIP, BOUNDARIES]," "[LINT, TYPECHECK, vitest('fast', []), KNIP],"
plantswap "$P1" 'push loses the mutation phase' "$PLANS" $V/plan/plans.pure.ts "[slowStep(since.mergeBase)], [MUTATION]]" "[slowStep(since.mergeBase)]]"
plantswap "$P1" 'push loses the slow phase' "$PLANS" $V/plan/plans.pure.ts "...ALL_PHASES(), [slowStep(since.mergeBase)], [MUTATION]]" "...ALL_PHASES(), [MUTATION]]"
plantswap "$P1" 'static keeps the tests' "$PLANS" $V/plan/plans.pure.ts "ALL_PHASES().map((phase) => phase.filter((step) => step.test === undefined))" "ALL_PHASES()"
plantswap "$P1" 'unit runs nothing' "$PLANS" $V/plan/plans.pure.ts "phases: () => ({ phases: [[vitest('fast', [])]] })" "phases: () => ({ phases: [] })"
plantswap "$P1" 'nightly loses the slow lane' "$PLANS" $V/plan/plans.pure.ts "[[vitest('slow', [...SLOW_CONFIG, '--passWithNoTests']), vitest('fast', [])]]" "[[vitest('fast', [])]]"
plantswap "$P1" 'build runs nothing' "$PLANS" $V/plan/plans.pure.ts "phases: (config) => ({ phases: ciBuildPhases(config.buildScript) })" "phases: () => ({ phases: [] })"
plantswap "$P1" 'the CI plans run as developer plans' "$PLANS" $V/plan/plans.pure.ts "const CI = { audience: 'ci'," "const CI = { audience: 'developer',"
plantswap "$P1" 'the developer plans skip the preflight' "$PLANS" $V/plan/plans.pure.ts "const LOCAL = { audience: 'developer', preflight: true," "const LOCAL = { audience: 'developer', preflight: false,"
plantswap "$P1" 'extra steps match on the wrong plan name' "$PLANS" $V/plan/plans.pure.ts "step.plans.includes(plan.name)" "step.plans.includes('all')"
plantswap "$P1" 'a docs-only change drops the always lane' "$PLANS" $V/plan/plans.pure.ts "new Set<LaneId>(['always', 'docs'])" "new Set<LaneId>(['docs'])"

P2='VQ2: a plan row carries its CPU priority, stamp, hook and change set'
plantswap "$P2" 'push asks at other priority' "$CPU" $V/plan/plans.pure.ts "push: { ...LOCAL, priority: 'push'," "push: { ...LOCAL,"
plantswap "$P2" 'commit asks at other priority' "$CPU" $V/plan/plans.pure.ts "    priority: 'commit',
" ""
plantswap "$P2" 'push stamps nothing' "$STAMPS" $V/plan/plans.pure.ts "hook: 'push', stamps: true," "hook: 'push', stamps: false,"
plantswap "$P2" 'push takes no --from-hook' "$ARGS" $V/plan/plans.pure.ts "hook: 'push', stamps: true," "hook: null, stamps: true,"
plantswap "$P2" 'commit takes no --from-hook' "$ARGS" $V/plan/plans.pure.ts "    hook: 'commit',
" ""
plantswap "$P2" 'commit reads no staged paths' "$FACTS" $V/plan/plans.pure.ts "    changes: 'staged'," "    changes: 'none',"
plantswap "$P2" 'static reads no change set' "$FACTS" $V/plan/plans.pure.ts "static: { ...CI, changes: 'sinceBase'," "static: { ...CI, changes: 'none',"
plantswap "$P2" 'push reads no merge-base' "$FACTS" $V/plan/plans.pure.ts "stamps: true, changes: 'sinceBase'," "stamps: true, changes: 'none',"
plantswap "$P2" 'cpuRequestFor ignores the table' "$CPU" $V/schedule/cpu-request.pure.ts "PLANS[plan].priority" "'other'"
plantswap "$P2" 'readChanges ignores the table' "$FACTS" $V/facts/git-facts.impure.ts "const kind = PLANS[name].changes;" "const kind = 'none' as const;"

P3='VQ3: gateAt keeps what the manual and hook paths each did'
plantswap "$P3" 'the preflight is not run' "$GATE" $V/schedule/gate-at.impure.ts "  if (plan.preflight && !(await preflightPasses(session, root, config.hooks))) return false;
" ""
plantswap "$P3" 'the plan notes are not printed' "$GATE" $V/schedule/gate-at.impure.ts "  printLines(io, notes);
" ""
plantswap "$P3" 'the owner names the checkout, not the root' "$GATE" $V/schedule/gate-at.impure.ts "worktree: root }" "worktree: cwd }"
plantswap "$P3" 'the test budget is not the planned config' "$GATE" $V/schedule/gate-at.impure.ts "const { testBudgetMilliseconds } = config;" "const testBudgetMilliseconds = 3_000;"
plantswap "$P3" 'the preflight reads the checkout as the root' "$GATE" $V/schedule/gate-at.impure.ts "readCheckoutFacts(ports, { root, checkout: cwd }, hooks)" "readCheckoutFacts(ports, { root: cwd, checkout: cwd }, hooks)"
plantswap "$P3" 'the lint-staged prepare run runs a preflight' "$HOOKS" $V/snapshot/hook.impure.ts "{ ...beforeSnapshot, label, preflight: false }" "{ ...beforeSnapshot, label }"
plantswap "$P3" 'the manual run never stamps' "$STAMPS" $V/command/verify-command.impure.ts "  if (stamps) io.out(" "  if (false) io.out("

P4='VQ8: one shared lockfile list, object id, error text and package.json read'
plantswap "$P4" 'the stamp inputs lose harness.config.json' "$STAMPS" $V/stamp/stamp.pure.ts "['harness.config.json', ...DEPENDENCY_INPUTS]" "[...DEPENDENCY_INPUTS]"
plantswap "$P4" 'the dependency inputs lose bun.lockb' "$LOCKFILES" $V/snapshot/snapshot.pure.ts "  'bun.lock',
  'bun.lockb',
];" "  'bun.lock',
];"
plantswap "$P4" 'a short object id is 8 characters' "$SOURCE" $V/snapshot/snapshot.pure.ts "object.slice(0, 12)" "object.slice(0, 8)"
plantswap "$P4" 'an error prints with its class name' "$SOURCE" $V/lib/error-text.pure.ts "error instanceof Error ? error.message : String(error)" "String(error)"
plantswap "$P4" 'husky in devDependencies is not seen' "$CHECKOUT" $V/facts/checkout-facts.impure.ts "return isRecord(devDependencies) && devDependencies.husky !== undefined;" "return false;"
plantswap "$P4" 'package.json scripts are not read' "$RUN" $V/facts/capabilities.impure.ts "const scripts = isRecord(declared) ? declared : {};" "const scripts: Record<string, unknown> = {};"
plantswap "$P4" 'the mutation merge-base is always null' "$MUTATION" $V/mutation/mutation.impure.ts "return (await changesSinceBase(ports, cwd, { baseBranch: config.baseBranch })).mergeBase;" "return null;"
plantswap "$P4" 'an owner record parses whatever it says' "$SNAPSHOT" $V/snapshot/snapshot.pure.ts "  if (!isRecord(parsed)) return undefined;
  const { pid, start, startUtc } = parsed;" "  const { pid, start, startUtc } = parsed as Record<string, unknown>;"

R1='U3h T4.1 replay: push and commit priority follow the plan name, not its label'
plantswap "$R1" 'the plan run passes a label-free default name' "$CPU" $V/schedule/run-plan.impure.ts "cpuRequestFor(step, context.ports.machine.cores, plan.name)" "cpuRequestFor(step, context.ports.machine.cores, 'all')"
plantswap "$R1" 'mutation drops its priority again' "$MUTATION" $V/mutation/mutation.impure.ts "cpuRequest('test', ports.machine.cores, 'other')" "{ kind: 'cpu', minimum: 2, maximum: Math.max(ports.machine.cores - 1, 1) }"
