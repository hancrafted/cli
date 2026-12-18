#!/usr/bin/env bash
AUDIT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$AUDIT_DIR/.." || exit 9
. "$AUDIT_DIR/lib/plant.sh"
PLANT_FORMAT=plain
OUT=.audit/u6o-planted-reds.tsv
printf 'rule\tplant\tcheck\tclean_exit\tplanted_exit\tresult\n' > "$OUT"

PURE="npx vitest run --project init packages/init/src/detect/facts.test.ts"
ADOPT="npx vitest run --project init packages/init/src/update/base-branch.test.ts"
VERIFY="npx vitest run --project verify packages/verify/src/plan/config.test.ts"
SIGNALS="npx vitest run --project eval packages/eval/skills/hancrafted-setup/tests/signals.test.ts"
F=packages/init/src/detect/facts.pure.ts
D=packages/init/src/detect/detect.impure.ts
RENDER="npx vitest run --project init packages/init/src/render/render.test.ts"
RI=packages/init/src/render/render.impure.ts
IC=packages/init/src/command/init-command.impure.ts

R1="U6o the declared baseBranch wins over origin/HEAD"
R2="U6o detect passes the declared baseBranch from harness.config.json"
R3="U6o a declared baseBranch git does not accept as a branch name is malformed"
R4="U6o a whitespace-only declared baseBranch is malformed"
R5="U6o a malformed declared baseBranch stops init and update with exit 2"
R6="U6o a null declared baseBranch counts as absent, as in verify"
R7="U6o verify prefers the declared baseBranch over the detected one"
R8="U6o the malformed baseBranch message matches the setup skill's signal"
R9="U6o a declared baseBranch starting origin/ or refs/ is malformed"
R10="U6o a ref-shaped baseBranch gets its own message, matching the setup skill's signal"
R11="U6o init render exits with the code of a malformed baseBranch stop"
R12="U6o init --yes exits 2 for a malformed declared baseBranch"

plantswap "$R1" "origin/HEAD is read before the declared value" "$PURE" "$F" "if (declared !== undefined) return" "if (originHead === undefined && declared !== undefined) return"
plantswap "$R1" "origin/HEAD is read before the declared value (update --adopt)" "$ADOPT" "$F" "if (declared !== undefined) return" "if (originHead === undefined && declared !== undefined) return"
plantswap "$R2" "detect stops passing the declared value" "$ADOPT" "$D" "    declared,
    declaredAcceptedByGit" "    declared: undefined,
    declaredAcceptedByGit"
plantswap "$R3" "git's verdict is ignored" "$PURE" "$F" "if (!isBranchShaped(declared) || !acceptedByGit)" "if (!isBranchShaped(declared))"
plantswap "$R3" "git's verdict is ignored (update --adopt)" "$ADOPT" "$D" "if (typeof declared !== 'string' || declared === '') return false;" "return true;"
plantswap "$R3" "a name git expands to another branch is accepted" "$ADOPT" "$D" "])) === declared;" "])) !== undefined;"
plantswap "$R4" "a whitespace-only value is accepted" "$PURE" "$F" "value.trim() !== ''" "value !== ''"
plantswap "$R5" "a malformed value exits 1" "$ADOPT" "$D" "throw new UpdateStop(2, MALFORMED_BASE_BRANCH" "throw new UpdateStop(1, MALFORMED_BASE_BRANCH"
plantswap "$R5" "a malformed value is an unexpected error" "$ADOPT" "$D" "throw new UpdateStop(2, MALFORMED_BASE_BRANCH[found.reason](found.value))" "throw new Error(MALFORMED_BASE_BRANCH[found.reason](found.value))"
plantswap "$R6" "null reads as a declared value" "$PURE" "$F" "config.baseBranch ?? undefined" "config.baseBranch"
plantswap "$R6" "null reads as a declared value (update --adopt)" "$ADOPT" "$F" "config.baseBranch ?? undefined" "config.baseBranch"
plantswap "$R7" "verify reads the detected branch first" "$VERIFY" "packages/verify/src/plan/config.pure.ts" "baseBranch: optionalString(config.baseBranch, 'baseBranch') ?? detectedBaseBranch," "baseBranch: detectedBaseBranch ?? optionalString(config.baseBranch, 'baseBranch'),"
plantswap "$R8" "the message drifts from the signal" "$SIGNALS" "$D" "which git does not accept as a branch name." "which is not a branch name."
plantswap "$R9" "origin/ is accepted" "$PURE" "$F" "['origin/', 'refs/']" "['refs/']"
plantswap "$R9" "origin/ is accepted (update --adopt)" "$ADOPT" "$F" "['origin/', 'refs/']" "['refs/']"
plantswap "$R9" "refs/ is accepted (update --adopt)" "$ADOPT" "$F" "['origin/', 'refs/']" "['origin/']"
plantswap "$R9" "the ref-shaped check ignores the value" "$PURE" "$F" "if (isRefShaped(declared)) return" "if (isRefShaped('')) return"
plantswap "$R9" "a name containing origin/ anywhere is ref-shaped" "$PURE" "$F" "value.startsWith(prefix)" "value.includes(prefix)"
plantswap "$R10" "detect prints the not-a-branch message for a ref" "$ADOPT" "$D" "MALFORMED_BASE_BRANCH[found.reason]" "MALFORMED_BASE_BRANCH['not-a-branch-name']"
plantswap "$R10" "the ref message drifts from the signal" "$SIGNALS" "$D" "which names a ref, not a branch. " "which is a ref. "
plantswap "$R11" "init render exits 3 for the stop" "$RENDER" "$RI" "      return error.code;" "      return 3;"
plantswap "$R11" "init render forgets the stop" "$RENDER" "$RI" "if (error instanceof UpdateStop) {" "if (error instanceof TypeError) {"
plantswap "$R12" "init's exitCodeOf returns 1 for the stop" "$ADOPT" "$IC" "return error instanceof UpdateStop ? error.code : 1;" "return 1;"
