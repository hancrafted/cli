#!/usr/bin/env bash
set -euo pipefail

ARGS="$*"
prompt=""
session=""
stream=no
while (($#)); do
  case $1 in
    -p) prompt=$2; shift ;;
    --session-id) session=$2; shift ;;
    stream-json) stream=yes ;;
  esac
  shift
done

if [[ -n ${FAKE_CLI_LOG:-} ]]; then
  printf '%s|%s|%s|%s\n' "$PWD" "$session" "${OTEL_RESOURCE_ATTRIBUTES:-}" "$ARGS" >>"$FAKE_CLI_LOG"
fi

if [[ -n ${FAKE_CLI_GIT_ENV_LOG:-} ]]; then
  { env | grep '^GIT_' || true; } >>"$FAKE_CLI_GIT_ENV_LOG"
fi

skill_line=none
for skill in .claude/skills/refine/SKILL.md .github/skills/refine/SKILL.md; do
  if [[ -f $skill ]]; then skill_line=$(head -n1 "$skill"); fi
done
fixture_line=none
home=docs/agents/skill-home/refine/local/calibration.md
if [[ -f $home ]]; then fixture_line=$(head -n1 "$home"); fi

mkdir -p out
printf 'written by the fake cli\n' >out/result.md

reply="${FAKE_CLI_REPLY:-skill=$skill_line fixture=$fixture_line msg=$prompt}"
if [[ $stream == yes ]]; then
  printf '{"type":"assistant","message":{"model":"fake-model","content":[{"type":"tool_use","id":"t1","name":"Agent","input":{"model":"haiku"}}]}}\n'
  printf '{"type":"result","subtype":"success","is_error":false,"result":"%s"}\n' "$reply"
else
  printf '%s\n' "$reply"
fi
exit "${FAKE_CLI_EXIT:-0}"
