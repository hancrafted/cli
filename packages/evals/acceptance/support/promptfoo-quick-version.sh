#!/bin/sh
[ "$1" = --version ] && exec sed -n 's/^  "version": "\(.*\)",$/\1/p' "$(dirname "$REAL_PROMPTFOO")/../promptfoo/package.json"
exec "$REAL_PROMPTFOO" "$@"
