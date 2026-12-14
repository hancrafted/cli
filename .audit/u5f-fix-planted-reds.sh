#!/usr/bin/env bash
AUDIT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$AUDIT_DIR/.." || exit 9
. "$AUDIT_DIR/lib/plant.sh"
PLANT_FORMAT=plain
OUT=.audit/u5f-fix-planted-reds.tsv
SKILLS=${SKILLS:?SKILLS names a skills clone that has 95ee16e and 038909e}
export SKILLS
[ -n "${APPEND:-}" ] || printf 'rule\tplant\tcheck\tclean_exit\tplanted_exit\tresult\n' > "$OUT"

revert() {
  git reset -q
  git checkout -q HEAD -- .
  git clean -qfd packages scripts .archgate .audit >/dev/null
}

S=.audit/u5f-sync-skills.sh
M=.audit/u5b-eval-strip.mjs
check() { printf '.audit/u5f-fix-sync-checks.sh %s' "$1"; }

plantswap "1 a new upstream file the strip would remove stops the sync" "the unclassified check no longer stops the script" "$(check new-file)" $S '"$work/added-upstream" || exit 5' '"$work/added-upstream" || true'
plantswap "1 a new upstream file the strip would remove stops the sync" "the allow list is ignored" "$(check allowed-new-file)" $M 'const allowed = lines(allowFile);' 'const allowed = [];'
plantswap "2 a rerun on a synced tree exits 0 with already synced" "the ancestor test never fires" "$(check rerun)" $S 'if git -C "$root" merge-base --is-ancestor "$new_to" HEAD; then' 'if false; then'
plantswap "3 a dropped kept file is listed and the exit stays 0" "the dropped list is never computed" "$(check dropped)" $S '>"$work/dropped" || true' '>/dev/null || : >"$work/dropped"'
plantswap "3 a dropped kept file is listed and the exit stays 0" "a drop makes the sync exit non-zero" "$(check dropped)" $S '  report_dropped
else' '  report_dropped
  exit 6
else'
plantswap "4 the merge message trailer comes from SYNC_TRAILER" "the Sonnet trailer is hardcoded again" "$(check trailer-set)" $S '$SYNC_TRAILER"' 'Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>"'
plantswap "4 the merge message trailer comes from SYNC_TRAILER" "a trailer is appended when none is set" "$(check trailer-default)" $S '[ -z "${SYNC_TRAILER:-}" ] ||' ''
