#!/usr/bin/env bash
AUDIT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$AUDIT_DIR/.." || exit 9
. "$AUDIT_DIR/lib/plant.sh"
PLANT_FORMAT=vitest
OUT=.audit/docs-only-ci-planted-reds.tsv
printf 'rule\tplant\tcheck\tclean_exit\tplanted_exit\tresult\tfailed\tfirst\tassertion\n' > "$OUT"

SKIPS="npx vitest run --project init packages/init/src/integrations/ci-skips.test.ts"
VERDICT="npx vitest run packages/verify/src/command/verify-command.test.ts"
FACTS="npx vitest run packages/verify/src/facts/git-facts.test.ts"
W=packages/init/src/integrations/github-ci-workflow.pure.ts

R1="the gate accepts a skipped job only when the changes job succeeded and said skip"
plantswap "$R1" "any skipped job passes" "$SKIPS" "$W" "=== 'skipped' && maySkip(id)" "=== 'skipped'"
plantswap "$R1" "a failed changes job may still say skip" "$SKIPS" "$W" "\${CHANGES_JOB}.result === 'success' && \${CHANGES_JOB}.outputs[id]" "\${CHANGES_JOB}.outputs[id]"
plantswap "$R1" "a skipped static passes" "$SKIPS" "$W" "\${SKIPPABLE_LIST}.includes(id) && saidSkip(id)" "saidSkip(id)"
plantswap "$R1" "a verdict of skip hides a failed job" "$SKIPS" "$W" "(needs[id].result === 'skipped' && maySkip(id))" "maySkip(id)"

R2="unit and build start unless the changes job succeeded and said skip"
plantswap "$R2" "a failed changes job stops them" "$SKIPS" "$W" "!cancelled()" "success()"
plantswap "$R2" "a skip from a failed changes job counts" "$SKIPS" "$W" "needs.\${CHANGES_JOB}.result == 'success' && needs" "needs"
plantswap "$R2" "they start without a binary" "$SKIPS" "$W" " && needs.\${BINARY_JOB}.result == 'success'" ""

R3="verify --skippable says skip only for a docs-only change that leaves no step"
plantswap "$R3" "a docs-lane step is lost" "$VERDICT" packages/verify/src/plan/plans.pure.ts "docsOnly && plan.phases.length === 0" "docsOnly"
plantswap "$R3" "a code change with an empty plan is skippable" "$VERDICT" packages/verify/src/plan/plans.pure.ts "docsOnly && plan.phases.length === 0" "plan.phases.length === 0"
plantswap "$R3" "a source file moved to docs is docs-only" "$FACTS" packages/verify/src/facts/git-facts.impure.ts "'--name-only', '--no-renames', '--relative', base.stdout" "'--name-only', '--relative', base.stdout"
