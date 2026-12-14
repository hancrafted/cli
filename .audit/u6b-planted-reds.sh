#!/usr/bin/env bash
AUDIT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$AUDIT_DIR/.." || exit 9
. "$AUDIT_DIR/lib/plant.sh"
PLANT_FORMAT=plain
OUT=.audit/u6b-planted-reds.tsv
[ -n "${APPEND:-}" ] || printf 'rule\tplant\tcheck\tclean_exit\tplanted_exit\tresult\n' > "$OUT"

revert() {
  git reset -q
  git checkout -q HEAD -- .
}

EACH=packages/markdown/src/packages/cli/lib/each
INIT=packages/init/src/integrations
REFINE_CONFIG=packages/eval/skills/refine/markdown-harness.config.yaml
EACH_CHECK="npx vitest run --project markdown packages/markdown/src/packages/cli/tests/each-config.test.ts"
SKILLS_CHECK="npx vitest run --project init $INIT/markdown-harness.test.ts -t fails"
INIT_CHECK="npx vitest run --project init $INIT/markdown-harness.test.ts"
SEED_CHECK="npx vitest run --project init $INIT/eval.test.ts"
ADOPTER_CHECK="node scripts/adopter-eval.ts dist/hancrafted"

R1="1 --each runs every governed folder as its own root and reports the worst exit"
plantswap "$R1" "a violating folder does not set exit 1" "$EACH_CHECK" "$EACH/each-response.pure.ts" "  return worst === CANNOT_REPORT ? CANNOT_REPORT : worst === CORPUS_IS_WRONG ? CORPUS_IS_WRONG : NOTHING_WRONG;" "  return NOTHING_WRONG;"
plantswap "$R1" "a folder runs against the parent root" "$EACH_CHECK" "$EACH/each-run.impure.ts" "[...rest, '--root', root, '--config', config]" "[...rest, '--config', config]"
plantswap "$R1" "a dot-folder is walked" "$EACH_CHECK" "$EACH/each-folders.impure.ts" "    .filter((name) => !name.startsWith('.'))
" ""

R2="2 a subfolder without a config is ungoverned, not failed"
plantswap "$R2" "a folder without a config is run as governed" "$EACH_CHECK" "$EACH/each-folders.impure.ts" "governed: children.filter(holdsConfig)," "governed: children,"

R3="3 --each refuses a root or config of its own"
retired "$R3" "--root is allowed beside --each" "each-argv.pure.ts no longer lists the flags: eachRefusal parses the rest with --root and --config appended, so the parser refuses a repeat; planted in u6b-fix-planted-reds.sh"

R4="4 init gives the example skill its own config and check:docs runs --each"
plantswap "$R4" "check:docs does not run --each" "$INIT_CHECK" "$INIT/markdown-harness.pure.ts" "  if (has(input, 'eval')) runs.push('hancrafted markdown check --each skills');
" ""
plantswap "$R4" "the example skill has no config" "$INIT_CHECK" "$INIT/eval-template.pure.ts" "  [\`skills/\${TEMPLATE_SKILL}/\${SKILL_MARKDOWN_CONFIG_PATH}\`]: SKILL_MARKDOWN_CONFIG,
" ""
plantswap "$R4" "the example description has no Use when" "$INIT_CHECK" "$INIT/eval-template.pure.ts" "Use when you want to see a skill" "Try it to see a skill"
plantswap "$R4" "the example body drops its Overview" "$INIT_CHECK" "$INIT/eval-template.pure.ts" "## Overview

Replies" "## Summary

Replies"
plantswap "$R4" "update replaces the seeded example files" "$SEED_CHECK" "$INIT/eval.pure.ts" "      contents,
      overwrite: false," "      contents,
      overwrite: true,"

R5="5 the skill's own config governs SKILL.md and references"
plantswap "$R5" "an unknown key is allowed" "$SKILLS_CHECK" "$REFINE_CONFIG" "      unknownKeys: forbidden
" ""
plantswap "$R5" "a description needs no Use when" "$SKILLS_CHECK" "$REFINE_CONFIG" '(?=[\s\S]*Use when)' ""
plantswap "$R5" "the name pattern is dropped" "$SKILLS_CHECK" "$REFINE_CONFIG" "          pattern: '^(?=.{1,64}\$)[a-z0-9]+(-[a-z0-9]+)*\$'
" ""
plantswap "$R5" "a heading outside the frame is allowed" "$SKILLS_CHECK" "$REFINE_CONFIG" "      undefinedHeadings: forbid
" ""
plantswap "$R5" "references may carry frontmatter" "$SKILLS_CHECK" "$REFINE_CONFIG" "      frontmatter: forbidden
" ""
plantswap "$R5" "the references rule names another folder" "$SKILLS_CHECK" "$REFINE_CONFIG" "folders: [references/]" "folders: [reference/]"

R6="6 the adopter check proves a copied refine is governed by its own config"
plantswap "$R6" "the copied refine config no longer selects SKILL.md for the body frame" "$ADOPTER_CHECK" "$REFINE_CONFIG" "    - ruleId: skill-body-frame
      fileNames: [SKILL.md]" "    - ruleId: skill-body-frame
      fileNames: [SKILLS.md]"
