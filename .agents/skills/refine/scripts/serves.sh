#!/usr/bin/env bash
set -eu

[ $# -eq 3 ] || { echo "Usage: bash scripts/serves.sh <TEMPLATE-MAP.md> <workflow> <ticket-type>" >&2; exit 2; }
map=$1
workflow=$2
ticket_type=$3
[ -f "$map" ] || { echo "No Template map at $map" >&2; exit 2; }

serving_types() {
  awk -v workflow="$1" '
    /^## / { in_types = ($0 ~ /^## Ticket types[[:space:]]*$/); type = ""; next }
    in_types && /^### / { type = substr($0, 5); sub(/[[:space:]]+$/, "", type); next }
    in_types && type != "" && /^- \*\*Serves:\*\*/ {
      line = $0
      sub(/^- \*\*Serves:\*\*[[:space:]]*/, "", line)
      count = split(line, served, ",")
      for (i = 1; i <= count; i++) {
        name = served[i]
        gsub(/^[[:space:]]+|[[:space:]]+$|\.$/, "", name)
        if (name == workflow) print type
      }
    }
  ' "$map"
}

types=$(serving_types "$workflow")
if printf '%s\n' "$types" | grep -Fxq -- "$ticket_type"; then
  echo "$ticket_type serves $workflow"
  exit 0
fi
listed=$(printf '%s\n' "$types" | sed '/^$/d' | paste -sd ',' - | sed 's/,/, /g')
echo "$ticket_type does not serve $workflow; ticket types that do: ${listed:-none}"
exit 1
