#!/bin/sh
set -eu

markdown='node packages/cli/src/main.ts markdown check'

$markdown --each packages/eval/skills
$markdown --root skills/principles --config skills/principles/markdown-harness.config.yaml
for skill in skills/*/SKILL.md; do
  $markdown --root "$(dirname "$skill")" --config skills/markdown-harness.config.yaml
done
$markdown --root skills/to-review --config skills/to-review/markdown-harness.config.yaml
