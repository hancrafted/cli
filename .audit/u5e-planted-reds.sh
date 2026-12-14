#!/usr/bin/env bash
AUDIT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$AUDIT_DIR/.." || exit 9
. "$AUDIT_DIR/lib/plant.sh"
PLANT_FORMAT=plain
OUT=.audit/u5e-planted-reds.tsv
[ -n "${APPEND:-}" ] || printf 'rule\tplant\tcheck\tclean_exit\tplanted_exit\tresult\n' > "$OUT"

revert() {
  git reset -q
  git checkout -q HEAD -- .
}

ARCHGATE='npx archgate check'

plantswap "1 D1 names an open removing unit" "U5g is ticked while D1 names it" "$ARCHGATE" .audit/hancrafted-monorepo.todo.md '  - [ ] U5g ' '  - [x] U5g '
plantswap "1 D1 names an open removing unit" "D1 names the ticked U5c2" "$ARCHGATE" .audit/hancrafted-monorepo.debt.md '- Removing unit: U5g,' '- Removing unit: U5c2,'
