#!/usr/bin/env bash
cd ~/Developer/cli/.claude/worktrees/agent-a4cc348adfb65761c || exit 9
export W="$PWD"
OUT=.audit/u3g-adr-planted-reds.tsv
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
  local failed; failed=$(printf '%s' "$log" | grep -o 'FAIL in [a-z, -]*' | head -1)
  printf '%s\t%s\t%s\t%s\t%s\t%s\n' "$rule" "$what" "$check" "$clean" "$planted" "$v${failed:+ ($failed)}" | tee -a "$OUT"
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
scratch() { mktemp -d "${TMPDIR:-/tmp}/u3g-plant-XXXXXX"; }
repro_own_adr_survives() {
  local t; t=$(scratch); cd "$t" || return 9
  hc adr sync >/dev/null || return 9
  printf -- '---\nid: HCODE-007\n---\nours\n' > .archgate/adrs/HCODE-007-ours.md
  hc adr sync >/dev/null
  test -f .archgate/adrs/HCODE-007-ours.md
}
repro_file_at_link_survives() {
  local t; t=$(scratch); cd "$t" || return 9
  hc adr sync >/dev/null || return 9
  rm .claude/rules/hadr-001-adr-content.md .claude/rules/hadr-002-adr-layout-and-frontmatter.md
  printf 'my notes\n' > .claude/rules/hadr-001-adr-content.md
  mkdir .claude/rules/hadr-002-adr-layout-and-frontmatter.md
  printf 'mine\n' > .claude/rules/hadr-002-adr-layout-and-frontmatter.md/keep
  hc adr sync > out.txt 2>&1 && return 1
  grep -q 'hadr-001-adr-content.md is a file or folder' out.txt || return 1
  test "$(cat .claude/rules/hadr-001-adr-content.md)" = 'my notes' &&
    test "$(cat .claude/rules/hadr-002-adr-layout-and-frontmatter.md/keep)" = 'mine'
}
repro_malformed_config_fails_check() {
  local t; t=$(scratch); cd "$t" || return 9
  git init -q && printf '{"name":"x","private":true}\n' > package.json && printf 'save-prefix=~\n' > .npmrc
  mkdir -p packages/a/src && printf '// prose about the helper\nexport const delayMs = 1;\n' > packages/a/src/thing.ts
  hc adr sync --pack hmod >/dev/null || return 9
  printf '%s' "$1" > harness.config.json
  PATH="$W/node_modules/.bin:$PATH" hc adr check > out.json 2>&1 && return 1
  grep -q 'harness.config.json: ' out.json
}
export -f hc scratch repro_own_adr_survives repro_file_at_link_survives repro_malformed_config_fails_check

ADRT='npx vitest run --project adr'; PACKT='npx vitest run --project archgate'; G='npm run -s gate'
SYNC='npm run -s adr:sync-check'
R1='repro_own_adr_survives'; R2='repro_file_at_link_survives'
R3="repro_malformed_config_fails_check '{\"sourceGlobs\":[\"packages/*/src/**/*.ts\"],}'"
R4="repro_malformed_config_fails_check '{\"sourceGlobs\":\"packages/*/src/**/*.ts\"}'"
A=packages/adr/src; PACKS=packages/adr/packs
FIX_T22=6f6a06b

T31='T3.1 sync retires only stems the packs shipped before'
RETIRE_ALL="swap $A/sync/retire.pure.ts 'return stem !== undefined && retired.has(stem);' 'return stem !== undefined && (retired.has(stem) || /^H(ADR|CODE|DEP|MOD|TEST)-/.test(stem));'"
plant "$T31" 'U3g: retire every unshipped stem in a pack domain again (adr tests)' "$ADRT" "$RETIRE_ALL"
plant "$T31" 'U3g: retire every unshipped stem in a pack domain again (scratch repro t1: HCODE-007-ours)' "$R1" "$RETIRE_ALL"
plant "$T31" 'U3g: retire every unshipped stem in a pack domain again (gate)' "$G" "$RETIRE_ALL"
plantswap "$T31" 'U3g: a shipped stem dropped from packs.json history' "$ADRT" $PACKS/packs.json '    "HCODE-005-naming",
' ''
plantswap "$T31" 'U3g: a shipped stem dropped from packs.json history (sync --check)' "$SYNC" $PACKS/packs.json '    "HCODE-005-naming",
' ''
plantswap "$T31" 'U3g: HCODE-006 listed in packs.json history' "$ADRT" $PACKS/packs.json '    "HCODE-005-naming",' '    "HCODE-005-naming",
    "HCODE-006-escalated-tech-debt",'
