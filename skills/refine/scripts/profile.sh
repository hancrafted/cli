#!/usr/bin/env bash
set -eu

usage() {
  echo "Usage: bash scripts/profile.sh record <mental-model.md> <version> | changed <mental-model.md> <local/calibration.md>" >&2
  exit 2
}

[ $# -ge 1 ] || usage
command=$1
[ -f "${2:-}" ] || { [ $# -ge 2 ] && echo "No mental model at $2" >&2; usage; }
model=$2

questions() {
  awk '
    /^[0-9]+\. \*\*C[0-9]+ [^*]+\*\*( \(optional\))?: / {
      head = $0
      sub(/^[0-9]+\. \*\*/, "", head)
      id = head
      sub(/ .*/, "", id)
      label = head
      sub(/^C[0-9]+ /, "", label)
      sub(/\*\*( \(optional\))?: .*/, "", label)
      text = head
      sub(/^[^*]*\*\*( \(optional\))?: /, "", text)
      print id "|" tolower(label) "|" text
    }
  ' "$model" | while IFS='|' read -r id label text; do
    slug=$(printf '%s' "$label" | tr ' ' '-')
    if command -v sha256sum >/dev/null 2>&1; then
      hash=$(printf '%s' "$text" | sha256sum | cut -c1-8)
    else
      hash=$(printf '%s' "$text" | shasum -a 256 | cut -c1-8)
    fi
    echo "$id $slug $hash"
  done
}

saved_hash() {
  awk -v slug="$1" '
    /^---[[:space:]]*$/ { fence++; next }
    fence == 1 && /^questions:/ { in_questions = 1; next }
    fence == 1 && in_questions && /^  [a-z0-9-]+: / {
      name = $1; sub(/:$/, "", name)
      if (name == slug) print $2
      next
    }
    fence == 1 { in_questions = 0 }
  ' "$profile"
}

has_questions() {
  awk '
    /^---[[:space:]]*$/ { fence++; next }
    fence == 1 && /^questions:/ { found = 1 }
    END { exit found ? 0 : 1 }
  ' "$profile"
}

has_answer() {
  awk -v slug="$1" '
    /^- \*\*C[0-9]+ [^*]+:\*\*/ {
      label = $0
      sub(/^- \*\*C[0-9]+ /, "", label)
      sub(/:\*\*.*/, "", label)
      label = tolower(label)
      gsub(/ /, "-", label)
      if (index(slug, label) == 1 || index(label, slug) == 1) found = 1
    }
    END { exit found ? 0 : 1 }
  ' "$profile"
}

case $command in
  record)
    [ $# -eq 3 ] || usage
    echo "refine: $3"
    echo "questions:"
    questions | while read -r id slug hash; do echo "  $slug: $hash"; done
    ;;
  changed)
    [ $# -eq 3 ] || usage
    profile=$3
    [ -f "$profile" ] || { echo "No profile at $profile" >&2; exit 2; }
    found=0
    versioned=1
    has_questions || versioned=0
    while read -r id slug hash; do
      if [ "$slug" != workflow ] && ! has_answer "$slug"; then
        echo "$id $slug: missing"
        found=1
        continue
      fi
      if [ "$versioned" -eq 0 ]; then
        if [ "$slug" != workflow ]; then
          echo "$id $slug: changed"
          found=1
        fi
        continue
      fi
      recorded=$(saved_hash "$slug")
      if [ -n "$recorded" ] && [ "$recorded" != "$hash" ]; then
        echo "$id $slug: changed"
        found=1
      fi
    done < <(questions)
    [ "$found" -eq 1 ] || echo "Profile: current"
    exit "$found"
    ;;
  *) usage ;;
esac
