#!/bin/sh
. "$(dirname "$0")/report.sh"
suite='fast tests'
scope=
no_tests=
report=
others=
missing_run=', without run'
missing_limit=', without --maxWorkers'
while [ $# -gt 0 ]; do
  case "$1" in
    run) missing_run= ;;
    --maxWorkers=[0-9]*) missing_limit= ;;
    --reporter=default | --reporter=json) ;;
    --outputFile.json=*) report=${1#*=} ;;
    --passWithNoTests) no_tests=', passes without a test' ;;
    --config)
      shift
      case "$1" in
        vitest.slow.config.ts) suite='slow tests' ;;
        vitest.build.config.ts) suite='build tests' ;;
        *) others="$others --config $1" ;;
      esac
      ;;
    --changed)
      case "$2" in
        '' | -*) scope=" of changed files: $(files_that_changed_since HEAD)" ;;
        *)
          scope=" since $2: $(files_that_changed_since "$2")"
          shift
          ;;
      esac
      ;;
    *) others="$others $1" ;;
  esac
  shift
done
record "$suite$scope$no_tests$others$missing_run$missing_limit"
if [ -n "$report" ]; then
  milliseconds=1
  if [ -e milliseconds-of-the-test.txt ]; then milliseconds=$(cat milliseconds-of-the-test.txt); fi
  printf '{"testResults":[{"name":"%s/src/sum.test.ts","assertionResults":[{"fullName":"adds numbers","duration":%s}]}]}' \
    "$(pwd -P)" "$milliseconds" > "$report"
fi
fail_when_a_file_breaks "$suite"
