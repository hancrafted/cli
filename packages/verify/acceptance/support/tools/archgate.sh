#!/bin/sh
. "$(dirname "$0")/report.sh"
judged='ADRs of changed files'
previous=
for argument in "$@"; do
  base=
  case "$argument" in --base=*) base=${argument#--base=} ;; esac
  if [ "$previous" = --base ]; then base=$argument; fi
  if [ -n "$base" ] && ! git rev-parse --verify --quiet "$base" > /dev/null; then judged='every ADR'; fi
  previous=$argument
done
record "archgate $1, $judged"
fail_when_a_file_breaks archgate
