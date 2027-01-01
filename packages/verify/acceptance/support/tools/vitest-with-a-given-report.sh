#!/bin/sh
for word in "$@"; do
  case "$word" in
    --outputFile.json=*) report=${word#*=} ;;
  esac
done
if [ -n "$report" ] && [ -e report-of-vitest.json ]; then cp report-of-vitest.json "$report"; fi
