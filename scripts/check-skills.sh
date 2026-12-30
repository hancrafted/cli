#!/bin/sh
set -eu

markdown='node packages/cli/src/main.ts markdown check'

$markdown --each packages/eval/skills
$markdown --root packages/issue/assets/triage --config skills/markdown-harness.config.yaml
$markdown --root packages/issue/assets/triage-evidence --config skills/markdown-harness.config.yaml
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
frontmatter() {
  awk 'NR > 1 && /^---$/ { exit } NR > 1' "$1"
}
hidden_in_codex() {
  [ -f "$1" ] && node --input-type=module -e "
    import { readFileSync } from 'node:fs';
    import { parse } from 'yaml';
    process.exit(parse(readFileSync(process.argv[1], 'utf8'))?.policy?.allow_implicit_invocation === false ? 0 : 1);
  " "$1" 2>/dev/null
}
for folder in skills/principles/*/ skills/playbook/*/; do
  folder=${folder%/}
  [ -f "$folder/SKILL.md" ] || fail "$folder has no SKILL.md"
  for links in .agents/skills .claude/skills; do
    link=$links/$(basename "$folder")
    [ "$(readlink "$link")" = "../../$folder" ] || fail "$link is not a link to ../../$folder"
  done
done
for link in .agents/skills/* .claude/skills/*; do
  [ -f "$link/SKILL.md" ] || fail "$link leads to no SKILL.md"
done
for id in $(sed -n 's/^# \(PRIN[0-9][0-9]*\)_.*/\1/p' skills/principles/*/SKILL.md | sort | uniq -d); do
  fail "two principles share the ID $id"
done
for skill in skills/playbook/*/SKILL.md; do
  frontmatter "$skill" | grep -q '^  internal: true$' || fail "$skill has no \"internal: true\" under metadata"
  if frontmatter "$skill" | grep -q '^disable-model-invocation: true$'; then
    hidden_in_codex "$(dirname "$skill")/agents/openai.yaml" ||
      fail "$skill is hidden from the model, but not in Codex: agents/openai.yaml has no \"allow_implicit_invocation: false\" under \"policy\""
  fi
  grep -q IRREVERSIBLE "$skill" || continue
  frontmatter "$skill" | grep -q '^disable-model-invocation: true$' ||
    fail "$skill has an IRREVERSIBLE step, but no \"disable-model-invocation: true\""
  grep -q '^## Human gates$' "$skill" || fail "$skill has an IRREVERSIBLE step, but no \"## Human gates\""
done
exit $status
