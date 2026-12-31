#!/bin/sh
if [ "$1 $2" != 'run -s' ]; then
  echo "npm stand-in: expected run -s, got $*"
  exit 1
fi
name=$3
shift 3
command=$(sed -n "s/^ *\"$name\": \"\(.*\)\",*\$/\1/p" package.json)
if [ -z "$command" ]; then
  echo "npm stand-in: no script $name"
  exit 1
fi
exec $command "$@"
