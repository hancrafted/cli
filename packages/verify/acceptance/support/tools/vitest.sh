#!/bin/sh
. "$(dirname "$0")/report.sh"
suite='fast tests'
scope=
report=
previous=
for argument in "$@"; do
  if [ "$previous" = --changed ]; then case "$argument" in -*) ;; *) scope=" since $argument" ;; esac; fi
  case "$argument" in
    *vitest.slow.config.ts) suite='slow tests' ;;
    *vitest.build.config.ts) suite='build tests' ;;
    --changed) scope=' of changed files' ;;
    --changed=*) scope=" since ${argument#*=}" ;;
    --outputFile=* | --outputFile.json=*) report=${argument#*=} ;;
  esac
  previous=$argument
done
record "$suite$scope"
if [ -n "$report" ]; then
  milliseconds=1
  if [ -e milliseconds-of-the-test.txt ]; then milliseconds=$(cat milliseconds-of-the-test.txt); fi
  printf '{"testResults":[{"name":"%s/src/sum.test.ts","assertionResults":[{"fullName":"adds numbers","duration":%s}]}]}' \
    "$(pwd -P)" "$milliseconds" > "$report"
fi
fail_when_a_file_breaks "$suite"
