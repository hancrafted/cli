#!/usr/bin/env bash
cd "$(dirname "$0")/.." || exit 9
export W="$PWD"
OUT=.audit/u3i-fix-adr-planted-reds.tsv
[ -n "${APPEND:-}" ] || printf 'rule\tplant\tcheck\tclean_exit\tplanted_exit\tresult\n' > "$OUT"
revert() {
  git checkout -q HEAD -- packages .archgate .claude scripts
  git clean -qfd packages scripts .archgate .claude/rules >/dev/null
}
plant() {
  local rule="$1" what="$2" check="$3" doit="$4"
  [ -z "${ONLY_PLANT:-}" ] || [[ "$what" == *"$ONLY_PLANT"* ]] || return 0
  bash -c "$check" >/dev/null 2>&1; local clean=$?
  bash -c "$doit"
  local log; log=$(bash -c "$check" 2>&1); local planted=$?
  revert
  local v=RED; [ "$clean" -ne 0 ] && v=DIRTY-BASELINE; [ "$planted" -eq 0 ] && v=STAYED-GREEN
  printf '%s\t%s\t%s\t%s\t%s\t%s\n' "$rule" "$what" "$check" "$clean" "$planted" "$v" | tee -a "$OUT"
}
swap() {
  python3 -c '
import sys
path, old, new = sys.argv[1:4]
text = open(path).read()
if old not in text:
    sys.exit("plant target missing: " + old)
open(path, "w").write(text.replace(old, new, 1))
' "$1" "$2" "$3"
}
export -f swap
plantswap() { export PLANT_FILE="$4" PLANT_OLD="$5" PLANT_NEW="$6"; plant "$1" "$2" "$3" 'swap "$PLANT_FILE" "$PLANT_OLD" "$PLANT_NEW"'; }

hc() { node "$W/packages/cli/src/main.ts" "$@"; }
scratch() { mktemp -d "${TMPDIR:-/tmp}/u3i-fix-plant-XXXXXX"; }
archgate_bin() { PATH="$W/node_modules/.bin:$PATH" archgate "$@"; }
repro_pack_choice_kept() {
  local t; t=$(scratch); cd "$t" || return 9
  git init -q
  printf '{\n  "slots": "off"\n}\n' > harness.config.json
  hc adr sync --pack hmod >/dev/null || return 9
  hc adr sync --check >/dev/null || return 1
  hc adr sync >/dev/null || return 9
  test -f .archgate/adrs/HMOD-001-source-layout.md
}
repro_dropped_domain_removed() {
  local t; t=$(scratch); cd "$t" || return 9
  git init -q
  hc adr sync --pack hmod >/dev/null || return 9
  printf '{ "adrPacks": [] }\n' > harness.config.json
  hc adr sync >/dev/null || return 9
  ! grep -q harness-module .archgate/config.json && hc adr sync --check >/dev/null
}
repro_check_judges_every_file() {
  local t; t=$(scratch); cd "$t" || return 9
  git init -q
  mkdir src
  printf '{"adrPacks":["hmod"],"sourceGlobs":["src/**/*.ts"]}\n' > harness.config.json
  printf 'export const x = 1;\n' > src/thing.ts
  ln -s "$W/node_modules" node_modules
  printf 'node_modules\n' > .gitignore
  hc adr sync >/dev/null || return 9
  git add -A && git -c user.email=plant@example.com -c user.name=plant commit -qm base || return 9
  ! PATH="$W/node_modules/.bin:$PATH" hc adr check >/dev/null 2>&1
}
repro_sync_outside_project_refused() {
  local t; t=$(scratch); cd "$t" || return 9
  hc adr sync >/dev/null 2>&1
  local code=$?
  [ "$code" -eq 2 ] && [ -z "$(ls -A)" ]
}
repro_yarn_catalog_reported() {
  local t; t=$(scratch); cd "$t" || return 9
  git init -q
  printf '{"name":"root","private":true,"packageManager":"yarn@4.10.0","dependencies":{"left":"catalog:"}}\n' > package.json
  printf 'catalog:\n  left: ^1.2.3\n' > .yarnrc.yml
  hc adr sync >/dev/null || return 9
  archgate_bin check --adr HDEP-002 --base refs/hancrafted/no-base 2>/dev/null | grep -q "catalog.left uses '\^1.2.3'"
}
repro_hand_built_stand_in_fails_archgate() {
  cd "$W" && ! archgate_bin check --base refs/hancrafted/no-base >/dev/null 2>&1
}
export -f hc scratch archgate_bin repro_pack_choice_kept repro_dropped_domain_removed repro_check_judges_every_file repro_sync_outside_project_refused repro_yarn_catalog_reported repro_hand_built_stand_in_fails_archgate

