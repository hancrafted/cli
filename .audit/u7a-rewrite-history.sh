#!/usr/bin/env bash
set -euo pipefail

PUBLIC_NAME='hancrafted'
PUBLIC_EMAIL='241280311+hancrafted@users.noreply.github.com'
KEEP_EMAILS_PATTERN='^(noreply@github\.com|[0-9]+\+dependabot\[bot\]@users\.noreply\.github\.com)$'
USAGE='usage: .audit/u7a-rewrite-history.sh <source repository> <branch> <output folder that does not exist yet>'

source_repository=${1:?$USAGE}
branch=${2:?$USAGE}
output=${3:?$USAGE}
[ ! -e "$output" ] || { echo "$output exists. $USAGE" >&2; exit 2; }
[ -n "${HOME:-}" ] && [ "$HOME" != "/" ] || { echo "HOME must be set to the home folder whose path leaves the history" >&2; exit 2; }
command -v git-filter-repo >/dev/null || { echo "git-filter-repo is not installed" >&2; exit 2; }

work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

git clone --quiet --no-local --single-branch --branch "$branch" "$source_repository" "$output"
cd "$output"

git log --format='%ae%n%ce' | sort -u | grep -v -E "$KEEP_EMAILS_PATTERN" > "$work/old-emails" || true
while IFS= read -r email; do
  printf '%s <%s> <%s>\n' "$PUBLIC_NAME" "$PUBLIC_EMAIL" "$email"
done < "$work/old-emails" > "$work/mailmap"
printf 'literal:%s==>~\n' "$HOME" > "$work/replacements"

git filter-repo --force \
  --mailmap "$work/mailmap" \
  --replace-text "$work/replacements" \
  --replace-message "$work/replacements" \
  --message-callback '
import re
drop = re.compile(rb"(?i)^\s*(co-authored-by:.*(claude|copilot)|(\xf0\x9f\xa4\x96\s*)?generated with \[?claude)")
kept = [line for line in message.split(b"\n") if not drop.match(line)]
return b"\n".join(kept).rstrip() + b"\n"
'

problems=0
check() {
  printf '%-60s %s\n' "$1" "$2"
  [ "$2" -eq 0 ] || problems=$((problems + 1))
}
check "identities other than $PUBLIC_NAME, GitHub and dependabot" "$(git log --format='%ae%n%ce' | sort -u | grep -v -E "$KEEP_EMAILS_PATTERN" | grep -v -c -x -F "$PUBLIC_EMAIL" || true)"
check "names other than $PUBLIC_NAME, GitHub and dependabot" "$(git log --format='%an%n%cn' | sort -u | grep -v -c -x -E "$PUBLIC_NAME|GitHub|dependabot\[bot\]" || true)"
check "Claude or Copilot co-author trailers" "$(git log --format=%B | grep -c -i -E '^\s*co-authored-by:.*(claude|copilot)' || true)"
check "Generated with Claude lines" "$(git log --format=%B | grep -c -i -E 'generated with \[?claude' || true)"
check "messages holding the home folder path" "$(git log --format=%B | grep -c -F "$HOME" || true)"
check "added lines holding the home folder path" "$(git log -p --no-color --format= | grep -c -F "$HOME" || true)"
old_in_content=0
while IFS= read -r email; do
  old_in_content=$((old_in_content + $(git log -p --no-color --format=%B | grep -c -i -F "$email" || true)))
done < <(grep -v -E '@(example\.com|[^.]+)$' "$work/old-emails")
check "old e-mail addresses at real domains in messages or files" "$old_in_content"

echo "rewritten: $output, branch $branch at $(git rev-parse HEAD), $(git rev-list --count HEAD) commits"
echo "commit map (old new): $output/.git/filter-repo/commit-map"
[ "$problems" -eq 0 ] || { echo "$problems check(s) found leftovers" >&2; exit 1; }
