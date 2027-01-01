#!/bin/sh
[ "$1" = --version ] && echo 0.99.0 && exit 0
exec "$REAL_PROMPTFOO" "$@"