A=packages/adr/src; PACKS=packages/adr/packs
ADRT='npx vitest run --project adr src/command/adr-command.test.ts'
SHIPPED='npx vitest run --project adr src/catalog/shipped-packs.test.ts'
INITT='npx vitest run --project init src/command/init-command.test.ts'
packt() { printf 'hc adr sync >/dev/null && npx vitest run --project archgate adrs/%s' "$1"; }
ARCHT='npx vitest run --project archgate'

F1='F1 adr sync --pack is recorded in adrPacks, and a dropped pack loses its domain'
plantswap "$F1" 'the pack choice is never recorded' "$ADRT" $A/sync/pack-choice.pure.ts '  if (unrecorded.length === 0) return undefined;' '  return undefined;'
plantswap "$F1" 'the pack choice is never recorded (scratch repro: --pack hmod, then --check and a bare sync)' 'repro_pack_choice_kept' $A/sync/pack-choice.pure.ts '  if (unrecorded.length === 0) return undefined;' '  return undefined;'
plantswap "$F1" 'the recorded choice is reported but not written' "$ADRT" $A/command/adr-command.impure.ts "  for (const { path, text } of records) applyChange(ports.fs, cwd, { kind: 'write', path, text, why: 'differs' });" ''
plantswap "$F1" 'an existing adrPacks value is appended to instead of replaced' "$ADRT" $A/sync/pack-choice.pure.ts '  if (ADR_PACKS_VALUE.test(text))' '  if (false)'
plantswap "$F1" 'sync --check passes an unrecorded --pack' "$ADRT" $A/command/adr-command.impure.ts '...changes.map(describeDrift), ...records.map(describeUnrecorded)' '...changes.map(describeDrift)'
plantswap "$F1" 'a dropped pack keeps its domain' "$ADRT" $A/sync/plan.pure.ts '.filter(([name]) => !dropped.has(name))' '.filter(() => true)'
plantswap "$F1" 'a dropped pack keeps its domain (scratch repro: adrPacks emptied)' 'repro_dropped_domain_removed' $A/sync/plan.pure.ts '.filter(([name]) => !dropped.has(name))' '.filter(() => true)'
plantswap "$F1" 'a dropped domain goes even while a project ADR carries its prefix' "$ADRT" $A/sync/plan.pure.ts ' && !carried.has(String(existing[name]))' ''
plantswap "$F1" 'a dropped domain is computed as none' "$ADRT" $A/sync/desire.pure.ts '.filter((name) => !Object.hasOwn(domains, name))' '.filter(() => false)'
plantswap "$F1" 'init seeds no adrPacks when no optional pack is chosen' "$INITT" packages/init/src/plan/build-plan.pure.ts '    adrPacks: packs,' '    ...(packs.length > 0 ? { adrPacks: packs } : {}),'

F3='F3 adr check judges every ADR over every file by default'
plantswap "$F3" 'adr check with no base lets archgate judge only changed files' "$ADRT" $A/check/archgate.impure.ts "['check', '--base', base ?? BASE_THAT_NEVER_RESOLVES]" "base === undefined ? ['check'] : ['check', '--base', base]"
plantswap "$F3" 'adr check with no base lets archgate judge only changed files (scratch repro: committed HMOD violation)' 'repro_check_judges_every_file' $A/check/archgate.impure.ts "['check', '--base', base ?? BASE_THAT_NEVER_RESOLVES]" "base === undefined ? ['check'] : ['check', '--base', base]"

F4='F4 adr sync refuses a folder that is no project'
plantswap "$F4" 'a folder with no marker counts as a project' "$ADRT" $A/command/adr-command.impure.ts "  if (place.kind === 'root') return false;" "  if (place.kind !== 'inside') return false;"
plantswap "$F4" 'a folder with no marker counts as a project (scratch repro: empty folder)' 'repro_sync_outside_project_refused' $A/command/adr-command.impure.ts "  if (place.kind === 'root') return false;" "  if (place.kind !== 'inside') return false;"
plantswap "$F4" 'harness.config.json no longer marks a project' "$ADRT" $A/sync/project-root.impure.ts "export const ROOT_MARKERS = ['.git', '.archgate', 'harness.config.json'] as const;" "export const ROOT_MARKERS = ['.git', '.archgate'] as const;"

