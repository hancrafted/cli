#!/usr/bin/env bash
set -eu

[ $# -eq 1 ] || { echo "Usage: bash scripts/invocable.sh <skill>" >&2; exit 2; }
skill=$1

root=$(git rev-parse --show-toplevel 2>/dev/null) || root=$(pwd)

for home in .agents/skills .claude/skills; do
  file="$root/$home/$skill/SKILL.md"
  [ -f "$file" ] || continue
  seen_open=0
  while IFS= read -r line || [ -n "$line" ]; do
    line=${line%$'\r'}
    if [ "$line" = "---" ]; then
      [ "$seen_open" = 1 ] && break
      seen_open=1
      continue
    fi
    [ "$seen_open" = 1 ] || break
    case $line in
      disable-model-invocation:*)
        value=${line#disable-model-invocation:}
        value=${value#"${value%%[![:space:]]*}"}
        value=${value%"${value##*[![:space:]]}"}
        case $value in
          true | '"true"' | "'true'")
            echo user-only
            exit 0
            ;;
        esac
        ;;
    esac
  done < "$file"
  echo invocable
  exit 0
done

echo missing
