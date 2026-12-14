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

expect_stop() {
  if [ "$1" = 10 ]; then echo "ok   $2: the run stopped"; else echo "FAIL $2: wanted exit 10, got $1"; EXPECT=1; fi
}

LEAK=scripts/plant-selftest-leak.txt
( plant r 'a revert that misses a path' 'true' "echo leak > $LEAK" ) 2>/dev/null
code=$?; rm -f "$LEAK"
expect LEAKED 'a revert that leaves a planted file behind'
expect_stop "$code" 'a revert that leaves a planted file behind'

( plant r 'a failing plant that leaks' 'true' "echo leak > $LEAK; exit 1" ) 2>/dev/null
code=$?; rm -f "$LEAK"
expect LEAKED 'a plant that fails after it wrote a file the revert misses'
expect_stop "$code" 'a plant that fails after it wrote a file the revert misses'

DIST_DIR="$(mktemp -d)"
DIST="$DIST_DIR/hancrafted"
echo built-from-head > "$DIST"
BUILDS="! grep -q '\"name \"' $TARGET || { echo built-from-plant > $DIST; exit 1; }"
( PLANT_DIST="$DIST" PLANT_REBUILD="echo rebuilt > $DIST"; plantswap r 'a check that builds the binary from the plant' "$BUILDS" $TARGET '"name"' '"name "' ) 2>/dev/null
expect RED 'a check that rebuilds the binary from the plant'
if [ "$(cat "$DIST")" = rebuilt ]; then echo "ok   the binary built from the plant is rebuilt after the revert"; else echo "FAIL the binary built from the plant was left: $(cat "$DIST")"; EXPECT=1; fi

( PLANT_DIST="$DIST" PLANT_REBUILD='false'; plantswap r 'a binary that cannot be rebuilt' "$BUILDS" $TARGET '"name"' '"name "' ) 2>/dev/null
code=$?
expect LEAKED 'a binary built from the plant that cannot be rebuilt'
expect_stop "$code" 'a binary built from the plant that cannot be rebuilt'

rm -f "$DIST"
( PLANT_DIST="$DIST" PLANT_REBUILD='false'; plantswap r 'a check that builds an absent binary' "$BUILDS" $TARGET '"name"' '"name "' ) 2>/dev/null
expect RED 'a check that builds a binary that was absent'
if [ -e "$DIST" ]; then echo "FAIL a binary that was absent before the plant was left behind"; EXPECT=1; else echo "ok   a binary that was absent before the plant is removed"; fi
rm -rf "$DIST_DIR"

rows_before=$(wc -l < "$OUT")
( revert() { git checkout -q -- packages; git clean -qfd packages >/dev/null; : > "$OUT"; }
  plantswap r 'a revert that resets the output file' "$CHECK" $TARGET '"name"' '"name "' ) 2>/dev/null
rows_after=$(wc -l < "$OUT")
if [ "$rows_after" -eq $((rows_before + 1)) ]; then echo "ok   rows written before a revert that resets the output file survive it"; else echo "FAIL a revert that resets the output file left $rows_after rows, wanted $((rows_before + 1))"; EXPECT=1; fi
expect RED 'a revert that resets the output file'

rm -f "$OUT"
exit "$EXPECT"
