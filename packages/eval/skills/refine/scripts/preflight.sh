#!/usr/bin/env bash
set -eu

[ $# -eq 2 ] || { echo "Usage: bash scripts/preflight.sh <base> <session-slug>" >&2; exit 2; }
base=$1
slug=$2

case $slug in
  */* | *\\* | .* | '') echo "Usage: <session-slug> must be a plain name, got: $slug" >&2; exit 2 ;;
esac

root=$(git rev-parse --show-toplevel)
path="$root/.worktrees/refine-$slug"

git -C "$root" config core.longpaths true
git -C "$root" fetch --quiet origin "+refs/heads/$base:refs/remotes/origin/$base" >&2 || {
  echo "preflight: cannot fetch origin/$base" >&2
  exit 1
}

if [ -e "$path/.git" ]; then
  git -C "$path" checkout --quiet --detach --force "origin/$base" >&2
else
  git -C "$root" worktree add --quiet --detach "$path" "origin/$base" >&2
fi

echo "$path"
