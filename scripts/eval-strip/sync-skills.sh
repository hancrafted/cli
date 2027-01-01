#!/bin/sh
set -eu

usage='usage: sync-skills.sh <skills-clone> <from> <to> [--no-merge]
  <from> is the skills commit already imported, <to> the skills commit to import.
  Rewrites <from>..<to> into packages/eval, the folder of the imported history, checks every rewritten commit against its source,
  merges them (no commit) and applies the strip policy. A clean merge is committed; otherwise the
  conflicting files are listed and the merge is left for conforming. A new upstream file the strip
  would remove must be on scripts/eval-strip/remove-allow.txt, else the script stops before merging.
  SYNC_TRAILER, when set, is appended to the merge commit message as its last line.'

skills=${1:?$usage}
from=${2:?$usage}
to=${3:?$usage}
mode=${4:-merge}
subdir=packages/evals
imported=packages/eval
root=$(git rev-parse --show-toplevel)
lists="$root/scripts/eval-strip"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

fail() {
  echo "FAIL: $*" >&2
  exit 1
}

from_sha=$(git -C "$skills" rev-parse "$from^{commit}")
to_sha=$(git -C "$skills" rev-parse "$to^{commit}")
git -C "$skills" merge-base --is-ancestor "$from_sha" "$to_sha" || fail "$from is not an ancestor of $to"
echo "skills $(echo "$from_sha" | cut -c1-7)..$(echo "$to_sha" | cut -c1-7): $(git -C "$skills" rev-list --count "$from_sha..$to_sha") commits"

git clone -q --no-checkout --no-hardlinks "$skills" "$work/rewrite"
git -C "$work/rewrite" fetch -q "$skills" '+refs/*:refs/skills/*'
git -C "$work/rewrite" checkout -q -B rewrite "$to_sha"

map="$work/map"
: >"$map"
export MAP="$map"
(
  cd "$work/rewrite"
  FILTER_BRANCH_SQUELCH_WARNING=1 git filter-branch -f \
    --index-filter 'git ls-files -s | sed "s-\t\"*-&'"$imported"'/-" | GIT_INDEX_FILE=$GIT_INDEX_FILE.new git update-index --index-info && mv "$GIT_INDEX_FILE.new" "$GIT_INDEX_FILE"' \
    --commit-filter 'new=$(git commit-tree "$@") && echo "$GIT_COMMIT $new" >>"$MAP" && echo "$new"' \
    -- rewrite >/dev/null 2>&1
)

mapped() { awk -v sha="$1" '$1 == sha { print $2 }' "$map"; }
new_from=$(mapped "$from_sha")
new_to=$(mapped "$to_sha")
[ -n "$new_from" ] && [ -n "$new_to" ] || fail "the rewrite lost $from or $to"

git -C "$root" fetch -q "$work/rewrite" "$new_to"
git -C "$root" cat-file -e "$new_from^{commit}"
git -C "$root" merge-base --is-ancestor "$new_from" HEAD ||
  fail "rewritten $from ($(echo "$new_from" | cut -c1-8)) is not an ancestor of HEAD: the import and this rewrite disagree"
echo "rewrite: $from -> $(echo "$new_from" | cut -c1-8) (reachable from HEAD), $to -> $(echo "$new_to" | cut -c1-8)"

fingerprint() {
  git -C "$1" show -s --format='%an%n%ae%n%ad%n%cn%n%ce%n%cd%n%B' --date=raw "$2"
}
checked=0
for old in $(git -C "$skills" rev-list --reverse "$from_sha..$to_sha"); do
  new=$(mapped "$old")
  [ -n "$new" ] || fail "no rewritten commit for $old"
  [ "$(fingerprint "$skills" "$old")" = "$(fingerprint "$root" "$new")" ] || fail "author, committer, dates or message differ: $old $new"
  [ "$(git -C "$skills" rev-parse "$old^{tree}")" = "$(git -C "$root" rev-parse "$new:$imported")" ] || fail "tree differs under $imported: $old $new"
  old_parents=$(git -C "$skills" rev-list --parents -n1 "$old" | cut -d' ' -f2- | tr ' ' '\n' | while read -r parent; do [ -n "$parent" ] && mapped "$parent"; done | tr '\n' ' ')
  new_parents=$(git -C "$root" rev-list --parents -n1 "$new" | cut -d' ' -f2- | tr '\n' ' ')
  [ "$old_parents" = "$new_parents" ] || fail "parents differ: $old $new"
  checked=$((checked + 1))
