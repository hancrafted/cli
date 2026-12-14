#!/usr/bin/env bash
AUDIT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$AUDIT_DIR/.." || exit 9
. "$AUDIT_DIR/lib/plant.sh"
PLANT_FORMAT=plain
export W="$PWD"
OUT=.audit/u3i-hadr-split-planted-reds.tsv
printf 'rule\tplant\tcheck\tclean_exit\tplanted_exit\tresult\n' > "$OUT"
revert() {
  git checkout -q HEAD -- packages .archgate .claude scripts .oxlintrc.json
  git clean -qfd packages scripts .archgate .claude/rules >/dev/null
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
