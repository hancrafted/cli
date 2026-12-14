#!/usr/bin/env bash
cd "$(dirname "$0")/.." || exit 9
export W="$PWD"
OUT=.audit/u3i-adr-planted-reds.tsv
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
scratch() { mktemp -d "${TMPDIR:-/tmp}/u3i-plant-XXXXXX"; }
repro_pnpm_repo_passes() {
  local t; t=$(scratch); cd "$t" || return 9
  git init -q
  mkdir -p packages/a packages/b
  printf '{"name":"root","private":true,"packageManager":"pnpm@10.0.0"}\n' > package.json
  printf '{"name":"@x/a","dependencies":{"@x/b":"workspace:*","left":"catalog:","right":"catalog:react"}}\n' > packages/a/package.json
  printf '{"name":"@x/b","dependencies":{"ok":"~1.0.0"}}\n' > packages/b/package.json
  printf 'packages:\n  - "packages/*"\ncatalog:\n  left: ~1.2.3\ncatalogs:\n  react:\n    right: 19.0.0\n' > pnpm-workspace.yaml
  printf 'save-prefix=~\n' > .npmrc
  hc adr sync >/dev/null || return 9
  PATH="$W/node_modules/.bin:$PATH" archgate check --adr HDEP-002 >/dev/null 2>&1
}
repro_pnpm_member_read() {
  local t; t=$(scratch); cd "$t" || return 9
  git init -q
  mkdir -p packages/a
  printf '{"name":"root","private":true}\n' > package.json
  printf '{"name":"@x/a","dependencies":{"bad":"^1.0.0"}}\n' > packages/a/package.json
  printf 'packages:\n  - "packages/*"\n' > pnpm-workspace.yaml
  printf 'save-prefix=~\n' > .npmrc
  hc adr sync >/dev/null || return 9
  ! PATH="$W/node_modules/.bin:$PATH" archgate check --adr HDEP-002 >/dev/null 2>&1
}
repro_dot_slash_package_glob() {
  local t; t=$(scratch); cd "$t" || return 9
  git init -q
  mkdir -p packages/a/src
  printf '{"name":"root","private":true}\n' > package.json
  printf 'save-prefix=~\n' > .npmrc
  printf 'export const a = 1;\n' > packages/a/src/thing.pure.ts
  printf '{"sourceGlobs":["./packages/*/src/**/*.ts"],"packageGlob":["./packages/*/src"]}\n' > harness.config.json
  hc adr sync --pack hmod >/dev/null || return 9
  ! PATH="$W/node_modules/.bin:$PATH" archgate check --adr HMOD-002 >/dev/null 2>&1
}
repro_dropped_pack_removed() {
  local t; t=$(scratch); cd "$t" || return 9
  git init -q
  hc adr sync --pack hmod >/dev/null || return 9
  hc adr sync >/dev/null || return 9
  test -e .archgate/adrs/HMOD-001-source-layout.md || return 9
  printf '{\n  "adrPacks": []\n}\n' > harness.config.json
  hc adr sync >/dev/null || return 9
  test ! -e .archgate/adrs/HMOD-001-source-layout.md && test ! -L .claude/rules/hmod-001-source-layout.md && hc adr sync --check >/dev/null
}
repro_regenerated_types_accepted() {
  local t; t=$(scratch); cd "$t" || return 9
  git init -q
  hc adr sync >/dev/null || return 9
  printf 'declare type Newer = 1;\n' >> .archgate/rules.d.ts
  hc adr sync --check >/dev/null
}
repro_sync_from_subfolder_refused() {
  local t; t=$(scratch); cd "$t" || return 9
  git init -q
  mkdir -p packages/foo && cd packages/foo || return 9
  hc adr sync >/dev/null 2>&1 && return 1
  test ! -e .archgate
}
repro_adr_help_exits_zero() { local t; t=$(scratch); cd "$t" || return 9; hc adr --help >/dev/null 2>&1; }
repro_check_without_archgate_folder() {
  local t; t=$(scratch); cd "$t" || return 9
  git init -q
  PATH="$W/node_modules/.bin:$PATH" hc adr check > out.txt 2>&1
  grep -q "hancrafted init" out.txt && ! grep -q "archgate init" out.txt
}
repro_pack_core_message() {
  local t; t=$(scratch); cd "$t" || return 9
  git init -q
  hc adr sync --pack core > out.txt 2>&1
  grep -q 'is a required ADR pack' out.txt
}
export -f hc scratch repro_pnpm_repo_passes repro_pnpm_member_read repro_dot_slash_package_glob repro_dropped_pack_removed repro_regenerated_types_accepted repro_sync_from_subfolder_refused repro_adr_help_exits_zero repro_check_without_archgate_folder repro_pack_core_message

