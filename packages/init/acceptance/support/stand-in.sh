#!/bin/sh
tool=$(basename "$0")
printf '%s\n' "$tool $*" >> "$STAND_IN_LOG"

case "$tool $*" in
  'npm install '*) node "$STAND_IN_NPM_INSTALL" "$@" ;;
  'npx husky') git config core.hooksPath .husky/_ ;;
  'npm run prepare') git config core.hooksPath "$(git rev-parse --show-prefix).husky/_" ;;
  'npx '*skills@*) mkdir -p .agents/skills/drive/scripts && echo 'export {};' > .agents/skills/drive/scripts/drive.ts ;;
  'gh label list '*) printf '%s' "$STAND_IN_LABELS" ;;
esac

if [ "$STAND_IN_INTERRUPTS" = "$tool" ]; then
  kill -"${STAND_IN_SIGNAL:-INT}" "$PPID"
  sleep 0.3
  exit 130
fi
[ "$STAND_IN_FAILS" != "$tool" ]
