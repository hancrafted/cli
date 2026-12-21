#!/usr/bin/env bash
AUDIT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$AUDIT_DIR/.." || exit 9
. "$AUDIT_DIR/lib/plant.sh"
PLANT_FORMAT=plain
OUT=.audit/u7f-planted-reds.tsv
printf 'rule\tplant\tcheck\tclean_exit\tplanted_exit\tresult\n' > "$OUT"

UNIT="npx vitest run scripts/update-e2e-previous.test.ts"
COLD="bash .audit/u7f-cold-smoke.sh"
CONFIG="npx vitest run packages/verify/src/plan/config.test.ts"
PLANS="npx vitest run packages/verify/src/plan/plans.test.ts"
P=scripts/update-e2e-previous.ts
E=scripts/update-e2e.ts
C=packages/verify/src/plan/config.pure.ts
RETRY="return error instanceof ColdCache && network === 'offline' ? 'warm' : undefined;"
FAILURE="return cause === undefined ? new Error(message) : new ColdCache(cause, message);"

R1="U7f an offline scenario that meets a cold npm cache runs once more with the network and passes"
plantswap "$R1" "retryAfter never retries (unit)" "$UNIT" "$P" "$RETRY" "return undefined;"
plantswap "$R1" "retryAfter never retries (cold e2e)" "$COLD" "$P" "$RETRY" "return undefined;"
plantswap "$R1" "runScenario rethrows a cold cache" "$COLD" "$E" "    if (retry === undefined || !(error instanceof ColdCache)) throw error;" "    throw error;"
plantswap "$R1" "failure never reads a cold cache (unit)" "$UNIT" "$P" "$FAILURE" "return new Error(message);"
plantswap "$R1" "failure never reads a cold cache (cold e2e)" "$COLD" "$P" "$FAILURE" "return new Error(message);"
plantswap "$R1" "the previous init throws a plain error (no cold e2e reaches init: disclosed)" "$COLD" "$E" "  if (ran.code !== 0) throw failure('previous binary init --yes', ran);" "  if (ran.code !== 0) throw new Error('previous binary init --yes');"

R2="U7f only a cold cache of an offline run is retried, and only once"
plantswap "$R2" "a networked run retries too" "$UNIT" "$P" "$RETRY" "return error instanceof ColdCache ? 'warm' : undefined;"
plantswap "$R2" "any failure of an offline run retries" "$UNIT" "$P" "$RETRY" "return network === 'offline' ? 'warm' : undefined;"
plantswap "$R2" "any npm error reads as a cold cache" "$UNIT" "$P" "const NOT_CACHED = /npm error code ENOTCACHED/;" "const NOT_CACHED = /npm error code \\\\w+/;"

R3="U7f npm prints its cause under npm run -s"
plantswap "$R3" "npm inherits the silent loglevel (unit)" "$UNIT" "$P" "return { ...mode, npm_config_loglevel: 'notice' };" "return mode;"
plantswap "$R3" "npm inherits the silent loglevel (cold e2e)" "$COLD" "$P" "return { ...mode, npm_config_loglevel: 'notice' };" "return mode;"

R4="U7f an extra verify step with showOutput true prints its output when it passes"
plantswap "$R4" "config drops showOutput" "$CONFIG" "$C" "    ...showOutputOf(value.showOutput, \`\${where}.showOutput\`),
" ""
plantswap "$R4" "config accepts any showOutput value" "$CONFIG" "$C" "  if (value !== true) fail(where, 'must be true, or be left out');
" ""
plantswap "$R4" "the plan drops showOutput" "$PLANS" "packages/verify/src/plan/plans.pure.ts" "      ...(showOutput === undefined ? {} : { showOutput }),
" ""