plantswap "$T31" 'U3g: retiredStems keeps every history stem, shipped ones too' "$ADRT" $A/catalog/adr-files.pure.ts 'return history.filter((stem) => !shipped.has(stem));' 'return [...history];'

T32='T3.2 sync never replaces a file or folder at a rules link path'
RELINK_OTHER="swap $A/sync/plan.pure.ts \"return state === 'ok' || state === 'other' ? [] :\" \"return state === 'ok' ? [] :\""
NO_REFUSAL="swap $A/command/adr-command.impure.ts \"  if (conflicts.length > 0) return reportConflicts(conflicts, args.check ? 'adr sync --check' : 'adr sync', io);\" ''"
plant "$T32" 'U3g: a file or folder at a link path is planned as a relink again (adr tests)' "$ADRT" "$RELINK_OTHER"
plant "$T32" 'U3g: sync applies the plan despite conflicts (adr tests)' "$ADRT" "$NO_REFUSAL"
plant "$T32" 'U3g: sync applies the plan despite conflicts (scratch repro t1: file and folder at link paths)' "$R2" "$NO_REFUSAL"
plant "$T32" 'U3g: the original bug, relink plus no refusal (scratch repro t1: file and folder at link paths)' "$R2" "$RELINK_OTHER && $NO_REFUSAL"
plant "$T32" 'U3g: the original bug, relink plus no refusal (gate)' "$G" "$RELINK_OTHER && $NO_REFUSAL"
plantswap "$T32" 'U3g: planSync reports no conflicts' "$ADRT" $A/sync/plan.pure.ts '    conflicts: conflicts(desired, observed),' '    conflicts: [],'

T24='T2.4 pack rules fail on a harness.config.json they cannot read'
SWALLOW="swap $PACKS/adrs/HCODE-005-naming.rules.ts 'throw new Error(\`\${CONFIG_FILE}: \${error instanceof Error ? error.message : String(error)}\`, { cause: error });' 'return {};'"
plant "$T24" 'U3g: HCODE-005 swallows a config that does not parse again (adr tests)' "$ADRT" "$SWALLOW"
plant "$T24" 'U3g: HCODE-005 swallows a config that does not parse again (gate)' "$G" "$SWALLOW"
plantswap "$T24" 'U3g: HTEST-002 falls back on a wrong-typed list again' "$ADRT" $PACKS/adrs/HTEST-002-test-shape.rules.ts 'throw new Error(`${CONFIG_FILE}: "${label}" must be a list of strings`);' 'return fallback;'
plantswap "$T24" 'U3g: HMOD-003 falls back on a bad packageGlob again' "$ADRT" $PACKS/adrs/HMOD-003-types-classifier.rules.ts 'throw new Error(`${CONFIG_FILE}: "packageGlob" must be a folder glob or a non-empty list of them`);' 'return DEFAULT_PACKAGE_GLOB;'
plantswap "$T24" 'U3g: HMOD-001 falls back on a bad packageGlob again (pack rule tests on the synced copy)' "hc adr sync >/dev/null && $PACKT" $PACKS/adrs/HMOD-001-source-layout.rules.ts 'throw new Error(`${CONFIG_FILE}: "packageGlob" must be a folder glob or a non-empty list of them`);' 'return DEFAULT_PACKAGE_GLOB;'
plantswap "$T24" 'U3g: HCODE-002 accepts a top-level JSON list again' "$ADRT" $PACKS/adrs/HCODE-002-no-suppression-directives.rules.ts "if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {" "if (typeof raw !== 'object' || raw === null) {"
plant "$T24" 'U3g: the pack rules from before the fix (scratch repro t2: invalid JSON, real archgate)' "$R3" "git checkout -q $FIX_T22 -- $PACKS/adrs"
plant "$T24" 'U3g: the pack rules from before the fix (scratch repro t2: sourceGlobs a string, real archgate)' "$R4" "git checkout -q $FIX_T22 -- $PACKS/adrs"
