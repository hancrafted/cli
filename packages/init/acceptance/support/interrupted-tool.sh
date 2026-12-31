#!/bin/sh
tool=$(basename "$0")
"$(dirname "$0")/stand-in/$tool" "$@"
status=$?
case "$tool $*" in
  "$INTERRUPTED_COMMAND"*)
    kill -"$INTERRUPTING_SIGNAL" "$PPID"
    sleep 0.3
    ;;
esac
exit $status
