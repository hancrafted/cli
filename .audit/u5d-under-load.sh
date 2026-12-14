#!/bin/sh
loops=${LOAD_LOOPS:-32}
pids=
n=0
while [ "$n" -lt "$loops" ]; do
  yes >/dev/null &
  pids="$pids $!"
  n=$((n + 1))
done
trap 'kill $pids 2>/dev/null' EXIT INT TERM
"$@"
code=$?
kill $pids 2>/dev/null
exit "$code"
