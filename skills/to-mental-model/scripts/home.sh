#!/usr/bin/env bash
set -eu

skill=$(cd "$(dirname "$0")/.." && pwd)
version=$(sed -n "s/^[[:space:]]*version:[[:space:]]*['\"]\{0,1\}\([^'\"[:space:]]*\).*$/\1/p" "$skill/SKILL.md" | head -n 1)
[ -n "$version" ] || { echo "$skill/SKILL.md has no metadata.version" >&2; exit 1; }

root=$(git rev-parse --show-toplevel 2>/dev/null) || { echo "Not in a git repository: there is no place for a profile" >&2; exit 1; }
main=$(git worktree list --porcelain | sed -n '1s/^worktree //p')
[ "$(git -C "$main" rev-parse --is-inside-work-tree 2>/dev/null)" = true ] || main=$root

home=docs/agents/skill-home/to-mental-model
contract=$root/$home/AGENTS.md
saved_local=$main/$home/local
today=$(date +%Y-%m-%d)

if [ ! -f "$contract" ]; then
  mkdir -p "$root/$home"
  sed -e "s/<version>/$version/" -e "s/^  at: <YYYY-MM-DD>$/  at: $today/" "$skill/assets/AGENTS.md" >"$contract"
  echo "Wrote: $contract"
elif ! grep -qxF "  by: to-mental-model@$version" "$contract"; then
  updated=$(sed -e "s/^  by: to-mental-model@.*$/  by: to-mental-model@$version/" -e "s/^  at: .*$/  at: $today/" "$contract")
  printf '%s\n' "$updated" >"$contract"
  echo "Wrote: $contract"
fi

mkdir -p "$saved_local"
if [ ! -f "$saved_local/.gitignore" ]; then
  echo '*' >"$saved_local/.gitignore"
  echo "Wrote: $saved_local/.gitignore"
fi

if [ -f "$saved_local/profile.md" ]; then
  echo "Profile: $saved_local/profile.md"
else
  echo "Profile: $saved_local/profile.md (none yet)"
fi
