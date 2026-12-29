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
  for file in "$home/local/calibration.md" "$home/local/grilling-format.md"; do
    [ -f "$file" ] || continue
    echo "Local: $file"
    [ "${file##*/}" != calibration.md ] || report_changed_questions "$file"
    found=1
  done
  [ "$found" -eq 1 ] || echo "Local: none"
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
  elif [ ! -d "$home/local" ] && [ -d "$old_home/local" ]; then
    report move-local "Run User setup: mv $old_home/local $home/local"
  elif [ ! -d "$home/local" ]; then
    report user-setup "Run User setup: create $home/local/"
  else
    report ready "Read $home/AGENTS.md and each Local file below, then start the Session"
    report_local_files
  fi
fi
