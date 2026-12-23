#!/usr/bin/env bash
set -u
AUDIT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$AUDIT_DIR/.."
SRC=${AUDIT_SRC:-$ROOT/scripts/eval-strip}
SKILLS=${SKILLS:?SKILLS names a skills clone that has 95ee16e and 038909e}
case_name=${1:?usage: u5f-fix-sync-checks.sh new-file|allowed-new-file|rerun|dropped|trailer-set|trailer-default}
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
export GIT_AUTHOR_NAME=t GIT_AUTHOR_EMAIL=t@t GIT_COMMITTER_NAME=t GIT_COMMITTER_EMAIL=t@t

git clone -q --local "$ROOT" "$tmp/repo" || exit 9
git clone -q --local "$SKILLS" "$tmp/skills" || exit 9
git -C "$tmp/skills" checkout -q --detach 038909e || exit 9
cp "$SRC/sync-skills.sh" "$SRC/eval-strip.mjs" "$tmp/repo/scripts/eval-strip/"
[ -f "$SRC/remove-allow.txt" ] && cp "$SRC/remove-allow.txt" "$tmp/repo/scripts/eval-strip/"
git -C "$tmp/repo" add -A scripts && git -C "$tmp/repo" commit -q --allow-empty -m "scratch: planted audit scripts" || exit 9

upstream() {
  git -C "$tmp/skills" add -A
  git -C "$tmp/skills" commit -q -m "upstream change"
}
sync() {
  (cd "$tmp/repo" && sh scripts/eval-strip/sync-skills.sh "$tmp/skills" "$1" "$(git -C "$tmp/skills" rev-parse HEAD)" 2>&1)
}
head_of_repo() { git -C "$tmp/repo" rev-parse HEAD; }

case "$case_name" in
  new-file)
    mkdir "$tmp/skills/brandnew" && echo x >"$tmp/skills/brandnew/thing.txt"
    upstream
    before=$(head_of_repo)
    out=$(sync 038909e); code=$?
    [ "$code" -ne 0 ] && [ "$(head_of_repo)" = "$before" ] && printf '%s' "$out" | grep -q 'brandnew/thing.txt'
    ;;
  allowed-new-file)
    mkdir "$tmp/skills/brandnew" && echo x >"$tmp/skills/brandnew/thing.txt"
    upstream
    printf 'brandnew/\n' >>"$tmp/repo/scripts/eval-strip/remove-allow.txt"
    git -C "$tmp/repo" add -A scripts && git -C "$tmp/repo" commit -q -m "allow brandnew"
    out=$(sync 038909e); code=$?
    [ "$code" -eq 0 ] && printf '%s' "$out" | grep -q '^merged:'
    ;;
  rerun)
    out=$( (cd "$tmp/repo" && sh scripts/eval-strip/sync-skills.sh "$tmp/skills" 95ee16e 038909e 2>&1) ); code=$?
    [ "$code" -eq 0 ] && printf '%s' "$out" | grep -q 'already synced' && ! printf '%s' "$out" | grep -qE '^(KEEP|DROP|REMOVE)'
    ;;
  dropped)
    rm "$tmp/skills/LICENSE"
    upstream
    out=$(sync 038909e); code=$?
    [ "$code" -eq 0 ] && printf '%s' "$out" | grep -q '^merged:' && printf '%s' "$out" | tail -n 3 | grep -q 'LICENSE' && printf '%s' "$out" | grep -q 'DROPPED KEPT FILES'
    ;;
  trailer-set|trailer-default)
    echo x >"$tmp/skills/evals/harness/zz-new.txt"
    upstream
    if [ "$case_name" = trailer-set ]; then
      out=$(SYNC_TRAILER='Co-Authored-By: Someone <a@b.c>' sync 038909e); code=$?
      [ "$code" -eq 0 ] && printf '%s' "$out" | grep -q '^merged:' && [ "$(git -C "$tmp/repo" log -1 --format=%B | sed '/^$/d' | tail -n1)" = 'Co-Authored-By: Someone <a@b.c>' ]
    else
      out=$(sync 038909e); code=$?
      [ "$code" -eq 0 ] && printf '%s' "$out" | grep -q '^merged:' && ! git -C "$tmp/repo" log -1 --format=%B | grep -qi 'co-authored-by'
    fi
    ;;
  *) echo "unknown case $case_name" >&2; exit 9 ;;
esac
status=$?
[ "$status" -eq 0 ] || { printf '%s\n' "${out:-}" | tail -n 15 >&2; }
exit "$status"
