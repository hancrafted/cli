#!/usr/bin/env bash
set -eu

[ $# -eq 1 ] || { echo "Usage: bash scripts/home.sh <refine-version>  (run from the repo root)" >&2; exit 2; }
version=$1
home=docs/agents/skill-home/refine
old_home=docs/refine

report() {
  echo "State: $1"
  echo "Next: $2"
}

recorded_version() {
  sed -n "s/^[[:space:]]*by:[[:space:]]*['\"]\{0,1\}refine@\([^'\"[:space:]]*\).*$/\1/p" "$1" | head -n 1
}

has_roles_key() {
  [ -f "$1" ] && grep -q '^roles:' "$1"
}

if [ -d "$home" ] && [ -f "$old_home/README.md" ]; then
  report conflict "Both $old_home/ and $home/ exist: ask the Maintainer which holds the current values, merge them by hand, then rerun"
  exit 1
elif [ ! -f "$home/AGENTS.md" ]; then
  if [ -f "$old_home/README.md" ]; then
    report move "Run Home migration: move $old_home/ to $home/ on the Maintainer's yes"
  else
    report setup "Run Project setup; the Maintainer does this"
  fi
elif has_roles_key "$home/workflow.yml"; then
  report migrate "Run Home migration: rename roles: to concerns: in $home/workflow.yml on the Maintainer's yes (keys and lists unchanged)"
elif [ "$(recorded_version "$home/AGENTS.md")" != "$version" ]; then
  report migrate "Run Home migration: bring $home/ to refine@$version on the Maintainer's yes"
elif [ ! -d "$home/local" ] && [ -d "$old_home/local" ]; then
  report move-local "Run User setup: mv $old_home/local $home/local"
elif [ ! -d "$home/local" ]; then
  report user-setup "Run User setup: create $home/local/"
else
  report ready "Read $home/AGENTS.md and start the Session"
fi
