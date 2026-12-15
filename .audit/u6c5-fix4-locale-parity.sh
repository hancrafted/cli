#!/usr/bin/env bash
set -u
[ $# -eq 2 ] || { echo "usage: REPO=<checkout> bash .audit/u6c5-fix4-locale-parity.sh <skills@1.9.1 dist folder> <scratch folder>" >&2; exit 2; }
DIST="$1"; SCRATCH="$2"; REPO="${REPO:?set REPO to the checkout to test}"
HERE="$(cd "$(dirname "$0")" && pwd)"
NODE="$(command -v node)"; BUN="$(command -v bun)"
bad=0
for loc in LANG=en_US.UTF-8 LANG=C LANG=sv_SE.UTF-8 LC_ALL=da_DK.UTF-8 LC_ALL=tr_TR.UTF-8 LANG=cs_CZ.UTF-8 'LC_MESSAGES=sv_SE.UTF-8 LANG=en_US.UTF-8' 'LC_ALL=en_US.UTF-8 LANG=sv_SE.UTF-8'; do
  dir="$SCRATCH/$(printf '%s' "$loc" | tr -c 'A-Za-z0-9' _)"; mkdir -p "$dir"
  run() { env -i PATH="$PATH" HOME="$HOME" $loc REPO="$REPO" "$@"; }
  run DUMP="$dir/bun.json" "$BUN" "$HERE/u6c5-fix4-locale-parity.mjs" "$DIST" "$dir" >/dev/null 2>&1
  run DUMP="$dir/node.json" "$NODE" "$HERE/u6c5-fix4-locale-parity.mjs" "$DIST" "$dir" >/dev/null 2>&1
  real() { run CAND="$1" "$NODE" "$HERE/u6c5-fix4-locale-parity.mjs" "$DIST" "$dir" 2>&1 | awk '{print $2, $3}' | grep real=; }
  diffs=$(diff <(real "$dir/node.json") <(real "$dir/bun.json") | grep '^>' | awk '{print $2}' | tr '\n' ' ')
  if [ -z "$diffs" ]; then echo "SAME [$loc]"; else echo "DIFF [$loc] bun hash read differently by the real install: $diffs"; bad=$((bad+1)); fi
done
[ "$bad" -eq 0 ] && echo "ALL SAME" || echo "$bad locale(s) DIFF"
exit "$bad"
