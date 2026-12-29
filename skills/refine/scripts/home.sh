#!/usr/bin/env bash
set -eu

usage="Usage: bash scripts/home.sh [--migrate]  (run from the repo root)"
migrate_mode=0
case "$#:${1:-}" in
  0:) ;;
  1:--migrate) migrate_mode=1 ;;
  *) echo "$usage" >&2; exit 2 ;;
esac
skill_file=$(dirname "$0")/../SKILL.md
version=$(sed -n "s/^[[:space:]]*version:[[:space:]]*['\"]\{0,1\}\([^'\"[:space:]]*\).*$/\1/p" "$skill_file" | head -n 1)
[ -n "$version" ] || { echo "$skill_file has no metadata.version" >&2; exit 1; }
home=docs/agents/skill-home/refine
old_home=docs/refine

main_checkout_of_linked_worktree() {
  git_dir=$(git rev-parse --git-dir 2>/dev/null) || return 0
  common_dir=$(git rev-parse --git-common-dir 2>/dev/null) || return 0
  [ "$git_dir" != "$common_dir" ] || return 0
  [ -z "$(git rev-parse --show-prefix)" ] || return 0
  main=$(git worktree list --porcelain | sed -n '1s/^worktree //p')
  [ "$(git -C "$main" rev-parse --is-inside-work-tree 2>/dev/null)" = true ] || return 0
  [ -d "$main/$home" ] || [ ! -f "$main/$old_home/README.md" ] || return 0
  echo "$main"
}

main_checkout=$(main_checkout_of_linked_worktree)
own_local=$home/local
saved_local=${main_checkout:+$main_checkout/}$home/local

note=

report() {
  echo "State: $1"
  echo "Next: ${note:+Open your reply to the Refiner with the Note line below, verbatim. Then: }$2"
  [ -z "$note" ] || echo "Note: $note"
}

report_changed_questions() {
  skill=$(dirname "$0")/..
  bash "$skill/scripts/profile.sh" changed "$skill/references/mental-model.md" "$1" |
    sed -e 's/^C/Ask again: C/' -e 's/^Profile: current$/Ask again: none, unless its stale_after has passed/'
}

report_local_files() {
  found=0
  for name in calibration.md grilling-format.md; do
    file=$own_local/$name
    [ -f "$file" ] || file=$saved_local/$name
    [ -f "$file" ] || continue
    echo "Local: $file"
    [ "$name" != calibration.md ] || report_changed_questions "$file"
    found=1
  done
  [ "$found" -eq 1 ] || echo "Local: none"
}

report_save_folder() {
  [ -n "$main_checkout" ] || return 0
  echo "Save to: $saved_local/"
  [ ! -f "$own_local/calibration.md" ] ||
    echo "Hidden: $own_local/calibration.md in this worktree hides a profile saved there; tell the Refiner before you save one"
}

recorded_version() {
  sed -n "s/^[[:space:]]*by:[[:space:]]*['\"]\{0,1\}refine@\([^'\"[:space:]]*\).*$/\1/p" "$1" | head -n 1
}

has_roles_key() {
  [ -f "$1" ] && grep -q '^roles:' "$1"
}

if [ -d "$home" ] && [ -f "$old_home/README.md" ]; then
  report conflict "Both $old_home/ and $home/ exist: ask the Maintainer which holds the current values, merge them by hand, then rerun /refine migrate"
  exit 1
elif [ ! -f "$home/AGENTS.md" ]; then
  if [ -f "$old_home/README.md" ]; then
    report move "Stop: $old_home/ is an older home; ask the Maintainer to run /refine migrate, and write nothing"
  else
    report setup "Run Project setup; the Maintainer does this"
  fi
elif has_roles_key "$home/workflow.yml"; then
  report migrate "Stop: $home/workflow.yml still has roles:; ask the Maintainer to run /refine migrate, and write nothing"
else
  recorded=$(recorded_version "$home/AGENTS.md")
  [ "$recorded" = "$version" ] || note="the home is on refine@$recorded and this skill is refine@$version; the Maintainer runs /refine migrate to update it"
  if [ "$migrate_mode" -eq 1 ] && [ "$recorded" != "$version" ]; then
    note=
    report migrate "Run Home migration (references/setup.md): $home/AGENTS.md records refine@$recorded and this skill is refine@$version"
  elif [ ! -d "$own_local" ] && [ -d "$old_home/local" ]; then
    report move-local "Run User setup: mv $old_home/local $own_local"
  elif [ ! -d "$own_local" ] && [ ! -d "$saved_local" ] && [ -d "${main_checkout:-.}/$old_home/local" ]; then
    report user-setup "Run User setup: mv \"$main_checkout/$old_home/local\" \"$saved_local\""
  elif [ ! -d "$own_local" ] && [ ! -d "$saved_local" ]; then
    report user-setup "Run User setup: create $saved_local/"
  else
    report ready "Read $home/AGENTS.md and each Local file below, then start the Session"
    report_local_files
    report_save_folder
  fi
fi
