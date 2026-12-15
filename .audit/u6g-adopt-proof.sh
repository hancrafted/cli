#!/usr/bin/env bash
# Usage: u6g-adopt-proof.sh <scratch dir>
# Clones this repo's HEAD into <scratch dir>/clone (a repo with a hand-written harness.config.json and no manifest), runs
# `hancrafted update --adopt` there with dist/hancrafted, and checks the U6g gate: after the adopt, `update --check` exits 0 and a
# second `update` changes nothing, and no hand-written tool file was replaced. Real npm runs inside the scratch clone only.
# Writes <scratch dir>/transcript.md and <scratch dir>/exits.tsv; exits 1 when any step's exit differs from the expected one.
set -u
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SCRATCH="$(mkdir -p "${1:?scratch dir}" && cd "$1" && pwd)"
BIN="${HANCRAFTED_BIN:-$HERE/dist/hancrafted}"
MODULES="${NODE_MODULES_SRC:-$HERE/node_modules}"
CLONE="$SCRATCH/clone"
OUT="$SCRATCH/transcript.md"
EXITS="$SCRATCH/exits.tsv"
rm -rf "$CLONE" "$SCRATCH/shim" "$SCRATCH/gh-calls.log"
mkdir -p "$SCRATCH/shim"
printf '#!/bin/sh\necho "gh $*" >> %s/gh-calls.log\nexit 1\n' "$SCRATCH" > "$SCRATCH/shim/gh"
chmod +x "$SCRATCH/shim/gh"
export PATH="$SCRATCH/shim:$PATH"
git clone -q "$HERE" "$CLONE" && cp -R "$MODULES" "$CLONE/node_modules"
cd "$CLONE" || exit 9
: > "$EXITS"
printf '# U6g adopt proof transcript\n\nbinary: %s (`hancrafted version` %s)\nclone of: %s at %s\nmanifest before: %s\n' \
  "$BIN" "$("$BIN" version)" "$HERE" "$(git rev-parse --short HEAD)" "$([ -e .hancrafted/manifest.json ] && echo present || echo absent)" > "$OUT"

MISMATCH=0
record() {
  local step="$1" got="$2" want="$3" verdict=ok
  [ "$got" = "$want" ] || { verdict=MISMATCH; MISMATCH=$((MISMATCH + 1)); }
  printf '%s\t%s\t%s\t%s\n' "$step" "$got" "$want" "$verdict" >> "$EXITS"
  printf -- '- %s: %s (expected %s) %s\n' "$step" "$got" "$want" "$verdict" >> "$OUT"
}
changed() { git status --porcelain | wc -l | tr -d ' '; }
run() {
  local step="$1" want="$2"; shift 2
  printf '\n### %s\n\n```\n$ hancrafted %s\n' "$step" "$*" >> "$OUT"
  "$BIN" "$@" > "$SCRATCH/last.log" 2>&1
  local code=$?
  grep -vE '^    |^match |^gh label create|^npm warn|^$|looking for funding|npm fund|npm audit|vulnerabilit|^To address|^added ' "$SCRATCH/last.log" | cut -c1-200 | tail -80 >> "$OUT"
  printf 'exit %s\nfiles changed in the tree: %s\n```\n' "$code" "$(changed)" >> "$OUT"
  record "$step" "$code" "$want"
}

run '1. update --adopt (the report: nothing recorded)' 1 update --adopt
record '1b. files changed by the report' "$(changed)" 0

run '2. update --adopt --force=.none (every differing tool part refused as conflict unknown)' 1 update --adopt --force=.none
record '2b. files changed by the refused run' "$(changed)" 0

KEEP="$(grep -E '^conflict unknown ' "$SCRATCH/last.log" | sed -E 's/^conflict unknown [a-zA-Z]+://; s/#.*$//' | LC_ALL=C sort -u | paste -sd, -)"
printf '\nkeep list derived from the conflict lines: %s\n' "$KEEP" >> "$OUT"
[ -n "$KEEP" ] || { printf 'no conflict lines, so the keep list is empty and the proof would test nothing\n' >> "$OUT"; exit 1; }

HAND_FILES="$(printf '%s' "$KEEP" | tr ',' '\n' | grep -vE '^package\.json$' | paste -sd' ' -)"
BEFORE="$(cat $HAND_FILES | shasum)"
run '3. update --adopt --keep=<the conflicting paths> (records the manifest)' 0 update --adopt "--keep=$KEEP"
record '3b. hand-written tool files unchanged by the adopt' "$([ "$(cat $HAND_FILES | shasum)" = "$BEFORE" ] && echo same || echo changed)" same
record '3c. manifest recorded' "$([ -e .hancrafted/manifest.json ] && echo yes || echo no)" yes
git add -A && git -c user.email=scratch@example.com -c user.name=scratch commit -qm 'adopt the hand-written harness'

run '4. update --check after the adopt' 0 update --check
run '5. second update (changes nothing)' 0 update
record '5b. files changed by the second update' "$(changed)" 0
run '6. update --adopt on a repo that has a manifest (refused)' 2 update --adopt --force
record '6b. files changed by the refused adopt' "$(changed)" 0

printf '\nmismatches: %s\n' "$MISMATCH" >> "$OUT"
[ "$MISMATCH" -eq 0 ]
