#!/usr/bin/env bash
AUDIT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$AUDIT_DIR/.." || exit 9
. "$AUDIT_DIR/lib/plant.sh"
OUT="$(mktemp)"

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
( plant_revert() { :; }; plant r 'a revert that misses a path' 'true' "echo leak > $LEAK" ) 2>/dev/null
code=$?; rm -f "$LEAK"
expect LEAKED 'a revert that leaves a planted file behind'
expect_stop "$code" 'a revert that leaves a planted file behind'

( plant_revert() { :; }; plant r 'a failing plant that leaks' 'true' "echo leak > $LEAK; exit 1" ) 2>/dev/null
code=$?; rm -f "$LEAK"
expect LEAKED 'a plant that fails after it wrote a file the revert misses'
expect_stop "$code" 'a plant that fails after it wrote a file the revert misses'

ADDED=scripts/plant-selftest-added.txt
BEFORE=scripts/plant-selftest-before.env
DURING=scripts/plant-selftest-during.env
echo kept > "$BEFORE"
plant r 'a plant that adds a file' "echo concurrent > $DURING; test ! -f $ADDED" "echo planted > $ADDED" 2>/dev/null
expect RED 'a plant that adds a file'
if [ -e "$ADDED" ]; then echo "FAIL the file the plant added was left behind"; EXPECT=1; else echo "ok   the file the plant added is removed"; fi
if [ -f "$BEFORE" ]; then echo "ok   an untracked file made before the run survives it"; else echo "FAIL an untracked file made before the run was deleted"; EXPECT=1; fi
if [ -f "$DURING" ]; then echo "ok   an untracked file made while the check ran survives it"; else echo "FAIL an untracked file made while the check ran was deleted"; EXPECT=1; fi
rm -f "$ADDED" "$BEFORE" "$DURING"

STAGED=scripts/plant-selftest-staged.txt
plant r 'a plant that stages a new file' "test ! -f $STAGED" "echo planted > $STAGED && git add $STAGED" 2>/dev/null
expect RED 'a plant that stages a new file'
if [ -e "$STAGED" ]; then echo "FAIL the file the plant staged was left behind"; EXPECT=1; rm -f "$STAGED"; else echo "ok   the file the plant staged is removed"; fi

MINE=scripts/plant-selftest-mine.txt
SWEPT=scripts/plant-selftest-swept.txt
echo mine > "$MINE"
plant r 'a plant that stages a folder holding an untracked file' "test ! -f $SWEPT" "echo planted > $SWEPT && git add -A scripts" 2>/dev/null
expect RED 'a plant that stages a folder holding an untracked file'
if [ -e "$SWEPT" ]; then echo "FAIL the file the plant swept in was left behind"; EXPECT=1; else echo "ok   the file the plant swept in is removed"; fi
if [ -f "$MINE" ]; then echo "ok   an untracked file the plant staged with git add -A survives it"; else echo "FAIL an untracked file the plant staged with git add -A was deleted"; EXPECT=1; fi
if [ -z "$(git diff --cached --name-only)" ]; then echo "ok   nothing is left staged"; else echo "FAIL a file was left staged"; EXPECT=1; fi
rm -f "$SWEPT" "$MINE"

OWN=scripts/plant-selftest-own.txt
GONE=scripts/plant-selftest-gone.txt
printf 'operator notes\n' > "$OWN"
printf 'operator draft\n' > "$GONE"
plant r 'a plant that overwrites and deletes untracked files of the operator' "! grep -q planted $OWN" "echo planted > $OWN && rm $GONE" 2>/dev/null
expect RED 'a plant that overwrites and deletes untracked files of the operator'
if [ "$(cat "$OWN" 2>/dev/null)" = 'operator notes' ]; then echo "ok   an untracked file the plant overwrote is put back"; else echo "FAIL an untracked file the plant overwrote holds: $(cat "$OWN" 2>/dev/null)"; EXPECT=1; fi
if [ "$(cat "$GONE" 2>/dev/null)" = 'operator draft' ]; then echo "ok   an untracked file the plant deleted is put back"; else echo "FAIL an untracked file the plant deleted is gone"; EXPECT=1; fi
rm -f "$OWN" "$GONE"

