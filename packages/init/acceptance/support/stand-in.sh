#!/bin/sh
tool=$(basename "$0")
printf '%s\n' "$tool $*" >> "$STAND_IN_LOG"
[ "$STAND_IN_DOES_NOTHING" = "$tool" ] && exit 0

case "$tool $*" in
  'npm install '*) node "$STAND_IN_NPM_INSTALL" "$@" ;;
  'npx husky') git config core.hooksPath .husky/_ ;;
  'npm run prepare') git config core.hooksPath "$(git rev-parse --show-prefix).husky/_" ;;
  'npx '*skills@*) mkdir -p .agents/skills/drive/scripts && echo 'export {};' > .agents/skills/drive/scripts/drive.ts ;;
  'gh label list '*) printf '%s' "$STAND_IN_LABELS" ;;
esac

if [ "$STAND_IN_LEAVES_FILES" = "$tool" ]; then
  mkdir -p node_modules/left
  echo 'left by npm' > node_modules/left/index.js
  echo '{ "changed": "by npm" }' > package-lock.json
fi
[ "$STAND_IN_LOCKS_GIT" = "$tool" ] && echo > "$(git rev-parse --git-dir)/index.lock"

if [ "$STAND_IN_INTERRUPTS" = "$tool" ]; then
  kill -"${STAND_IN_SIGNAL:-INT}" "$PPID"
  sleep 0.3
  exit 130
fi
[ "$STAND_IN_FAILS" != "$tool" ]
