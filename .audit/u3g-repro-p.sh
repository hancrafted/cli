#!/usr/bin/env bash
. "$(dirname "$0")/u3g-repro-lib.sh"
root=$(mktemp -d); trap 'rm -rf "$root"' EXIT
cd "$root" && git init -q -b main && echo 'tmp/' > .gitignore && git add -A && git commit -qm start
mkdir -p tmp/app tmp/empty && echo n > tmp/app/notes.txt
before=$(snapshot "$root")
(cd tmp/app && "$BIN" init --yes > /dev/null 2>&1); full=$?
(cd tmp/empty && "$BIN" init --yes > /dev/null 2>&1); empty=$?
after=$(snapshot "$root")
echo "p: init in a non-empty ignored folder exit $full (want 1), in an empty one exit $empty (want 3), tree same: $([ "$before" = "$after" ] && echo yes || echo no)"
[ "$before" = "$after" ] || diff <(echo "$before") <(echo "$after") | head -20
[ "$full" -eq 1 ] && [ "$empty" -eq 3 ] && [ "$before" = "$after" ]
