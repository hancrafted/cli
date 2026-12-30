#!/bin/sh
. "$(dirname "$0")/report.sh"
scope='of changed files'
limits=
previous=
for argument in "$@"; do
  case "$previous" in
    --base) scope="since $argument" ;;
    --min-score) limits="$limits, minimum score $argument" ;;
    --time-budget) limits="$limits, at most $argument" ;;
  esac
  if [ "$argument" = --all ]; then scope='of every file'; fi
  previous=$argument
done
record "fallow $1 $scope$limits"
echo 'the report of fallow'
if [ -e exit-code-of-fallow.txt ]; then exit "$(cat exit-code-of-fallow.txt)"; fi
