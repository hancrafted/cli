#!/usr/bin/env bash
AUDIT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$AUDIT_DIR/.." || exit 9
. "$AUDIT_DIR/lib/plant.sh"
PLANT_FORMAT=plain
OUT=.audit/u5d-fix-planted-reds.tsv
[ -n "${APPEND:-}" ] || printf 'rule\tplant\tcheck\tclean_exit\tplanted_exit\tresult\n' > "$OUT"

revert() {
  git reset -q
  git checkout -q HEAD -- .
  git clean -qfd packages scripts .archgate .audit >/dev/null
}

judge_parsed_inside_the_slot() {
  local index=packages/eval/src/index.ts
  swap "$index" $'const call = parseJudgeCall(text);\n        return underAgentSlot' 'return underAgentSlot' &&
    swap "$index" 'answerJudgeCall(ports, settings, { call, leaseEnvironment })' 'answerJudgeCall(ports, settings, { call: parseJudgeCall(text), leaseEnvironment })'
}
export -f judge_parsed_inside_the_slot

H=packages/eval/evals/harness
S=packages/eval/src
BASELINE_FAILURES='sh .audit/u5d-baseline-reports-every-failure.sh'
SLOT='npx vitest run --project eval slot-wiring'
PROBE='npx vitest run --config vitest.slow.config.ts packages/eval/evals/harness/promptfoo/run.slow.test.ts -t "checked-in suites"'
PROBE_UNDER_LOAD="env -u HANCRAFTED_TIMEOUT_SCALE sh .audit/u5d-under-load.sh $PROBE"
PLANS='npx vitest run --project cli repo-plans'
ZONES='npx fallow dead-code'

plantswap "1 the baseline reports every failed run" "a failed run is not counted" "$BASELINE_FAILURES" .audit/u5b-fake-cli-baseline.sh $'        failures=$((failures + 1))\n      else' $'        :\n      else'
plantswap "1 the baseline reports every failed run" "a failed run writes no exit code" "$BASELINE_FAILURES" .audit/u5b-fake-cli-baseline.sh ' || code=$?' ''
plantswap "2 an agent call carries its slot's environment" "the agent CLI gets no lease environment" "$SLOT" $H/cli-agent.ts 'environment: { ...options.leaseEnvironment, ...traceVariables' 'environment: { ...traceVariables'
plantswap "2 an agent call carries its slot's environment" "the judge gets no lease environment" "$SLOT" $H/adapters/claude.ts '      environment: options.leaseEnvironment,' ''
plantswap "2 an agent call carries its slot's environment" "the slot hands the work an empty environment" "$SLOT" $S/lib/agent-slot.impure.ts 'return await work(lease.environment);' 'return await work({});'
plant "2 an agent call carries its slot's environment" "a judge call is parsed inside the slot" "$SLOT" 'judge_parsed_inside_the_slot'
plantswap "3 the regrade probe stays out of the checked-in suites" "the probe repo sits in evals/skills" "$PROBE" $H/promptfoo/run.slow.test.ts 'const probeRepo = path.join(repoRoot, `.regrade-probe-${process.pid}`);' "const probeRepo = path.join(repoRoot, 'evals/skills', \`.regrade-probe-\${process.pid}\`);"
plantswap "3 the regrade probe stays out of the checked-in suites" "the probe setup keeps the default 10 s hook timeout (32 busy loops, timeout scale 1)" "$PROBE_UNDER_LOAD" $H/promptfoo/run.slow.test.ts '}, SETUP_TIMEOUT_MILLISECONDS);' '});'
plantswap "4 a push runs one fake-cli eval" "the push step runs the default two" "$PLANS" harness.config.json '"args": ["U5D_RUNS=1", "sh",' '"args": ["sh",'
plantswap "7 harness tests cannot import eval's src" "a harness test imports src/index.ts" "$ZONES" $H/launcher.test.ts "import { memoryPorts } from '@hancrafted/host/testing';" "import '../../src/index.ts';
import { memoryPorts } from '@hancrafted/host/testing';"