R3='R3 every rules test builds its stand-in with fakeRuleContext (HADR-004 §5)'
H4=$PACKS/adrs/HADR-004-adr-rules-files.rules.ts
plantswap "$R3" 'the rule lets a hand cast through' "$(packt HADR-004-adr-rules-files.rules.test.ts)" $H4 '  const problem = HAND_BUILT_STAND_IN.test(source)' '  const problem = false'
plantswap "$R3" 'the rule lets a test without the shared import through' "$(packt HADR-004-adr-rules-files.rules.test.ts)" $H4 ': SHARED_STAND_IN.test(source)' ': true'
plantswap "$R3" 'the rule misses the satisfies form' "$(packt HADR-004-adr-rules-files.rules.test.ts)" $H4 '(?:as|satisfies)' '(?:as)'
plantswap "$R3" 'a hand-built stand-in returns to ARCH-005 (real archgate over the repo)' 'repro_hand_built_stand_in_fails_archgate' .archgate/adrs/ARCH-005-machine-wide-slot-pool.rules.test.ts "const seam = ruleSet.rules['slot-seam'];" "const seam = ruleSet.rules['slot-seam'];
export const extra = { report: {} } as unknown as RuleContext;"
plantswap "$R3" 'fakeRuleContext serves an empty program for every path' "$ARCHT adrs/ARCH-002-ports-in-kernel-adapters-in-host.rules.test.ts" .archgate/rule-context.testing.ts '    return known[path];' "    return { type: 'Program', sourceType: 'module', body: [] };"
plantswap "$R3" 'migrated ARCH-002 test: runtime code in kernel passes' "$ARCHT adrs/ARCH-002-ports-in-kernel-adapters-in-host.rules.test.ts" .archgate/adrs/ARCH-002-ports-in-kernel-adapters-in-host.rules.ts '          if (body.length === 0) continue;' '          continue;'
plantswap "$R3" 'migrated ARCH-003 test: a forbidden zone edge passes' "$ARCHT adrs/ARCH-003-workspace-package-graph.rules.test.ts" .archgate/adrs/ARCH-003-workspace-package-graph.rules.ts '    for (const target of forbiddenTargets(owner, graph)) {' '    for (const target of forbiddenTargets(owner, graph).slice(0, 0)) {'
plantswap "$R3" 'migrated ARCH-004 test: scripts/ is no longer searched' "$ARCHT adrs/ARCH-004-embedded-assets-through-the-generated-manifest.rules.test.ts" .archgate/adrs/ARCH-004-embedded-assets-through-the-generated-manifest.rules.ts ", 'scripts/**/*.ts']" ']'
plantswap "$R3" 'migrated ARCH-005 test: verify may import the pool' "$ARCHT adrs/ARCH-005-machine-wide-slot-pool.rules.test.ts" .archgate/adrs/ARCH-005-machine-wide-slot-pool.rules.ts '  /^packages\/slots\//,' '  /^packages\/slots\//,
  /^packages\/verify\//,'
plantswap "$R3" 'migrated HCODE-006 test: a missing todo passes' "$ARCHT adrs/HCODE-006-escalated-tech-debt.rules.test.ts" .archgate/adrs/HCODE-006-escalated-tech-debt.rules.ts '  if (todo !== undefined) return unitStates(todo);' '  return unitStates(todo ?? "");'

R4='R4 HDEP-002 reads yarn catalogs from .yarnrc.yml'
D2=$PACKS/adrs/HDEP-002-version-ranges.rules.ts
plantswap "$R4" '.yarnrc.yml is not read' "$(packt HDEP-002-version-ranges.rules.test.ts)" $D2 '        await reportYamlCatalog(ctx, YARNRC, await readYamlFile(ctx, YARNRC));' ''
plantswap "$R4" '.yarnrc.yml is not read (scratch repro: yarn caret catalog, real archgate)' 'repro_yarn_catalog_reported' $D2 '        await reportYamlCatalog(ctx, YARNRC, await readYamlFile(ctx, YARNRC));' ''
plantswap "$R4" 'a .yarnrc.yml that does not parse is skipped' "$(packt HDEP-002-version-ranges.rules.test.ts)" $D2 '  if (parsed === undefined || (await isExempt(ctx, path))) return;' '  if (parsed === undefined || parsed === null || (await isExempt(ctx, path))) return;'
