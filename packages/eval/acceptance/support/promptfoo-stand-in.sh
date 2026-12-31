#!/bin/sh
[ "$1" = --version ] && echo 0.128.0 && exit 0
[ -n "$STAND_IN_RESULT" ] && cp "$STAND_IN_RESULT" "$5"
exit "${STAND_IN_EXIT:-0}"
