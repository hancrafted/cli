#!/usr/bin/env bash
AUDIT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$AUDIT_DIR/.." || exit 9
. "$AUDIT_DIR/lib/plant.sh"
PLANT_FORMAT=vitest
OUT=.audit/u6c4-planted-reds.tsv
[ -n "${APPEND:-}" ] || printf 'rule\tplant\tcheck\tclean_exit\tplanted_exit\tresult\tfailed\tfirst\tassertion\n' > "$OUT"

revert() {
  git reset -q
  git checkout -q HEAD -- .
}

UPDATE=packages/init/src/update
COMMAND=$UPDATE/update-command.impure.ts
BOOT=$UPDATE/bootstrap.impure.ts
INFER=$UPDATE/infer.impure.ts
CMDTEST="npx vitest run --project init $UPDATE/update-command.test.ts"

R6="6 the base is the oldest commit"
R17="17 setup choices come from the tree"
R18="18 the bootstrap is recorded and reported"
R19="19 a manifest wins over history"

plantswap "$R6" "git log walks newest first" "$CMDTEST" "$BOOT" "'log', '--reverse', " "'log', "
retired "$R6" "a later commit overwrites the first hit" "equivalent: the early exit once every part is found stops the walk before a later commit is read"
plantswap "$R6" "a part with no history reads as an empty base" "$CMDTEST" "$BOOT" "if (text === undefined) unknown.push(part);
      else recorded.push" "if (text === undefined) recorded.push([part.key, { policy: 'tool', digest: digest('') }]);
      else recorded.push"
plantswap "$R17" "every integration is inferred" "$CMDTEST" "$INFER" "return [...currents.values()].some((current) => current !== undefined);" "return currents.size >= 0;"
plantswap "$R17" "the hooks are always both" "$CMDTEST" "$INFER" "return found.length > 0 ? found : DEFAULT_HOOKS;" "return DEFAULT_HOOKS;"
plantswap "$R17" "the inferred choices are not written back" "$CMDTEST" "$UPDATE/parts.pure.ts" "const CHOICE_KEYS = ['integrations', 'oxlintRules', 'huskyHooks'];" "const CHOICE_KEYS: string[] = [];"
retired "$R17" "a shared part counts as an integration owning it" "the owners filter was dead code: every part shared between integrations is in the baseline plan, so it was deleted"
plantswap "$R18" "the bootstrap line is not printed" "$CMDTEST" "$COMMAND" "\`bootstrap: no" "\`bootstrapped: no"
plantswap "$R18" "the inferred lines are not printed" "$CMDTEST" "$INFER" "\`inferred \${key}" "\`guessed \${key}"
plantswap "$R19" "history is read even when a manifest exists" "$CMDTEST" "$COMMAND" "  if (text !== undefined) {
    try {" "  if (false as boolean) {
    try {"
