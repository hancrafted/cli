#!/usr/bin/env bash
cd "$(dirname "$0")/.." || exit 9
export W="$PWD"
OUT=.audit/u3i-hadr-split-planted-reds.tsv
printf 'rule\tplant\tcheck\tclean_exit\tplanted_exit\tresult\n' > "$OUT"
revert() {
  git checkout -q HEAD -- packages .archgate .claude scripts .oxlintrc.json
  git clean -qfd packages scripts .archgate .claude/rules >/dev/null
}
plant() {
  local rule="$1" what="$2" check="$3" doit="$4"
  bash -c "$check" >/dev/null 2>&1; local clean=$?
  bash -c "$doit"
  local log; log=$(bash -c "$check" 2>&1); local planted=$?
  revert
  local v=RED; [ "$clean" -ne 0 ] && v=DIRTY-BASELINE; [ "$planted" -eq 0 ] && v=STAYED-GREEN
  printf '%s\t%s\t%s\t%s\t%s\t%s\n' "$rule" "$what" "$check" "$clean" "$planted" "$v" | tee -a "$OUT"
}
swap() {
  python3 -c '
import sys
path, old, new = sys.argv[1:4]
text = open(path).read()
if old not in text:
    sys.exit("plant target missing: " + old)
open(path, "w").write(text.replace(old, new, 1))
' "$1" "$2" "$3"
}
pad() {
  python3 -c '
import sys
path, total = sys.argv[1], int(sys.argv[2])
lines = open(path).read().split("\n")
while len(lines) - 1 < total:
    lines.insert(-1, "")
open(path, "w").write("\n".join(lines))
' "$1" "$2"
}
export -f swap pad

PACK=packages/adr/packs/adrs
H3="$PACK/HADR-003-adr-body-shape.rules.ts"
H6="$PACK/HADR-006-adr-rule-markers.rules.ts"
SYNC='node packages/cli/src/main.ts adr sync >/dev/null'
DROP_RULE="python3 -c '
import re
p = \"$H6\"
s = open(p).read()
a = s.index(\"    \x27adr-rule-mentions\x27: {\")
b = s.index(\"  },\n} satisfies RuleSet;\")
open(p, \"w\").write(s[:a] + s[b:])
'"

R1='HADR-006 declares adr-rule-mentions, which its prose marks'
plant "$R1" 'adr-rule-mentions dropped from the HADR-006 rules file, synced' 'npm run lint' "$DROP_RULE && $SYNC"
DROP_H3="python3 -c '
p = \"$H3\"
s = open(p).read()
a = s.index(\"    \x27adr-numbered-decision\x27: {\")
b = s.index(\"    \x27adr-numbered-dos-donts\x27: {\")
open(p, \"w\").write(s[:a] + s[b:])
'"
R1B='HADR-006 checks the markers HADR-003 keeps after the split'
plant "$R1B" 'adr-numbered-decision dropped from the HADR-003 rules file, synced' 'npx archgate check' "$DROP_H3 && $SYNC"
plant "$R1" 'adr-rule-mentions dropped from the HADR-006 rules file, synced' 'npx vitest run --project archgate adrs/HADR-006' "$DROP_RULE && $SYNC"

R2='each HADR rules file fits the 250-line max-lines cap with no override'
plant "$R2" 'HADR-003 rules file padded to 251 lines' "npx oxlint --type-aware $H3" "pad $H3 251"
plant "$R2" 'HADR-006 rules file padded to 251 lines' "npx oxlint --type-aware $H6" "pad $H6 251"
plant "$R2" 'HADR-003 rules file padded to 251 lines (whole lint step)' 'npm run lint' "pad $H3 251"

R3='HADR-006 ships in the core pack'
plant "$R3" 'HADR-006 dropped from the core pack in packs.json' 'npx vitest run --project adr src/catalog/shipped-packs.test.ts' "swap packages/adr/packs/packs.json '        \"HADR-006\",
' ''"
