#!/usr/bin/env bash
set -eu

[ $# -eq 1 ] || { echo "Usage: bash scripts/paths.sh <skill-home>" >&2; exit 2; }
home=$1
[ -f "$home/workflow.yml" ] || { echo "No workflow.yml in $home" >&2; exit 2; }

problems=0

while IFS='|' read -r line key value; do
  case "/$value/" in
    /overrides/*/../* | /overrides/../*) outside=1 ;;
    /overrides/?*) outside=0 ;;
    *) outside=1 ;;
  esac
  if [ "$outside" -eq 1 ]; then
    echo "Outside overrides/: $key: $value (workflow.yml:$line)"
    problems=1
  fi
  if [ ! -f "$home/$value" ]; then
    echo "Unresolved: $key: $value (workflow.yml:$line)"
    problems=1
  fi
done < <(awk '
  /^[[:space:]]*#/ { next }
  match($0, /^[[:space:]]*(override|grilling_format):[[:space:]]*/) {
    key = $0
    sub(/^[[:space:]]*/, "", key)
    sub(/:.*$/, "", key)
    value = substr($0, RLENGTH + 1)
    sub(/[[:space:]]+#.*$/, "", value)
    gsub(/^["\x27]|["\x27]$/, "", value)
    if (value == "" || value ~ /^[|>]/ || value ~ /[[:space:]]/) next
    print NR "|" key "|" value
  }
' "$home/workflow.yml")

while IFS= read -r hit; do
  [ -n "$hit" ] || continue
  echo "Skill path: ${hit#"$home"/}"
  problems=1
done < <(grep -rnoE '\.(claude|agents)/skills/' --exclude-dir=local "$home" | cut -d: -f1,2)

contract="$home/../../issue-tracker.md"
if [ -f "$contract" ]; then
  for entry in "Read an issue" "Update an issue"; do
    if ! grep -qE "^(#+ |[-*] \*\*)$entry" "$contract"; then
      echo "Missing Tracker contract entry: $entry (docs/agents/issue-tracker.md)"
      problems=1
    fi
  done
fi

[ "$problems" -eq 0 ] || exit 1
echo "Paths: ok"