ADRT='npx vitest run --project adr'; PACKT='hc adr sync >/dev/null && npx vitest run --project archgate'; G='npm run -s gate'
A=packages/adr/src; PACKS=packages/adr/packs
STANDIN="$PACKS/rule-context.testing.ts"
SYNCED="hc adr sync >/dev/null"
CTXT='npx vitest run --project adr src/catalog/rule-context.test.ts'
HELPERS='npx vitest run --project adr src/catalog/copied-helpers.test.ts'
SHIPPED='npx vitest run --project adr src/catalog/shipped-packs.test.ts'
CFGT='npx vitest run --project adr src/catalog/pack-rules-config.test.ts'

AQ2='AQ2 one RuleContext stand-in'
plantswap "$AQ2" 'U3i: the stand-in matches ** without the zero-segment form again' "$CTXT" $STANDIN "'**/': '(?:.*/)?'," "'**/': '.*/',"
plantswap "$AQ2" 'U3i: the stand-in lists files for a ./ pattern, which archgate does not in a git repository' "$CTXT" $STANDIN "if (pattern.startsWith('./')) return [];" "if (pattern.startsWith('./')) pattern = pattern.slice(2);"
plantswap "$AQ2" 'U3i: the stand-in reads a missing file as empty' "$CTXT" $STANDIN 'if (!Object.hasOwn(files, path)) throw new Error(`ENOENT: ${path}`);' 'if (!Object.hasOwn(files, path)) return "";'
plantswap "$AQ2" 'U3i: a rules test imports a stand-in of its own again' "$SHIPPED" $PACKS/adrs/HCODE-005-naming.rules.test.ts "from '../rule-context.testing'" "from '../rule-context-copy'"
plantswap "$AQ2" 'U3i: one rules file copies stringList with another body' "$HELPERS" $PACKS/adrs/HCODE-005-naming.rules.ts '  if (value === undefined) return fallback;' '  if (value === undefined) return [...fallback];'
plantswap "$AQ2" 'U3i: the stand-in gains an unused export (fallow)' 'npx fallow dead-code' $STANDIN 'export type Reported' 'export const unusedHelper = 1;
export type Reported'

AQ4='AQ4 the packs are under lint and fallow'
plantswap "$AQ4" 'U3i: an unused function in a rules file (lint)' 'npm run -s lint' $PACKS/adrs/HCODE-005-naming.rules.ts 'function abbreviatedUnit(' 'function unusedPlant(): number {
  return 1;
}

function abbreviatedUnit('
plantswap "$AQ4" 'U3i: a 40-line function in a rules file (lint)' 'npm run -s lint' $PACKS/adrs/HCODE-005-naming.rules.ts 'function abbreviatedUnit(' "function longPlant(a: number): number {
$(for i in $(seq 1 31); do printf '  a += %s;\n' "$i"; done)  return a;
}

export const keepPlant = longPlant;

