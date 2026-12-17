#!/usr/bin/env bash
AUDIT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$AUDIT_DIR/.." || exit 9
. "$AUDIT_DIR/lib/plant.sh"
PLANT_FORMAT=plain
OUT=.audit/u6aa-planted-reds.tsv
printf 'rule\tplant\tcheck\tclean_exit\tplanted_exit\tresult\n' > "$OUT"

INIT="npx vitest run --project init packages/init/src/integrations/greenfield-run.test.ts"
SKILLS="npx vitest run --project init packages/init/src/integrations/skills.test.ts"
UPDATE="npx vitest run --project init packages/init/src/update/husky-blocks.test.ts"
VERIFY="npx vitest run --project verify packages/verify/src/schedule/lint-staged-requirement.test.ts"
H=packages/init/src/integrations/husky.pure.ts
L=packages/init/src/integrations/lint-staged.pure.ts
K=packages/init/src/integrations/knip.pure.ts
V=packages/verify/src

R1="U6aa init writes .lintstagedrc.json only when oxlint or oxfmt gives lint-staged a task"
R2="U6aa init installs lint-staged only when oxlint or oxfmt gives it a task"
R3="U6aa without verify, pre-commit gets the lint-staged block only when oxlint or oxfmt gives it a task"
R4="U6aa knip expects lint-staged only when husky ships it"
R5="U6aa verify skips lint-staged when it is installed with no configuration, and names why"
R6="U6aa update deletes the empty .lintstagedrc.json an older binary shipped"
R7="U6aa the skills drive block stays in pre-commit when the hook has no checks block"
R8="U6aa the lint-staged config of oxlint and oxfmt adopters is unchanged"
R9="U6aa verify finds a lint-staged config wherever lint-staged 17.7 searches: nested folders git lists, and package.yaml"

plantswap "$R1" "init always writes .lintstagedrc.json" "$INIT" "$H" "stagedConfig === undefined
        ? []
        : [{ kind: 'writeFile', path: '.lintstagedrc.json', contents: stagedConfig, overwrite: true }];" "[{ kind: 'writeFile', path: '.lintstagedrc.json', contents: stagedConfig ?? '{}\n', overwrite: true }];"
plantswap "$R2" "init always installs lint-staged" "$INIT" "$H" "...(stagedConfig === undefined ? [] : ['lint-staged'])" "'lint-staged'"
plantswap "$R3" "the no-verify pre-commit always gets the lint-staged block" "$INIT" "$H" "return lintStagedConfig(input) === undefined ? undefined : without;" "return without;"
plantswap "$R4" "knip always expects lint-staged with husky" "$INIT" "$K" "has(input, 'husky') && lintStagedConfig(input) !== undefined" "has(input, 'husky')"
plantswap "$R5" "verify ignores the config requirement" "$VERIFY" "$V/facts/capabilities.impure.ts" "return installed && (requirement.config === undefined || (await lintStagedConfigured(ports, root)));" "return installed;"
plantswap "$R5" "verify ignores the package.json lint-staged key" "$VERIFY" "$V/facts/lint-staged-config.pure.ts" "return isRecord(manifest) && Boolean(manifest['lint-staged']);" "return false;"
plantswap "$R5" "verify knows only .lintstagedrc names" "$VERIFY" "$V/facts/lint-staged-config.pure.ts" "  'lint-staged.config.mjs',
" ""
plantswap "$R5" "the skip names only a missing install" "$VERIFY" "$V/schedule/step-report.pure.ts" "if ('bin' in requirement && requirement.config !== undefined) {" "if (false) {"
plantswap "$R5" "a config only the checkout has reads as a lost tool" "$VERIFY" "$V/schedule/run-plan.impure.ts" "const bin = { bin: requires.bin };" "const bin = requires;"
plantswap "$R6" "update leaves a retired file it owns" "$UPDATE" "packages/init/src/update/decide.pure.ts" "return decideTool(observed, DELETE);" "return LEAVE;"
plantswap "$R7" "a hook with no checks block drops the drive block" "$SKILLS" "$H" "  const command = hookCommand(hook, input);
" "  const command = hookCommand(hook, input);
  if (command === undefined) return [];
"
plantswap "$R8" "the oxlint and oxfmt config changes its layout" "$INIT" "$L" ".join(',\n')" ".join(', ')"
plantswap "$R9" "verify ignores nested configs" "$VERIFY" "$V/facts/capabilities.impure.ts" "new Set([...(await gitListedConfigs(ports, root)), ...nearestConfigs(ports, root)])" "new Set(nearestConfigs(ports, root))"
plantswap "$R9" "verify ignores package.yaml" "$VERIFY" "$V/facts/lint-staged-config.pure.ts" "if (PACKAGE_YAML.includes(name)) return YAML_TOP_LEVEL_LINT_STAGED_KEY.test(text);" "if (PACKAGE_YAML.includes(name)) return false;"
plantswap "$R9" "verify reads a package.yaml dependency entry as a config" "$VERIFY" "$V/facts/lint-staged-config.pure.ts" "/^(?:lint-staged|" "/(?:lint-staged|"
plantswap "$R9" "verify counts configs git ignores" "$VERIFY" "$V/facts/lint-staged-config.pure.ts" "  '--exclude-standard',
" ""
R10="U6aa verify counts a config candidate only when lint-staged can read it, and also finds configs only the upward folder walk sees"
plantswap "$R10" "an unreadable candidate counts as a config" "$VERIFY" "$V/facts/lint-staged-config.pure.ts" "  if (text === undefined) return false;
" ""
plantswap "$R10" "the upward folder walk returns nothing" "$VERIFY" "$V/facts/capabilities.impure.ts" "    if (found.length > 0 || dirname(folder) === folder) return found;" "    if (found.length > 0 || dirname(folder) === folder) return [];"
