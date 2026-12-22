#!/usr/bin/env bash
AUDIT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$AUDIT_DIR/.." || exit 9
. "$AUDIT_DIR/lib/plant.sh"
PLANT_FORMAT=vitest
OUT=.audit/u7e-planted-reds.tsv
printf 'rule\tplant\tcheck\tclean_exit\tplanted_exit\tresult\tfailed\tfirst\tassertion\n' > "$OUT"

STEP="npx vitest run --project init packages/init/src/integrations/ci-binary.test.ts"
SKILL="npx vitest run packages/eval/skills/hancrafted-setup/tests/"
S=packages/init/src/integrations/github-ci-steps.pure.ts
K=packages/eval/skills/hancrafted-setup/references/sources.md

R1="U7e the install step tries a network error, HTTP 429 and HTTP 5xx again, at most four attempts"
plantswap "$R1" "the step never tries again" "$STEP" "$S" "waits = [2000, 5000, 15000]" "waits = []"
plantswap "$R1" "the step tries once more only" "$STEP" "$S" "waits = [2000, 5000, 15000]" "waits = [2000]"
plantswap "$R1" "the waits are gone" "$STEP" "$S" "waits = [2000, 5000, 15000]" "waits = [0, 0, 0]"
plantswap "$R1" "HTTP 429 is read as a missing asset" "$STEP" "$S" "response.status === 429 || response.status >= 500" "response.status >= 500"
plantswap "$R1" "HTTP 5xx is read as a missing asset" "$STEP" "$S" "response.status === 429 || response.status >= 500" "response.status === 429"
plantswap "$R1" "a body cut off halfway is not caught" "$STEP" "$S" "return { bytes: Buffer.from(await response.arrayBuffer()) };" "return { bytes: response.arrayBuffer().then((body) => Buffer.from(body)) };"
plantswap "$R1" "the step keeps trying after an answer" "$STEP" "$S" "if (answer.problem === undefined) break;" ""

plantswap "$R1" "the step does not wait" "$STEP" "$S" "'        await new Promise((done) => setTimeout(done, wait));'," ""
plantswap "$R1" "an attempt has no time limit" "$STEP" "$S" ", { signal: AbortSignal.timeout(90000) }" ""
plantswap "$R1" "the sum is never tried again" "$STEP" "$S" "if (answer.problem === undefined) break;" "if (answer.problem === undefined || address.endsWith(\".sha256\")) break;"

R2="U7e a missing asset and a sum that differs fail at once"
plantswap "$R2" "a missing asset is tried again" "$STEP" "$S" "if (!response.ok) return { missing: response.status };" "if (!response.ok) return { problem: \"missing\" };"
plantswap "$R2" "a missing asset is installed" "$STEP" "$S" "if (answer.missing !== undefined) throw new Error(explain(answer.missing));" ""

R3="U7e a network error names the address and the cause"
plantswap "$R3" "the cause code is dropped" "$STEP" "$S" "[error.cause?.code, error.cause?.message]" "[error.cause?.message]"
plantswap "$R3" "the cause message is dropped" "$STEP" "$S" "[error.cause?.code, error.cause?.message]" "[error.cause?.code]"
plantswap "$R3" "an error with no cause names nothing" "$STEP" "$S" " || error.name;" ";"
plantswap "$R3" "a cause keeps its line breaks" "$STEP" "$S" ".replace(/\\\\s+/g, ' ').trim()" ""
plantswap "$R3" "the warning drops the wait" "$STEP" "$S" " + ' Trying again in ' + wait / 1000 + ' s.'" ""
plantswap "$R3" "the address is dropped" "$STEP" "$S" "'The download of ' + address + ' failed: '" "'The download failed: '"
plantswap "$R3" "a retry prints no warning" "$STEP" "$S" "console.log('::warning::' + answer.problem" "void ('::warning::' + answer.problem"

R4="U7e the setup skill cites the knowledge entry as K85"
plantswap "$R4" "the K85 source row is gone" "$SKILL" "$K" "| K85 | The generated Install hancrafted step fails on one network error with a bare fetch failed | compiled |
" ""
