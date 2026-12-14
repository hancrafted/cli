#!/bin/sh
set -eu

skills=${1:?usage: u5a-eval-compare.sh <skills-clone> [skills-ref] [cli-rev]}
ref=${2:-origin/main}
rev=${3:-HEAD}
root=$(git rev-parse --show-toplevel)
allow="$root/.audit/u5a-eval-compare.allow"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

git -C "$skills" ls-tree -r "$ref" >"$work/skills"
git -C "$root" ls-tree -r "$rev" packages/eval/ | sed 's#\tpackages/eval/#\t#' >"$work/eval"

diff "$work/skills" "$work/eval" | sed -n 's/^[<>] [0-9]* [a-z]* [0-9a-f]*\t//p' | sort -u >"$work/differ" || true
grep -v '^#' "$allow" | sed '/^$/d' | cut -f1 | sort -u >"$work/allowed"

unlisted=$(comm -23 "$work/differ" "$work/allowed")
stale=$(comm -13 "$work/differ" "$work/allowed")

echo "skills $(git -C "$skills" rev-parse --short "$ref") vs $rev:packages/eval"
echo "files: $(wc -l <"$work/skills" | tr -d ' ') skills, $(wc -l <"$work/eval" | tr -d ' ') eval"
echo "differ: $(wc -l <"$work/differ" | tr -d ' '), allowed: $(wc -l <"$work/allowed" | tr -d ' ')"
status=0
if [ -n "$unlisted" ]; then
  echo "UNLISTED DIFFERENCES:"
  echo "$unlisted"
  status=1
fi
if [ -n "$stale" ]; then
  echo "ALLOWED BUT NOT DIFFERENT:"
  echo "$stale"
  status=1
fi
[ "$status" -eq 0 ] && echo "SAME except the allowed list"
exit "$status"
