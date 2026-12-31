#!/bin/sh
. "$(dirname "$0")/report.sh"
scope=' of changed files'
limits=
others=
while [ $# -gt 0 ]; do
  case "$1" in
    --all) scope=' of every file' ;;
    --base)
      shift
      scope=" since $1: $(files_that_changed_since "$1")"
      ;;
    --min-score)
      shift
      limits="$limits, minimum score $1"
      ;;
    --time-budget)
      shift
      limits="$limits, at most $1"
      ;;
    *) others="$others $1" ;;
  esac
  shift
done
record "fallow$others$scope$limits"
echo 'the report of fallow'
if [ -e exit-code-of-fallow.txt ]; then exit "$(cat exit-code-of-fallow.txt)"; fi
