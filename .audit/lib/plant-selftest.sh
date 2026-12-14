#!/usr/bin/env bash
AUDIT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$AUDIT_DIR/.." || exit 9
. "$AUDIT_DIR/lib/plant.sh"
OUT="$(mktemp)"
revert() { git checkout -q -- packages; git clean -qfd packages >/dev/null; }

TARGET=packages/kernel/package.json
CHECK="grep -q '\"name\"' packages/kernel/package.json"
EXPECT=0

verdict_of() { tail -1 "$OUT" | awk -F'\t' '{print $6}'; }
expect() {
  local got; got=$(verdict_of)
  if [ "$got" = "$1" ]; then echo "ok   $2: $got"; else echo "FAIL $2: wanted $1, got $got"; EXPECT=1; fi
}

plantswap r 'a present target' "$CHECK" $TARGET '"name"' '"name "' 2>/dev/null
expect RED 'a present target is judged by its check'

plantswap r 'a missing target' 'true' $TARGET 'text that is not in the file' 'x' 2>/dev/null
expect MISSING-TARGET 'a missing target'

plantswap r 'an ambiguous target' 'true' $TARGET '"' 'x' 2>/dev/null
expect MISSING-TARGET 'a target matched more than once'

plantswap r 'a missing file' 'true' packages/kernel/no-such-file 'a' 'b' 2>/dev/null
expect MISSING-TARGET 'a file that does not exist'

plant r 'a failing plant command' 'true' 'exit 3' 2>/dev/null
expect MISSING-TARGET 'a plant command that fails'

plant r 'a sed that matches nothing' 'true' "sed -i '' 's/text that is not in the file/x/' $TARGET" 2>/dev/null
expect MISSING-TARGET 'a plant that changes nothing'

plant r 'the second swap of a pair is missing' 'true' "swap $TARGET '\"name\"' '\"name \"'; swap $TARGET 'text that is not in the file' x" 2>/dev/null
expect MISSING-TARGET 'a pair whose second swap is missing'

plantswap r 'a stayed-green plant' 'true' $TARGET '"name"' '"name "' 2>/dev/null
expect STAYED-GREEN 'a plant that applies and is not caught'

rm -f "$OUT"
exit "$EXPECT"
