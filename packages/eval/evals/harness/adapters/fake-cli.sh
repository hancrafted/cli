#!/usr/bin/env bash
# A stand-in agent CLI: it echoes the first line of the installed skill and of the fixture's NOTE.md,
# writes out/result.md and emits one tool call, in Claude's stream-json shape.
set -euo pipefail

prompt=""
while (($#)); do
  case $1 in
    -p) prompt=$2; shift ;;
  esac
  shift
done

if [[ -n ${FAKE_CLI_LOG:-} ]]; then
  printf '%s|%s\n' "$PWD" "${TRACEPARENT:-}" >>"$FAKE_CLI_LOG"
fi

skill_line=none
for skill in .claude/skills/*/SKILL.md; do
  if [[ -f $skill ]]; then skill_line=$(head -n1 "$skill"); fi
done
note_line=none
if [[ -f NOTE.md ]]; then note_line=$(head -n1 NOTE.md); fi

mkdir -p out
printf 'written by the fake cli\n' >out/result.md

reply="${FAKE_CLI_REPLY:-skill=$skill_line note=$note_line msg=$prompt}"
printf '{"type":"assistant","message":{"content":[{"type":"tool_use","id":"t1","name":"Write","input":{"file_path":"out/result.md"}}]}}\n'
printf '{"type":"result","subtype":"success","is_error":false,"result":"%s"}\n' "$reply"
exit "${FAKE_CLI_EXIT:-0}"
