#!/bin/sh
. "$(dirname "$0")/report.sh"
judged="ADRs of changed files: $(files_that_changed_since HEAD)"
console=', without --output console'
others=
while [ $# -gt 0 ]; do
  case "$1 $2" in
    '--base '*)
      judged='every ADR'
      if git rev-parse --verify --quiet "$2" > /dev/null; then
        judged="ADRs of files since $2: $(files_that_changed_since "$2")"
      fi
      shift
      ;;
    '--output console')
      console=
      shift
      ;;
    *) others="$others $1" ;;
  esac
  shift
done
record "archgate$others, $judged$console"
fail_when_a_file_breaks archgate
