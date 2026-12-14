#!/usr/bin/env bash
AUDIT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$AUDIT_DIR/.." || exit 9
. "$AUDIT_DIR/lib/plant.sh"
PLANT_FORMAT=plain
OUT=.audit/u6b-fix-planted-reds.tsv
[ -n "${APPEND:-}" ] || printf 'rule\tplant\tcheck\tclean_exit\tplanted_exit\tresult\n' > "$OUT"

revert() {
  git reset -q
  git checkout -q HEAD -- .
}

EACH=packages/markdown/src/packages/cli/lib/each
INIT=packages/init/src/integrations
UPD=packages/init/src/update
EACH_CHECK="npx vitest run --project markdown packages/markdown/src/packages/cli/tests/each-config.test.ts packages/markdown/src/packages/cli/lib/each"
INIT_CHECK="npx vitest run --project init $INIT/markdown-harness.test.ts"
UPDATE_CHECK="npx vitest run --project init $UPD/update-command.test.ts -t per-skill"

R1="1 update does not own the per-skill config"
plantswap "$R1" "the per-skill config is a part again" "$UPDATE_CHECK" "$UPD/parts.pure.ts" "  if (isPerSkillConfig(action.path)) return [];
" ""

R2="2 --each refuses what it cannot run before touching the filesystem"
plantswap "$R2" "--root and query are not refused beside --each" "$EACH_CHECK" "$EACH/each-refusal.impure.ts" "[...moduleScopedArgv(rest), '--root', DEFAULT_ROOT, '--config', DEFAULT_CONFIG]" "[...moduleScopedArgv(rest)]"
plantswap "$R2" "a path operand is accepted" "$EACH_CHECK" "$EACH/each-refusal.impure.ts" "return parsed.invocation.paths === undefined ? undefined :" "return true ? undefined :"
plantswap "$R2" "the refusal is not consulted" "$EACH_CHECK" "$EACH/dispatch.impure.ts" "return reason === undefined ? runEach" "return true ? runEach"

R3="3 a missing folder exits 2 and --each is appended only with eval"
plantswap "$R3" "a missing folder is read as present" "$EACH_CHECK" "$EACH/each-run.impure.ts" "resolvedKindOf(folder) === 'directory' ? listEachFolders(folder) : undefined" "listEachFolders(folder) ?? { governed: [], ungoverned: [] }"
plantswap "$R3" "check:docs runs --each without eval" "$INIT_CHECK" "$INIT/markdown-harness.pure.ts" "if (has(input, 'eval')) runs.push" "if (true) runs.push"

R4="4 the each answer is a typed envelope with the each discriminator"
plantswap "$R4" "the command key is dropped" "$EACH_CHECK" "packages/markdown/src/packages/response-contract/lib/response.pure.ts" "{ command: 'each', each: invocation.each, runs, ungoverned }" "{ each: invocation.each, runs, ungoverned } as never"

R5="5 each run stderr is attributed to its folder"
plantswap "$R5" "stderr lines carry no folder" "$EACH_CHECK" "$EACH/each-response.pure.ts" '`${run.root}: ${line}\n`' '`${line}\n`'

R6="6 a governed folder whose config governs no file fails"
plantswap "$R6" "an empty governed folder passes" "$EACH_CHECK" "$EACH/each-response.pure.ts" "const empty = run.code === NOTHING_WRONG && governsNothing(response);" "const empty = false;"
plantswap "$R6" "a nested folder is walked" "$EACH_CHECK" "$EACH/each-folders.impure.ts" "governed: children.filter(holdsConfig)," "governed: [...children.filter(holdsConfig), 'shape/group/inner'],"