done
echo "per-commit: $checked rewritten commits match authorship, dates, messages, parents and the tree under $imported"

git -C "$root" update-ref "refs/sync/skills-$(echo "$to_sha" | cut -c1-7)" "$new_to"
[ "$mode" = "--no-merge" ] && exit 0

if git -C "$root" merge-base --is-ancestor "$new_to" HEAD; then
  echo "already synced: $to ($(echo "$new_to" | cut -c1-8)) is an ancestor of HEAD"
  exit 0
fi

[ -z "$(git -C "$root" status --porcelain)" ] || fail "the working tree is not clean"
git -C "$root" diff --name-only --no-renames "$new_from" "$new_to" | sed "s#^$imported/##" >"$work/touched"
git -C "$root" diff --name-only --no-renames --diff-filter=D "$new_from" "$new_to" | sed "s#^$imported/##" >"$work/deleted-upstream"
git -C "$root" diff --name-only --no-renames --diff-filter=A "$new_from" "$new_to" | sed "s#^$imported/##" >"$work/added-upstream"

node "$lists/eval-strip.mjs" unclassified "$work/added-upstream" || exit 5
grep -Fxf "$work/deleted-upstream" "$lists/kept-files.txt" >"$work/dropped" || true

report_dropped() {
  [ -s "$work/dropped" ] || return 0
  echo "DROPPED KEPT FILES (deleted upstream, now deleted here): $(wc -l <"$work/dropped" | tr -d ' ')"
  cat "$work/dropped"
}

git -C "$root" merge --no-ff --no-commit "$new_to" >"$work/merge.out" 2>&1 || true
git -C "$root" diff --name-only --diff-filter=U | sed "s#^$subdir/##" >"$work/unmerged"

if [ -s "$work/unmerged" ]; then
  git -C "$root" diff --name-only --diff-filter=U >"$work/unmerged-paths"
  : >"$work/stripped-conflicts"
  while read -r file; do
    if node "$lists/eval-strip.mjs" kept "$file"; then :; else
      echo "$file" >>"$work/stripped-conflicts"
      git -C "$root" rm -q --force -- "$subdir/$file"
    fi
  done <"$work/unmerged"
  echo "conflicts on files the strip removes (kept deleted): $(wc -l <"$work/stripped-conflicts" | tr -d ' ')"
fi

node "$lists/eval-strip.mjs" sync "$work/deleted-upstream" "$work/added-upstream"
git -C "$root" add scripts/eval-strip/kept-files.txt scripts/eval-strip/removed.tsv

message="chore: sync packages/evals to skills main at $(echo "$to_sha" | cut -c1-7) with history

Imports the commits hancrafted/skills main gained since $(echo "$from_sha" | cut -c1-7), rewritten into
packages/eval, the former name of the folder, by the same filter-branch subdirectory rewrite as before (scripts/eval-strip/sync-skills.sh).
Files the strip removes stay removed; files upstream added or deleted are classified in
scripts/eval-strip/kept-files.txt."
[ -z "${SYNC_TRAILER:-}" ] || message="$message

$SYNC_TRAILER"
printf '%s\n' "$message" >"$(git -C "$root" rev-parse --git-path MERGE_MSG)"
git -C "$root" diff --name-only --diff-filter=U | sed "s#^$subdir/##" >"$work/conflicts"
if [ -s "$work/conflicts" ]; then
  echo "CONFLICTS TO CONFORM ($(wc -l <"$work/conflicts" | tr -d ' ')), merge left in progress:"
  cat "$work/conflicts"
  report_dropped
  echo "message for the merge commit is in MERGE_MSG; resolve, git add, git commit"
  exit 3
fi

if git -C "$root" commit -q -F "$(git -C "$root" rev-parse --git-path MERGE_MSG)"; then
  echo "merged: $(git -C "$root" rev-parse --short HEAD)"
  report_dropped
else
  report_dropped
  echo "MERGE STAGED, hook refused it: conform the staged tree, then run git commit (message kept in MERGE_MSG)"
  exit 4
fi
