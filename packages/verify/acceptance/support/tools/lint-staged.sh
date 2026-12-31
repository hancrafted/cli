#!/bin/sh
. "$(dirname "$0")/report.sh"
record "lint-staged${*:+ $*}"
for file in $(git diff --cached --name-only --diff-filter=AM); do
  if grep -qx untidy "$file"; then
    echo tidy > "$file"
    git add "$file"
  fi
done
fail_when_a_file_breaks lint-staged
