#!/bin/sh
echo 'written by another program' > "$ANOTHER_PROGRAM_WRITES"
exec "$(dirname "$0")/stand-in/npm" "$@"
