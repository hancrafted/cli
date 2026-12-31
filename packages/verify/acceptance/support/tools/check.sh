#!/bin/sh
. "$(dirname "$0")/report.sh"
name=$(basename "$0")
record "$name${*:+ $*}"
if [ -e "report-of-$name.txt" ]; then cat "report-of-$name.txt"; fi
fail_when_a_file_breaks "$name"