function abbreviatedUnit("
plant "$AQ4" 'U3i: an unused file in the packs (fallow)' 'npx fallow dead-code' "printf 'export const lonely = 1;\n' > $PACKS/lonely.testing.ts"

AB4='AB4 packageGlob and ./'
plantswap "$AB4" 'U3i: HMOD-002 keeps the leading ./ of a packageGlob entry' "$ADRT" $PACKS/adrs/HMOD-002-file-classifiers-and-names.rules.ts 'const folder = withoutDotSlash(glob).replace' 'const folder = glob.replace'
plantswap "$AB4" 'U3i: HMOD-003 reads packageGlob with ** again' "$CFGT" $PACKS/adrs/HMOD-003-types-classifier.rules.ts 'const GLOB_SYNTAX_RE = /[*?{}[\]]/;' 'const GLOB_SYNTAX_RE = /(?!)/;'
plantswap "$AB4" 'U3i: HCODE-002 passes a ./ glob to archgate, which matches nothing in a git repository' "$PACKT" $PACKS/adrs/HCODE-002-no-suppression-directives.rules.ts 'ctx.glob(withoutDotSlash(glob))' 'ctx.glob(glob)'
plantswap "$AB4" 'U3i: HDEP-002 passes a ./ exemption glob to archgate' "$PACKT" $PACKS/adrs/HDEP-002-version-ranges.rules.ts 'ctx.glob(withoutDotSlash(String(glob)))' 'ctx.glob(String(glob))'
plantswap "$AB4" 'U3i: HMOD-002 passes a ./ sourceGlobs entry to archgate (scratch repro: ./packages/*/src in a git repository, real archgate)' 'repro_dot_slash_package_glob' $PACKS/adrs/HMOD-002-file-classifiers-and-names.rules.ts 'ctx.glob(withoutDotSlash(glob))' 'ctx.glob(glob)'
plantswap "$AB4" 'U3i: HMOD-002 keeps the ./ of a packageGlob entry (scratch repro: ./packages/*/src in a git repository, real archgate)' 'repro_dot_slash_package_glob' $PACKS/adrs/HMOD-002-file-classifiers-and-names.rules.ts 'const folder = withoutDotSlash(glob).replace' 'const folder = glob.replace'

AB5='AB5 HDEP-002'
H2=$PACKS/adrs/HDEP-002-version-ranges.rules.ts
plantswap "$AB5" 'U3i: workspace:* is a loose range again' "$PACKT" $H2 'const WORKSPACE_SPEC_RE = /^(?:\*|workspace:[*~^])$/;' 'const WORKSPACE_SPEC_RE = /^\*$/;'
plantswap "$AB5" 'U3i: workspace:* is a loose range again (scratch repro: pnpm repo, real archgate)' 'repro_pnpm_repo_passes' $H2 'const WORKSPACE_SPEC_RE = /^(?:\*|workspace:[*~^])$/;' 'const WORKSPACE_SPEC_RE = /^\*$/;'
plantswap "$AB5" 'U3i: a catalog: reference is a loose range again' "$PACKT" $H2 'if (ALLOWED_RANGE_RE.test(spec) || CATALOG_SPEC_RE.test(spec)) return true;' 'if (ALLOWED_RANGE_RE.test(spec)) return true;'
plantswap "$AB5" 'U3i: pnpm-workspace.yaml members are not read' "$PACKT" $H2 '[...stringItems(declared), ...stringItems(pnpm?.packages)]' '[...stringItems(declared)]'
plantswap "$AB5" 'U3i: pnpm-workspace.yaml members are not read (scratch repro: pnpm member with ^1.0.0, real archgate)' 'repro_pnpm_member_read' $H2 '[...stringItems(declared), ...stringItems(pnpm?.packages)]' '[...stringItems(declared)]'
plantswap "$AB5" 'U3i: the catalog entries are not checked' "$PACKT" $H2 'return [...catalogEntries(source), ...inner]' 'return [...inner]'
plantswap "$AB5" 'U3i: .npmrc is asked of yarn and bun repositories again' "$PACKT" $H2 'if (declared !== undefined) return NPMRC_MANAGERS.includes(declared);' 'if (declared !== undefined) return true;'

LOWS='Lows and friction'
plantswap "$LOWS" 'U3i: retire only what the selected packs no longer ship, undone (desire keeps every catalog ADR)' "$ADRT" $A/sync/desire.pure.ts 'retiredStems(catalog.manifest.history, adrs)' 'retiredStems(catalog.manifest.history, catalog.adrs)'
plantswap "$LOWS" 'U3i: retire only what the selected packs no longer ship, undone (scratch repro: hmod dropped, built tree)' 'repro_dropped_pack_removed' $A/sync/desire.pure.ts 'retiredStems(catalog.manifest.history, adrs)' 'retiredStems(catalog.manifest.history, catalog.adrs)'
plantswap "$LOWS" 'U3i: a seeded file is compared and rewritten again' "$ADRT" $A/sync/plan.pure.ts '    .filter(({ path }) => observed.texts[path] === undefined)
    .map(({ path, text }): Change => ({ kind: '"'"'write'"'"', path, text, why: '"'"'missing'"'"' }));' '    .map(({ path, text }): Change => ({ kind: '"'"'write'"'"', path, text, why: observed.texts[path] === undefined ? '"'"'missing'"'"' : '"'"'differs'"'"' }));'
plantswap "$LOWS" 'U3i: rules.d.ts moves back to the files sync compares (scratch repro: tampered copy, sync --check)' 'repro_regenerated_types_accepted' $PACKS/packs.json '  "supportingFiles": ["rule-context.testing.ts"],
  "seededFiles": ["rules.d.ts"]' '  "supportingFiles": ["rule-context.testing.ts", "rules.d.ts"],
  "seededFiles": []'
plantswap "$LOWS" 'U3i: sync runs from a subfolder again' "$ADRT" $A/command/adr-command.impure.ts "  if (place.kind === 'root') return false;" "  if (place.kind !== 'none') return false;"
plantswap "$LOWS" 'U3i: sync runs from a subfolder again (scratch repro: packages/foo, built tree)' 'repro_sync_from_subfolder_refused' $A/command/adr-command.impure.ts "  if (place.kind === 'root') return false;" "  if (place.kind !== 'none') return false;"
plantswap "$LOWS" 'U3i: adr --help is a usage error again' "$ADRT" $A/command/args.pure.ts "const HELP_FLAGS = ['--help', '-h'];" 'const HELP_FLAGS: string[] = [];'
plantswap "$LOWS" 'U3i: adr --help is a usage error again (scratch repro: exit code, built tree)' 'repro_adr_help_exits_zero' $A/command/args.pure.ts "const HELP_FLAGS = ['--help', '-h'];" 'const HELP_FLAGS: string[] = [];'
plantswap "$LOWS" 'U3i: adr check passes archgate init advice through again' "$ADRT" $A/check/archgate.impure.ts "if (ports.fs.kindOf(posix.join(cwd, '.archgate') as AbsolutePath, false) === undefined) {" 'if (false) {'
plantswap "$LOWS" 'U3i: adr check passes archgate init advice through again (scratch repro: no .archgate, built tree)' 'repro_check_without_archgate_folder' $A/check/archgate.impure.ts "if (ports.fs.kindOf(posix.join(cwd, '.archgate') as AbsolutePath, false) === undefined) {" 'if (false) {'
plantswap "$LOWS" 'U3i: --pack core is an unknown optional pack again' "$ADRT" $A/catalog/manifest.pure.ts '    ids: unique.filter((id) => !requiredIds.has(id)),
    required: unique.filter((id) => requiredIds.has(id)),' '    ids: unique,
    required: [],'
plantswap "$LOWS" 'U3i: --pack core is an unknown optional pack again (scratch repro: message, built tree)' 'repro_pack_core_message' $A/catalog/manifest.pure.ts '    ids: unique.filter((id) => !requiredIds.has(id)),
    required: unique.filter((id) => requiredIds.has(id)),' '    ids: unique,
    required: [],'

AQ3='AQ3 the HCODE-003 lexer (kept; archgate comment tokens are unreliable)'
L3=$PACKS/adrs/HCODE-003-comments.rules.ts
plantswap "$AQ3" 'U3i: a regex class holding slashes ends the regex' "$PACKT" $L3 "else if (ch === '/' && !inClass) return;" "else if (ch === '/') return;"
plantswap "$AQ3" 'U3i: the lexer reads // in JSX text as a comment' "$PACKT" $L3 '  else if (ch === '"'"'<'"'"') {
    const closing' '  else if (ch === '"'"'<'"'"' && false) {
    const closing'
plantswap "$AQ3" 'U3i: a template substitution does not return to the template' "$PACKT" $L3 "  } else if (ch === '\$' && s.src[s.i + 1] === '{') {
    s.stack.push(frame('code'));" "  } else if (ch === '\$' && s.src[s.i + 1] === '{') {
    s.stack.push(frame('code', false));"
