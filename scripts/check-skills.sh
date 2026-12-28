#!/bin/sh
set -eu

markdown='node packages/cli/src/main.ts markdown check'

$markdown --each packages/eval/skills
$markdown --root skills/principles --config skills/principles/markdown-harness.config.yaml
$markdown --root skills/playbook --config skills/playbook/markdown-harness.config.yaml
for skill in skills/*/SKILL.md skills/playbook/*/SKILL.md; do
  $markdown --root "$(dirname "$skill")" --config skills/markdown-harness.config.yaml
done
$markdown --root skills/to-review --config skills/to-review/markdown-harness.config.yaml

status=0
fail() {
  echo "check:skills: $1" >&2
  status=1
}
for skill in skills/principles/*/SKILL.md skills/playbook/*/SKILL.md; do
  folder=$(dirname "$skill")
  for links in .agents/skills .claude/skills; do
    link=$links/$(basename "$folder")
    [ "$(readlink "$link")" = "../../$folder" ] || fail "$link is not a link to ../../$folder"
  done
done
for skill in skills/playbook/*/SKILL.md; do
  grep -q '^  internal: true$' "$skill" || fail "$skill has no \"internal: true\" under metadata"
done
exit $status
