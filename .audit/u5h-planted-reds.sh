#!/usr/bin/env bash
AUDIT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$AUDIT_DIR/.." || exit 9
. "$AUDIT_DIR/lib/plant.sh"
PLANT_FORMAT=plain
OUT=.audit/u5h-planted-reds.tsv
[ -n "${APPEND:-}" ] || printf 'rule\tplant\tcheck\tclean_exit\tplanted_exit\tresult\n' > "$OUT"

revert() {
  git reset -q
  git checkout -q HEAD -- .
  git clean -qfd packages scripts .archgate .audit >/dev/null
}

R=packages/eval/evals/harness/promptfoo/run.ts
W=packages/eval/evals/harness/workspace.ts
check='npm run -s gen:embedded >/dev/null && npm run -s build:bin >/dev/null && npm run -s smoke:adopter'

plantswap "1 eval finds promptfoo in the project" "the lookup asks for another tool" "$check" $R "ports.proc.which('promptfoo', folder)" "ports.proc.which('promptfoo-absent', folder)"
plantswap "1 eval finds promptfoo in the project" "the lookup stops before it reports the missing install" "$check" $R "if (found === undefined)" "if (found === undefined && false)"
plantswap "2 --repo defaults to the current folder" "the default is this monorepo's eval folder" "$check" $R "args.repo ?? '.'" "args.repo ?? 'packages/eval'"
plantswap "3 the skill installs from the ref into the workspace" "the skill lands in a folder the agent never reads" "$check" $W "const target = under(root, options.skillDir, options.skill);" "const target = under(root, options.skillDir, \`\${options.skill}-x\`);"
plantswap "3 the skill installs from the ref into the workspace" "the archive names another skill" "$check" $W "options.ref, \`skills/\${options.skill}\`]" "options.ref, 'skills/refine']"