ACCENT='scripts/plant-selftest-notizen-ä.txt'
printf 'operator notes\n' > "$ACCENT"
plant r 'a plant that overwrites an untracked file with a non-ASCII name' "! grep -q planted '$ACCENT'" "echo planted > '$ACCENT'" 2>/dev/null
expect RED 'a plant that overwrites an untracked file with a non-ASCII name'
if [ "$(cat "$ACCENT" 2>/dev/null)" = 'operator notes' ]; then echo "ok   an untracked file with a non-ASCII name is put back"; else echo "FAIL an untracked file with a non-ASCII name holds: $(cat "$ACCENT" 2>/dev/null)"; EXPECT=1; fi
rm -f "$ACCENT"

TABBED="$(printf 'scripts/plant-selftest-tab\tname.txt')"
printf 'operator notes\n' > "$TABBED"
export TABBED
plant r 'a plant that overwrites an untracked file with a tab in its name' '! grep -q planted "$TABBED"' 'echo planted > "$TABBED"' 2>/dev/null
expect RED 'a plant that overwrites an untracked file with a tab in its name'
if [ "$(cat "$TABBED" 2>/dev/null)" = 'operator notes' ]; then echo "ok   an untracked file with a tab in its name is put back"; else echo "FAIL an untracked file with a tab in its name holds: $(cat "$TABBED" 2>/dev/null)"; EXPECT=1; fi
rm -f "$TABBED"

BECAME=scripts/plant-selftest-became-dir.txt
printf 'operator notes\n' > "$BECAME"
plant r 'a plant that turns an untracked file into a folder' "test -f $BECAME" "rm $BECAME && mkdir $BECAME" 2>/dev/null
expect RED 'a plant that turns an untracked file into a folder'
if [ -f "$BECAME" ] && [ "$(cat "$BECAME")" = 'operator notes' ]; then echo "ok   an untracked file a plant turned into a folder is put back"; else echo "FAIL an untracked file a plant turned into a folder is not put back"; EXPECT=1; fi
rm -rf "$BECAME"

FOLDER=scripts/plant-selftest-became-file
mkdir -p "$FOLDER" && printf 'operator notes\n' > "$FOLDER/notes.txt"
plant r 'a plant that turns an untracked folder into a file' "test -d $FOLDER" "rm -r $FOLDER && echo planted > $FOLDER" 2>/dev/null
expect RED 'a plant that turns an untracked folder into a file'
if [ -d "$FOLDER" ] && [ "$(cat "$FOLDER/notes.txt")" = 'operator notes' ]; then echo "ok   an untracked folder a plant turned into a file is put back"; else echo "FAIL an untracked folder a plant turned into a file is not put back"; EXPECT=1; fi
rm -rf "$FOLDER"

NO_PYTHON="$(mktemp -d)"
printf '#!/bin/sh\necho python3 is not installed >&2\nexit 127\n' > "$NO_PYTHON/python3"
chmod +x "$NO_PYTHON/python3"
( PATH="$NO_PYTHON:$PATH"; plantswap r 'a plant on a machine with no python3' "$CHECK" $TARGET '"name"' '"name "' ) 2>/dev/null
expect RED 'a plant on a machine with no python3'
rm -rf "$NO_PYTHON"

MOVED=packages/kernel/package.moved.json
plant r 'a plant that renames with git mv' "test -f $TARGET" "git mv $TARGET $MOVED" 2>/dev/null
expect RED 'a plant that renames with git mv'
if [ -e "$MOVED" ] || [ ! -f "$TARGET" ]; then echo "FAIL the rename was left behind"; EXPECT=1; else echo "ok   the rename is undone"; fi

NESTED=scripts/plant-selftest-nested/a/b
plant r 'a plant that moves a file into a new nested folder' "test -f $TARGET" "mkdir -p $NESTED && mv $TARGET $NESTED/package.json" 2>/dev/null
expect RED 'a plant that moves a file into a new nested folder'
if [ -e scripts/plant-selftest-nested ] || [ ! -f "$TARGET" ]; then echo "FAIL the move was left behind"; EXPECT=1; else echo "ok   the move and its folders are undone"; fi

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

ROWS=.audit/hancrafted-monorepo.tsv
printf 'uncommitted\trow\n' >> "$ROWS"
( plantswap r 'a plant run beside an uncommitted decision row' "$CHECK" $TARGET '"name"' '"name "' ) 2>/dev/null
if [ "$(tail -1 "$ROWS")" = "$(printf 'uncommitted\trow')" ]; then echo "ok   an uncommitted row in the decision log survives a plant run"; else echo "FAIL a plant run reset the decision log"; EXPECT=1; fi
expect RED 'a plant run beside an uncommitted decision row'
git checkout -q HEAD -- "$ROWS"

rm -f "$OUT"
exit "$EXPECT"
