#!/bin/sh
. "$(dirname "$0")/report.sh"
name=$(basename "$0")
narrowed=
for argument in "$@"; do
  case "$argument" in
    . | --check | --noEmit | --pretty* | --incremental | --type-aware) ;;
    *) narrowed="$narrowed $argument" ;;
  esac
done
record "$name$narrowed"
fail_when_a_file_breaks "$name"
