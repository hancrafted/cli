#!/bin/sh
for name in "$@"; do :; done
command=$(sed -n "s/^ *\"$name\": \"\(.*\)\",*\$/\1/p" package.json)
if [ -z "$command" ]; then
  echo "npm stand-in: no script $name"
  exit 1
fi
exec $command
