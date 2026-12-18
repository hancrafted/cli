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

R1="U6o the declared baseBranch wins over origin/HEAD"
R2="U6o detect passes the declared baseBranch from harness.config.json"
R3="U6o a declared baseBranch git does not accept as a branch name is malformed"
R4="U6o a whitespace-only declared baseBranch is malformed"
R5="U6o a malformed declared baseBranch stops init and update with exit 2"
R6="U6o a null declared baseBranch counts as absent, as in verify"
R7="U6o verify prefers the declared baseBranch over the detected one"
R8="U6o the malformed baseBranch message matches the setup skill's signal"

plantswap "$R1" "origin/HEAD is read before the declared value" "$PURE" "$F" "if (declared !== undefined) {" "if (originHead === undefined && declared !== undefined) {"
plantswap "$R1" "origin/HEAD is read before the declared value (update --adopt)" "$ADOPT" "$F" "if (declared !== undefined) {" "if (originHead === undefined && declared !== undefined) {"
plantswap "$R2" "detect stops passing the declared value" "$ADOPT" "$D" "    declared,
    declaredAcceptedByGit" "    declared: undefined,
    declaredAcceptedByGit"
plantswap "$R3" "git's verdict is ignored" "$PURE" "$F" "isBranchShaped(declared) && declaredAcceptedByGit" "isBranchShaped(declared)"
plantswap "$R3" "git's verdict is ignored (update --adopt)" "$ADOPT" "$D" "if (typeof declared !== 'string' || declared === '') return false;" "return true;"
plantswap "$R3" "a name git expands to another branch is accepted" "$ADOPT" "$D" "])) === declared;" "])) !== undefined;"
plantswap "$R4" "a whitespace-only value is accepted" "$PURE" "$F" "value.trim() !== ''" "value !== ''"
plantswap "$R5" "a malformed value exits 1" "$ADOPT" "$D" "throw new UpdateStop(2, malformedBaseBranch(found.value))" "throw new UpdateStop(1, malformedBaseBranch(found.value))"
plantswap "$R5" "a malformed value is an unexpected error" "$ADOPT" "$D" "throw new UpdateStop(2, malformedBaseBranch(found.value))" "throw new Error(malformedBaseBranch(found.value))"
plantswap "$R6" "null reads as a declared value" "$PURE" "$F" "config.baseBranch ?? undefined" "config.baseBranch"
plantswap "$R6" "null reads as a declared value (update --adopt)" "$ADOPT" "$F" "config.baseBranch ?? undefined" "config.baseBranch"
plantswap "$R7" "verify reads the detected branch first" "$VERIFY" "packages/verify/src/plan/config.pure.ts" "baseBranch: optionalString(config.baseBranch, 'baseBranch') ?? detectedBaseBranch," "baseBranch: detectedBaseBranch ?? optionalString(config.baseBranch, 'baseBranch'),"
plantswap "$R8" "the message drifts from the signal" "$SIGNALS" "$D" "which git does not accept as a branch name." "which is not a branch name."
