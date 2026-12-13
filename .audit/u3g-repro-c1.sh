#!/usr/bin/env bash
. "$(dirname "$0")/u3g-repro-lib.sh"
root=$(mktemp -d); trap 'rm -rf "$root"' EXIT
cd "$root" && git init -q -b main
printf '.claude/settings.local.json\nsecrets/\n.env\n' > .gitignore
echo '# c1' > README.md && mkdir src && echo 'export {};' > src/keep.ts
git add -A && git commit -qm start
mkdir .claude secrets && echo '{ "model": "mine" }' > .claude/settings.local.json && echo a > secrets/a && echo X=1 > .env
before=$(snapshot "$root")
"$BIN" init --yes > "$root.log" 2>&1; code=$?
after=$(snapshot "$root")
"$BIN" init --yes --dry-run > /dev/null 2>&1; rerun=$?
echo "c1: init exit $code (want 3), tree same: $([ "$before" = "$after" ] && echo yes || echo no), dry-run re-run exit $rerun (want 0)"
[ "$before" = "$after" ] || diff <(echo "$before") <(echo "$after") | head -20
[ "$code" -eq 3 ] && [ "$before" = "$after" ] && [ "$rerun" -eq 0 ]
