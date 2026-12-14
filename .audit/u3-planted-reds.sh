#!/usr/bin/env bash
cd "$(dirname "$0")/.." || exit 9
OUT=.audit/u3-planted-reds.tsv
[ -n "${APPEND:-}" ] || printf 'rule\tplant\tcheck\tclean_exit\tplanted_exit\tresult\n' > "$OUT"
revert() {
  git checkout -q -- packages package.json harness.config.json .archgate .claude .husky scripts vitest.config.ts vitest.slow.config.ts vitest.setup.ts .fallowrc.json .audit/hancrafted-monorepo.todo.md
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

TS='npx tsc -p tsconfig.json'; AG='npx archgate check'; FA='npx fallow architecture'; G='npm run -s gate'
ADRT='npx vitest run --project adr'; HOST='npx vitest run --project host'; CLI='npx vitest run --project cli'
SYNC='npm run -s adr:sync-check'; GEN='npm run -s gen:embedded:check'; SMOKE='npm run -s build:bin && npm run -s smoke:bin'
A=packages/adr/src; H=packages/host/src; TABLE=packages/cli/src/embedded.generated.ts
PACKS=packages/adr/packs; SYNCED=.archgate/adrs

retired() {
  [ -z "${ONLY_PLANT:-}" ] || [[ "$2" == *"$ONLY_PLANT"* ]] || return 0
  printf '%s\t%s\t-\t-\t-\tRETIRED: %s\n' "$1" "$2" "$3" | tee -a "$OUT"
}
plant '12 assets only through the generated manifest' 'import.meta.url in a domain package (adr)' "$AG" "printf 'export const plantedHere = import.meta.url;\n' >> $A/index.ts"
plant '12 assets only through the generated manifest' 'import.meta.dirname in a script' "$AG" "printf 'export const plantedHere = import.meta.dirname;\n' >> scripts/gen-embedded.ts"
plant '12 assets only through the generated manifest' 'import.meta.filename in the cli entry' "$AG" "printf 'export const plantedHere = import.meta.filename;\n' >> packages/cli/src/main.ts"
plant '12 assets only through the generated manifest' 'import.meta.url in a domain package (gate)' "$G" "printf 'export const plantedHere = import.meta.url;\n' >> $A/index.ts"
plant '12 assets only through the generated manifest' 'pack file added without regenerating' "$GEN" "printf 'x\n' > $PACKS/HCODE-007-x.md"
plant '12 assets only through the generated manifest' 'pack file deleted without regenerating' "$GEN" "rm $PACKS/adrs/HCODE-005-naming.md"
plant '12 assets only through the generated manifest' 'pack file added without regenerating (gate)' "$G" "printf 'x\n' > $PACKS/HCODE-007-x.md"
plantswap '12 assets only through the generated manifest' 'table lists a file that is gone' "$GEN" $TABLE "  'packages/adr/packs/rules.d.ts': asset" "  'packages/adr/packs/ghost.md': asset999,
  'packages/adr/packs/rules.d.ts': asset"

plant '20 binary reads no asset from the source tree' 'one entry dropped from the generated table' "$SMOKE" "sed -i '' \"/HADR-001-adr-content.md': asset0,/d\" $TABLE"
plant '20 binary reads no asset from the source tree' 'one entry dropped from the generated table (gate)' "$G" "sed -i '' \"/HADR-001-adr-content.md': asset0,/d\" $TABLE"
plantswap '20 binary reads no asset from the source tree' 'main.ts picks the tree adapter under bun too' "$SMOKE" packages/cli/src/main.ts 'if (process.versions.bun === undefined) return treeAssets(sourceTreeRoot());' 'return treeAssets(sourceTreeRoot());'
plantswap '20 binary reads no asset from the source tree' 'the smoke points at /usr/bin/true' "$SMOKE" scripts/binary-smoke.ts "process.argv[2] ?? 'dist/hancrafted'" "process.argv[2] ?? '/usr/bin/true'"
plantswap '20 binary reads no asset from the source tree' 'the table embeds other bytes under one id' "$SMOKE" $TABLE "packs/adrs/HADR-001-adr-content.md' with" "packs/adrs/HADR-002-adr-layout-and-frontmatter.md' with"

plant '23 synced ADR copies equal the pack' 'hand-edit one line of HCODE-003-comments.md' "$SYNC" "sed -i '' 's/^## Context\$/## Context (edited)/' $SYNCED/HCODE-003-comments.md"
plant '23 synced ADR copies equal the pack' 'hand-edit one line of HCODE-003-comments.md (gate)' "$G" "sed -i '' 's/^## Context\$/## Context (edited)/' $SYNCED/HCODE-003-comments.md"
plant '23 synced ADR copies equal the pack' 'a synced ADR deleted' "$SYNC" "rm $SYNCED/HCODE-005-naming.md"
plant '23 synced ADR copies equal the pack' 'a synced rules file edited' "$SYNC" "printf '\n' >> $SYNCED/HADR-001-adr-content.rules.ts"
retired '23 synced ADR copies equal the pack' 'rules.d.ts edited' 'rules.d.ts is a seeded file now (packs.json seededFiles): adr sync writes it once and never compares it again, so an edit to it is no drift; the guarantee that a seeded file is not compared is planted in u3i-adr-planted-reds.sh (a seeded file is compared and rewritten again) and u3i-fix-adr-planted-reds.sh'
plant '23 synced ADR copies equal the pack' 'a pack edited and not synced' "$SYNC" "sed -i '' 's/^## Context\$/## Context (pack edit)/' $PACKS/adrs/HCODE-003-comments.md"
plant '23 synced ADR copies equal the pack' 'a retired ADR file left in .archgate/adrs' "$SYNC" "printf 'old\n' > $SYNCED/GEN-001-adr.md"
plant '23 synced ADR copies equal the pack' 'a pack domain unregistered in .archgate/config.json' "$SYNC" "sed -i '' '/\"harness-code\": \"HCODE\",/d' .archgate/config.json"
plant '23 synced ADR copies equal the pack' 'a pack ADR link replaced by a copied body' "$SYNC" "rm .claude/rules/hcode-003-comments.md && cp $SYNCED/HCODE-003-comments.md .claude/rules/hcode-003-comments.md"
plant '23 synced ADR copies equal the pack' 'a pack ADR link removed' "$SYNC" "rm .claude/rules/hcode-003-comments.md"
plant '23 synced ADR copies equal the pack' 'the adr-sync step dropped from harness.config.json' "$CLI" "node -e \"const fs=require('fs');const h=JSON.parse(fs.readFileSync('harness.config.json'));h.extraVerifySteps=h.extraVerifySteps.filter((s)=>s.name!=='adr-sync');fs.writeFileSync('harness.config.json',JSON.stringify(h,null,2)+'\n')\""
plant '23 synced ADR copies equal the pack' 'the adr-sync step moved to the code lane' "$CLI" "sed -i '' '/\"adr:sync-check\"/,/\"phase\"/ s/\"lane\": \"docs\"/\"lane\": \"code\"/' harness.config.json"

retired 'retire policy' 'a retired stem is also shipped (packs.json)' 'packs.json has no retired list; the stems adr sync deletes are the history stems no selected pack ships (retiredStems), so a stem that is both shipped and recorded is never retired; planted below as '"'"'a shipped ADR is retired as well'"'"''
plantswap 'retire policy' 'planSync stops deleting retired files' "$ADRT" $A/sync/plan.pure.ts '...retired.map((file): Change => ({ kind: '"'"'delete'"'"', path: `${ADRS_TARGET}/${file}` })),' ''
retired 'retire policy' 'retire ignores the legacy list' 'the legacy list is gone: retiring is one rule, history minus shipped (retiredStems in adr-files.pure.ts), with the history carrying the GEN- stems'
plantswap 'retire policy' 'retire deletes a project-owned ADR' "$ADRT" $A/sync/retire.pure.ts 'return stem !== undefined && retired.has(stem);' 'return stem !== undefined;'
retired 'retire policy' 'retire deletes repo-only ADRs outside the reserved domains' 'the reserved-domain keep list is gone: only a stem in the history is retired, so a repo-only ADR is safe by construction; planted below as '"'"'retire deletes a project-owned ADR'"'"''
plantswap 'retire policy' 'the link of a retired ADR is not removed' "$ADRT" $A/sync/plan.pure.ts '...unlinks(desired, observed, retired),' ''
plantswap 'retire policy' 'a shipped ADR is retired as well (keep list empty)' "$ADRT" $A/catalog/adr-files.pure.ts 'return history.filter((stem) => !shipped.has(stem));' 'return history;'
retired 'retire policy' 'the manifest accepts a shipped ADR as project-owned' 'projectOwned is gone from packs.json; a repo-only ADR is simply absent from the history, so there is no owned list left to cross-check against the shipped ADRs'

plantswap '9 host Assets adapter matches the kernel port' 'rename Assets.text to readText in treeAssets only' "$TS" $H/lib/node-assets.impure.ts '    text(id) {' '    readText(id) {'
plantswap '9 host Assets adapter matches the kernel port' 'rename Assets.text to readText in embeddedAssets only' "$TS" $H/lib/embedded-assets.impure.ts '    text(id) {' '    readText(id) {'
plantswap '9 host Assets adapter matches the kernel port' 'rename Assets.text to readText in memoryAssets only' "$TS" $H/lib/memory-ports.impure.ts '    text(id: AssetId) {' '    readText(id: AssetId) {'
plantswap '9 host Assets adapter matches the kernel port' 'rename Assets.list in the kernel only' "$TS" packages/kernel/src/lib/ports.types.ts '  list(prefix: string): readonly AssetId[];' '  entries(prefix: string): readonly AssetId[];'
plantswap '9 host Assets adapter matches the kernel port' 'nodePorts returns no assets' "$TS" $H/lib/node-ports.impure.ts '    assets,
' ''
plantswap 'host Assets contract' 'treeAssets reads outside its root' "$HOST" $H/lib/node-assets.impure.ts 'if (!staysInside(id)) throw unknownAsset(id);' ''
plantswap 'host Assets contract' 'ids are listed unsorted' "$HOST" $H/lib/assets.pure.ts '.sort(byCodePoint)' ''
plantswap 'host Assets contract' 'memory links resolve a relative target against the process cwd' "$HOST" $H/lib/memory-fs.impure.ts "return target.startsWith('/') ? target : join(dirname(link), target);" 'return target;'

plant '3 package edge' 'adr imports host outside a test (fallow)' "$FA" "printf \"import { nodeIo } from '@hancrafted/host';\nexport const plantedIo = nodeIo;\n\" >> $A/index.ts"
plant '3 package edge' 'adr zone allows host (ARCH-003 rule)' "$AG" "node -e \"const fs=require('fs');const h=JSON.parse(fs.readFileSync('harness.config.json'));h.zoneGlobs.adr.allow.push('host');fs.writeFileSync('harness.config.json',JSON.stringify(h,null,2)+'\n')\""
plant '3 package edge' 'adr depends on host in dependencies (ARCH-003 rule)' "$AG" "node -e \"const fs=require('fs');const p=JSON.parse(fs.readFileSync('packages/adr/package.json'));p.dependencies['@hancrafted/host']='*';fs.writeFileSync('packages/adr/package.json',JSON.stringify(p,null,2)+'\n')\""
plant '17 every command is registered' 'adr dropped from the command table' "$TS" "sed -i '' \"/  adr: ({ ports }) =>/d\" packages/cli/src/lib/compose.impure.ts"
plant '8 pure file reads no clock' 'Date.now in plan.pure.ts (adr)' 'npx oxlint --type-aware' "printf 'export const plantedNow = () => Date.now();\n' >> $A/sync/plan.pure.ts"
plant '1 builtin import outside host' 'node:fs in an adr shell' 'npx oxlint --type-aware' "printf \"import { readFileSync } from 'node:fs';\nexport const plantedRead = readFileSync;\n\" >> $A/sync/observe.impure.ts"

plantswap 'adr sync behaviour' '--check exits 0 on drift' "$ADRT" $A/command/adr-command.impure.ts '  return 1;
}' '  return 0;
}'
plantswap 'adr sync behaviour' 'a link is never created' "$ADRT" $A/sync/apply.impure.ts 'return relink(fs, path, change.target);' 'return undefined;'
plantswap 'adr sync behaviour' 'the pack domains are never registered' "$ADRT" $A/sync/plan.pure.ts '...registration(desired, observed, retired),' ''
plantswap 'adr sync behaviour' 'an optional pack is always selected' "$ADRT" $A/catalog/manifest.pure.ts '!pack.optional || chosen.includes(pack.id)' 'true'
plantswap 'adr sync behaviour' 'adrPacks in harness.config.json is ignored' "$ADRT" $A/command/adr-command.impure.ts '[...config.packs, ...args.packs]' '[...args.packs]'
plantswap 'adr sync behaviour' 'a link to another ADR counts as ok' "$ADRT" $A/sync/observe.impure.ts 'linked !== undefined && linked === fs.realPath(absolute(cwd, `${posix.dirname(link.path)}/${link.target}`))' 'linked !== undefined'
plantswap 'adr sync behaviour' 'a hand edit is not seen' "$ADRT" $A/sync/plan.pure.ts 'if (current === text) return [];' 'if (current !== undefined) return [];'
plantswap 'adr check' '--base is not passed to archgate' "$ADRT" $A/check/archgate.impure.ts "['check', '--base', base ?? BASE_THAT_NEVER_RESOLVES]" "['check']"
plantswap 'adr check' 'a violation exits 3 instead of 1' "$ADRT" $A/check/archgate.impure.ts 'code === 1 ? 1 : 3' '3'
plantswap 'main entry' 'main.ts node branch reads an empty table' "$CLI" packages/cli/src/main.ts 'return treeAssets(sourceTreeRoot());' 'return embeddedAssets({});'

# ---- U3b: layout-aware pack ADRs, rule 6, commit plan --------------------------------------------
# Run only these: APPEND=1 ONLY_PLANT='U3b:' SCRATCH_ROOT=<empty folder> bash .audit/u3-planted-reds.sh
# The scratch plants need dist/hancrafted built from the committed packs (npm run -s build:bin).
SCRATCH_ROOT="${SCRATCH_ROOT:-$(mktemp -d)}"
BIN="$PWD/dist/hancrafted"; AGBIN="$PWD/node_modules/.bin/archgate"
VERIFYT='npx vitest run --project verify'; ARCHT='npx vitest run --project archgate'
K=packages/kernel/src; V=packages/verify/src; AGD=.archgate/adrs

default_target() {
  local dir="$1" write
  rm -rf "$dir"; mkdir -p "$dir"; git -C "$dir" init -q
  write() { mkdir -p "$dir/$(dirname "$1")"; printf '%s\n' "$2" > "$dir/$1"; }
  write harness.config.json '{ "baseBranch": "main", "sourceGlobs": ["src/**/*.ts"], "adrPacks": ["hmod"] }'
  write docs/source.md '# Source'
  write src/packages/billing/index.ts "export { total } from './lib/total.pure.ts';"
  write src/packages/billing/lib/total.pure.ts 'export const total = (a: number, b: number): number => a + Math.max(b, 0);'
  write src/packages/billing/lib/invoice.types.ts 'export interface Invoice { total: number }'
  write src/packages/billing/lib/store.impure.ts "import type { Invoice } from './invoice.types.ts';"$'\n''export const keep = (invoice: Invoice): Invoice => invoice;'
  (cd "$dir" && "$BIN" adr sync >/dev/null)
}

scratch() {
  local rule="$1" what="$2" adr="$3" doit="$4"
  [ -z "${ONLY_PLANT:-}" ] || [[ "$what" == *"$ONLY_PLANT"* ]] || return 0
  local dir="$SCRATCH_ROOT/target" clean planted log
  default_target "$dir"
  (cd "$dir" && "$AGBIN" check --adr "$adr" >/dev/null 2>&1); clean=$?
  (cd "$dir" && bash -c "$doit")
  log=$(cd "$dir" && "$AGBIN" check --adr "$adr" 2>&1); planted=$?
  local v=RED; [ "$clean" -ne 0 ] && v=DIRTY-BASELINE; [ "$planted" -eq 0 ] && v=STAYED-GREEN
  printf '%s\t%s\t%s\t%s\t%s\t%s\n' "$rule" "$what" "archgate check --adr $adr (default-layout target synced by dist/hancrafted)" "$clean" "$planted" "$v" | tee -a "$OUT"
  rm -rf "$dir"
}

R6='6 kernel is types only'
plant "$R6" 'U3b: a constant exported from a kernel types file' "$AG" "printf 'export const DEFAULT_CAPACITY = 7;\n' >> $K/lib/ports.types.ts"
plant "$R6" 'U3b: a function exported from kernel index.ts' "$AG" "printf 'export function plantedHere() { return 1; }\n' >> $K/index.ts"
plant "$R6" 'U3b: an executable statement in a kernel types file' "$AG" "printf 'console.log(1);\n' >> $K/lib/ports.types.ts"
plant "$R6" 'U3b: a new kernel file that is not .types.ts or index.ts' "$AG" "printf 'export function plantedHere() { return 1; }\n' > $K/clock.ts"
plant "$R6" 'U3b: a new kernel file that no fallow zone covers' "$FA" "printf 'export function plantedHere() { return 1; }\n' > $K/clock.ts"
plant "$R6" 'U3b: a runtime function in a kernel types file (gate)' "$G" "printf 'export function plantedHere() { return 1; }\n' >> $K/lib/ports.types.ts"
plantswap "$R6" 'U3b: kernel-types-only stops reading the erased program' "$ARCHT" $AGD/ARCH-002-ports-in-kernel-adapters-in-host.rules.ts 'if (body.length === 0) continue;' 'continue;'
plantswap "$R6" 'U3b: kernel-types-only accepts any file name' "$ARCHT" $AGD/ARCH-002-ports-in-kernel-adapters-in-host.rules.ts 'if (!KERNEL_FILE_RE.test(file)) {' 'if (false) {'

L='this repository layout (packages/<p>/src)'
plant "HMOD-001 $L" 'U3b: HMOD-001 a source file beside markdown Package folders' "$AG" "printf 'export const stray = 1;\n' > packages/markdown/src/packages/stray.ts"
plant "HMOD-001 $L" 'U3b: HMOD-001 a Package folder that is not kebab-case' "$AG" "mkdir -p packages/markdown/src/packages/Stray && printf 'export const stray = 1;\n' > packages/markdown/src/packages/Stray/index.ts"
plantswap "HMOD-001 $L" 'U3b: HMOD-001 verify dropped from packageGlob' "$AG" harness.config.json '    "packages/verify/src",
' ''
plant "HMOD-002 $L" 'U3b: HMOD-002 an unclassified file below the Package root' "$AG" "printf 'export const loose = 1;\n' > $V/plan/loose.ts"
plant "HMOD-002 $L" 'U3b: HMOD-002 a classified file at a Package root' "$AG" "printf 'export const loose = 1;\n' > $V/loose.pure.ts"
plant "HMOD-002 $L" 'U3b: HMOD-002 a mechanism folder' "$AG" "mkdir -p $V/utils && printf 'export const loose = 1;\n' > $V/utils/round.pure.ts"
plant "HMOD-003 $L" 'U3b: HMOD-003 an exported interface in a pure file' "$AG" "printf 'export interface Planted { a: 1 }\n' >> $V/plan/plans.pure.ts"
plant "HMOD-003 $L" 'U3b: HMOD-003 a runtime export in a types file' "$AG" "printf 'export const planted = 1;\n' >> $V/plan/plan.types.ts"
plant "HMOD-004 $L" 'U3b: HMOD-004 path.resolve in a pure file' "$AG" "printf \"import { resolve } from 'node:path';\nexport const plantedPath = resolve('x');\n\" >> $V/plan/plans.pure.ts"
plant "HMOD-004 $L" 'U3b: HMOD-004 path.resolve through a namespace in a pure file' "$AG" "printf \"import path from 'node:path';\nexport const plantedPath = path.resolve('x');\n\" >> $V/plan/plans.pure.ts"
plant "HCODE-004 $L" 'U3b: HCODE-004 a debt marker whose record is missing' "$AG" "printf '// debt: .audit/no-such-record.tsv\nexport const plantedDebt = 1;\n' >> $V/plan/plans.pure.ts"
plant "HCODE-004 $L" 'U3b: HCODE-004 a debt marker that points at a URL' "$AG" "printf '// debt: https://example.test/issues/1\nexport const plantedDebt = 1;\n' >> $V/plan/plans.pure.ts"

D='a default-layout target (src/packages/<p>)'
scratch "HMOD-001 $D" 'U3b: HMOD-001 a source file under src/ outside a Package' HMOD-001 "printf 'export const stray = 1;\n' > src/stray.ts"
scratch "HMOD-001 $D" 'U3b: HMOD-001 a source file directly in src/packages/' HMOD-001 "printf 'export const stray = 1;\n' > src/packages/stray.ts"
scratch "HMOD-001 $D" 'U3b: HMOD-001 a Package folder that is not kebab-case' HMOD-001 "mkdir -p src/packages/PriceEngine && printf 'export const stray = 1;\n' > src/packages/PriceEngine/index.ts"
scratch "HMOD-002 $D" 'U3b: HMOD-002 an unclassified file below the Package root' HMOD-002 "printf 'export const loose = 1;\n' > src/packages/billing/lib/round.ts"
scratch "HMOD-002 $D" 'U3b: HMOD-002 a classified file at a Package root' HMOD-002 "printf 'export const loose = 1;\n' > src/packages/billing/loose.pure.ts"
scratch "HMOD-002 $D" 'U3b: HMOD-002 a mechanism name directly in src/packages/' HMOD-002 "printf 'export const loose = 1;\n' > src/packages/utils.ts"
scratch "HMOD-003 $D" 'U3b: HMOD-003 an exported interface in a pure file' HMOD-003 "printf 'export interface Planted { a: 1 }\n' >> src/packages/billing/lib/total.pure.ts"
scratch "HMOD-003 $D" 'U3b: HMOD-003 a runtime export in a types file' HMOD-003 "printf 'export const planted = 1;\n' >> src/packages/billing/lib/invoice.types.ts"
scratch "HMOD-004 $D" 'U3b: HMOD-004 path.resolve in a pure file' HMOD-004 "printf \"import { resolve } from 'node:path';\nexport const plantedPath = resolve('x');\n\" >> src/packages/billing/lib/total.pure.ts"
scratch "HMOD-004 $D" 'U3b: HMOD-004 Date.now in a pure file' HMOD-004 "printf 'export const plantedNow = () => Date.now();\n' >> src/packages/billing/lib/total.pure.ts"
scratch "HCODE-004 $D" 'U3b: HCODE-004 a debt marker whose record is missing' HCODE-004 "printf '// debt: docs/no-such-record.md\nexport const plantedDebt = 1;\n' >> src/packages/billing/index.ts"
scratch "HCODE-004 $D" 'U3b: HCODE-004 a debt marker that points at a URL' HCODE-004 "printf '// debt: https://example.test/issues/1\nexport const plantedDebt = 1;\n' >> src/packages/billing/index.ts"
scratch "HCODE-003 $D" 'U3b: HCODE-003 a prose comment still fails beside the debt marker' HCODE-003 "printf '// debt: docs/source.md\n// this explains the line below\nexport const plantedDebt = 1;\n' >> src/packages/billing/index.ts"

RT='rule tests of the rewritten rules'
plantswap "$RT" 'U3b: HMOD-001 any file under src/ passes' "$ARCHT" $AGD/HMOD-001-source-layout.rules.ts '!SOURCE_FOLDER_RE.test(file) || sitsInKebabPackage' 'true || sitsInKebabPackage'
plantswap "$RT" 'U3b: HMOD-001 packageGlob is ignored for the default glob' "$ARCHT" $AGD/HMOD-001-source-layout.rules.ts 'const packageGlob = packageGlobs(values.raw.packageGlob);' 'const packageGlob = DEFAULT_PACKAGE_GLOB;'
plantswap "$RT" 'U3b: HMOD-002 a classified Package root file passes' "$ARCHT" $AGD/HMOD-002-file-classifiers-and-names.rules.ts '  if (atPackageRoot) {' '  if (false) {'
plantswap "$RT" 'U3b: HMOD-002 a file beside the Packages is judged as inside one' "$ARCHT" $AGD/HMOD-002-file-classifiers-and-names.rules.ts 'if (beside) return mechanismProblem(name);' 'if (false) return mechanismProblem(name);'
plantswap "$RT" 'U3b: HMOD-002 the wildcard folder name is not checked' "$ARCHT" $AGD/HMOD-002-file-classifiers-and-names.rules.ts '[...names, ...inside].find(' '[...inside].find('
plantswap "$RT" 'U3b: HMOD-003 only src/packages/ is read' "$ARCHT" $AGD/HMOD-003-types-classifier.rules.ts 'const packageGlob = packageGlobs(values.raw.packageGlob);' 'const packageGlob = DEFAULT_PACKAGE_GLOB;'
plantswap "$RT" 'U3b: HMOD-003 a file beside the Packages is not judged' "$ARCHT" $AGD/HMOD-003-types-classifier.rules.ts '|| (beside?.test(file) ?? false)' ''
plantswap "$RT" 'U3b: HMOD-004 path.resolve is not a clock-like read' "$ARCHT" $AGD/HMOD-004-pure-classifier.rules.ts "{ pattern: /\\b(?:path|posix|win32)\\.resolve\\b/, what: 'a working-directory read (path.resolve)' }," ''
plantswap "$RT" 'U3b: HMOD-004 a multi-line resolve import passes' "$ARCHT" $AGD/HMOD-004-pure-classifier.rules.ts 'for (const found of source.matchAll(RESOLVE_IMPORT_RE)) {' 'for (const found of []) {'
plantswap "$RT" 'U3b: HCODE-004 has no debt label' "$ARCHT" $AGD/HCODE-004-pointer-markers.rules.ts "  debt: repoPathCheck('debt'),
" ''
plantswap "$RT" 'U3b: HCODE-003 does not admit the debt marker' "$ARCHT" $AGD/HCODE-003-comments.rules.ts '(?:decision|spec|evidence|debt):/;' '(?:decision|spec|evidence):/;'

SCH='harness.config.json packageGlob schema'
retired 'harness.config.json packageGlob schema' 'U3b: verify skips the packageGlob validity check' 'VQ9 deleted verify'"'"'s packageGlob handling: packageGlob is read only by the HMOD pack rules, whose schema plants are the HMOD-001/002/003 packageGlob plants in this script and u3i-adr-planted-reds.sh (AB4)'
retired 'harness.config.json packageGlob schema' 'U3b: verify default package glob is src/*' 'VQ9 deleted verify'"'"'s packageGlob default; the default src/packages/* lives in the HMOD rules (the '"'"'packageGlob is ignored for the default glob'"'"' plants)'
retired 'harness.config.json packageGlob schema' 'U3b: verify reads only the first packageGlob of a list' 'VQ9 deleted verify'"'"'s packageGlob reading; the list form is read by the HMOD rules (packageGlobs in each HMOD rules file)'

CP='commit plan checks the synced ADRs (23)'
plantswap "$CP" 'U3b: adr-sync leaves the commit plan' "$CLI" harness.config.json '"plans": ["commit", "static", "all", "push"],' '"plans": ["static", "all", "push"],'
CHECKCOMMIT='node packages/cli/src/main.ts verify commit --from-hook; rc=$?; git reset -q; exit $rc'
plant "$CP" 'U3b: a hand-edited synced ADR staged for commit' "$CHECKCOMMIT" "sed -i '' 's/^## Context\$/## Context (edited)/' $AGD/HCODE-003-comments.md && git add $AGD/HCODE-003-comments.md"

# ---- U3e: scope audit, widened sourceGlobs, src/lib layout, pack fixes, every-ADR plans -------------
# Run only these: APPEND=1 ONLY_PLANT='U3e:' SCRATCH_ROOT=<empty folder> bash .audit/u3-planted-reds.sh   (commit first; a plant ends in git checkout)
AGALL='npx archgate check --base refs/hancrafted/no-base'; ARCHT='npx vitest run --project archgate'
H=packages/host/src; K=packages/kernel/src; CL=packages/cli/src; PACKS=packages/adr/packs; AGD=.archgate/adrs
node_edit() { printf "node -e \"const fs=require('fs');const f='%s';const p=JSON.parse(fs.readFileSync(f));%s;fs.writeFileSync(f,JSON.stringify(p,null,2)+'\\\\n')\"" "$1" "$2"; }

clone_plant() {
  local rule="$1" what="$2" violation="$3" touch="$4" check="$5"
  [ -z "${ONLY_PLANT:-}" ] || [[ "$what" == *"$ONLY_PLANT"* ]] || return 0
  local dir clean planted log
  for mode in clean planted; do
    dir=$(mktemp -d "$SCRATCH_ROOT/clone.XXXXXX"); git clone -q "$PWD" "$dir"; cp -cR node_modules "$dir/node_modules"
    log=$(cd "$dir" && { [ "$mode" = clean ] || { bash -c "$violation" && git add -A && git commit -qm plant; }; } \
      && git update-ref refs/remotes/origin/main HEAD && git config core.hooksPath .husky && bash -c "$touch" && bash -c "$check" 2>&1)
    local code=$?
    if [ "$mode" = clean ]; then clean=$code; else planted=$code; fi
    rm -rf "$dir"
  done
  local v=RED; [ "$clean" -ne 0 ] && v=DIRTY-BASELINE; [ "$planted" -eq 0 ] && v=STAYED-GREEN
  local failed; failed=$(printf '%s' "$log" | grep -o 'FAIL in [a-z, -]*' | head -1)
  printf '%s\t%s\t%s\t%s\t%s\t%s\n' "$rule" "$what" "clone with origin/main at the plant, then: $touch; $check" "$clean" "$planted" "$v${failed:+ ($failed)}" | tee -a "$OUT"
}

EVERY='every plan that is not commit runs every ADR'
SKETCH="printf '\\nedited\\n' >> docs/architecture/sketch.md"
SUPPRESS="printf '// '\"\$(printf eslint)\"'-disable-next-line no-console\\nexport const plantedHere = 1;\\n' >> packages/slots/src/index.ts"
clone_plant "$EVERY" 'U3e: a violation in a committed file, a docs-only diff, verify all' "$SUPPRESS" "$SKETCH" 'node packages/cli/src/main.ts verify all'
clone_plant "$EVERY" 'U3e: a violation in a committed file, a docs-only diff, verify static (CI)' "$SUPPRESS" "$SKETCH" 'node packages/cli/src/main.ts verify static'
clone_plant 'ARCH-004 and HDEP-002 files: reach the manifests' 'U3e: a manifest-only change triggers ARCH-004 over a committed import.meta use' "printf 'export const plantedHere = import.meta.url;\\n' >> packages/adr/src/index.ts" "$(node_edit package.json "p.description='edited'")" 'node_modules/.bin/archgate check'
clone_plant 'ARCH-004 and HDEP-002 files: reach the manifests' 'U3e: a manifest-only change triggers HDEP-002 over a committed caret in another manifest' "$(node_edit packages/host/package.json "p.dependencies['left-pad']='^1.0.0'")" "$(node_edit packages/kernel/package.json "p.description='edited'")" 'node_modules/.bin/archgate check'

S='sourceGlobs reach the pack rule sources, the synced rules and the root configs'
plant "$S" 'U3e: a prose comment in a pack rule file' "$AGALL" "printf '// this rule explains itself\\n' >> $PACKS/adrs/HADR-001-adr-content.rules.ts"
plant "$S" 'U3e: a prose comment in a pack rule file (gate)' "$G" "printf '// this rule explains itself\\n' >> $PACKS/adrs/HADR-001-adr-content.rules.ts"
plant "$S" 'U3e: a prose comment in vitest.config.ts' "$AGALL" "printf '// this config explains itself\\n' >> vitest.config.ts"
plant "$S" 'U3e: a prose comment in vitest.setup.ts' "$AGALL" "printf '// this setup explains itself\\n' >> vitest.setup.ts"
plant "$S" 'U3e: a prose comment in a repo-only rules file' "$AGALL" "printf '// this rule explains itself\\n' >> $AGD/ARCH-005-machine-wide-slot-pool.rules.ts"
plant "$S" 'U3e: a fourth describe block in a pack rule test' "$AGALL" "printf \"describe('rule-named', () => {});\\n\" >> $PACKS/adrs/HADR-004-adr-rules-files.rules.test.ts"
plant "$S" 'U3e: a forbidden snippet written whole in a pack rule test' "$AGALL" "printf \"export const plantedLiteral = 'const delayMs = 5;';\\n\" >> $PACKS/adrs/HCODE-005-naming.rules.test.ts"
plant "$S" 'U3e: a pack edit not copied to .archgate' "$SYNC" "printf '\\n' >> $PACKS/adrs/HADR-002-adr-layout-and-frontmatter.rules.ts"

L='flat packages keep only entry points at the src root and the rest in src/lib'
plant "$L" 'U3e: HMOD-002 a classified file back at host/src' "$AGALL" "printf 'export const loose = 1;\\n' > $H/loose.pure.ts"
plant "$L" 'U3e: HMOD-002 a classified file back at host/src (gate)' "$G" "printf 'export const loose = 1;\\n' > $H/loose.pure.ts"
plant "$L" 'U3e: HMOD-002 a test file back at host/src' "$AGALL" "printf 'export const loose = 1;\\n' > $H/loose.test.ts"
plant "$L" 'U3e: HMOD-002 a classified file back at cli/src' "$AGALL" "printf 'export const loose = 1;\\n' > $CL/loose.impure.ts"
plant "$L" 'U3e: HMOD-002 a types file back at kernel/src' "$AGALL" "printf 'export type Loose = number;\\n' > $K/loose.types.ts"
plant "$L" 'U3e: HMOD-002 an unclassified file in host/src/lib' "$AGALL" "printf 'export const loose = 1;\\n' > $H/lib/loose.ts"
plant "$L" 'U3e: HMOD-002 a generated file is skipped, so a hand-written look-alike is not (name without .generated.)' "$AGALL" "printf 'export const loose = 1;\\n' > $CL/lib/table-generated.ts"
plant "$L" 'U3e: HMOD-003 an exported type in a cli impure file' "$AGALL" "printf 'export interface Planted { a: 1 }\\n' >> $CL/lib/compose.impure.ts"
plant "$L" 'U3e: HMOD-003 an exported type in a host impure file' "$AGALL" "printf 'export type Planted = number;\\n' >> $H/lib/memory-fs.impure.ts"
plant "$L" 'U3e: ARCH-002 a function in a kernel lib types file' "$AGALL" "printf 'export function planted() { return 1; }\\n' >> $K/lib/ports.types.ts"
plant "$L" 'U3e: ARCH-002 a non-types file in kernel/src/lib' "$AGALL" "printf 'export const planted = 1;\\n' > $K/lib/clock.ts"
plant "$L" 'U3e: ARCH-005 a second importer of slots in cli/src/lib' "$AGALL" "printf \"import { slotPool } from '@hancrafted/slots';\\nexport const plantedPool = slotPool;\\n\" >> $CL/lib/execute.impure.ts"
plantswap "$L" 'U3e: HMOD-002 stops skipping *.generated.* files' "$ARCHT" $AGD/HMOD-002-file-classifiers-and-names.rules.ts '.filter((path) => !GENERATED_RE.test(path))' ''
plantswap "$L" 'U3e: ARCH-002 accepts types files at the src root only' "$ARCHT" $AGD/ARCH-002-ports-in-kernel-adapters-in-host.rules.ts '(?:index\.ts|(?:[^/]+\/)*[^/]+\.types\.ts)' '(?:index\.ts|[^/]+\.types\.ts)'

W='HDEP-002 reads the workspace manifests'
plant "$W" 'U3e: HDEP-002 a * for a non-workspace dependency in a workspace manifest' "$AGALL" "$(node_edit packages/adr/package.json "p.dependencies['left-pad']='*'")"
plant "$W" 'U3e: HDEP-002 a * for a non-workspace dependency in a workspace manifest (gate)' "$G" "$(node_edit packages/adr/package.json "p.dependencies['left-pad']='*'")"
plant "$W" 'U3e: HDEP-002 a caret on a workspace dependency' "$AGALL" "$(node_edit packages/host/package.json "p.dependencies['@hancrafted/kernel']='^1.0.0'")"
plant "$W" 'U3e: HDEP-002 a caret on a devDependency of a workspace manifest' "$AGALL" "$(node_edit packages/cli/package.json "p.devDependencies={vitest:'^5.1.2'}")"
plantswap "$W" 'U3e: HDEP-002 allows * for every dependency name' "$ARCHT" $AGD/HDEP-002-version-ranges.rules.ts 'return WORKSPACE_SPEC_RE.test(spec) && workspaceNames.has(name);' 'return WORKSPACE_SPEC_RE.test(spec);'
plantswap "$W" 'U3e: HDEP-002 reads the root manifest only' "$ARCHT" $AGD/HDEP-002-version-ranges.rules.ts 'const files = await workspaceManifests(ctx, workspacePatterns(root, pnpm));' 'const files: string[] = [];'


# ---- U3f: markdown's src root files moved into the cli Package, no HMOD-001 exemption ------------------
# Run only these: APPEND=1 ONLY_PLANT='U3f:' SCRATCH_ROOT=<empty folder> bash .audit/u3-planted-reds.sh   (commit first; a plant ends in git checkout)
AGH1="! npx archgate check --base refs/hancrafted/no-base 2>/dev/null | grep -q '\"adrId\":\"HMOD-001\"'"
MD=packages/markdown; MDSRC=$MD/src; MDCLI=$MDSRC/packages/cli
CONFT="npx vitest run --project markdown $MDCLI/tests/conformance.test.ts"
CMDT="npx vitest run --project markdown $MDCLI/tests/markdown-command.test.ts"
EXPORTS="$MD/package.json"

R1='HMOD-001 holds with no exemption: markdown src holds only Package folders'
plant "$R1" 'U3f: a source file back at the markdown src root' "$AGH1" "printf 'export const loose = 1;\\n' > $MDSRC/loose.ts"
plant "$R1" 'U3f: a source file back at the markdown src root (gate)' "$G" "printf 'export const loose = 1;\\n' > $MDSRC/loose.ts"
plant "$R1" 'U3f: the old entry, an index.ts barrel, back at the markdown src root' "$AGH1" "printf \"export { createMarkdownCommand } from './packages/cli/index.ts';\\n\" > $MDSRC/index.ts"
plant "$R1" 'U3f: a test file back at the markdown src root' "$AGH1" "printf \"import { it } from 'vitest';\\nit('loose', () => {});\\n\" > $MDSRC/loose.test.ts"
plant "$R1" 'U3f: a source file in markdown src/packages beside the Package folders' "$AGH1" "printf 'export const loose = 1;\\n' > $MDSRC/packages/stray.ts"
plant "$R1" 'U3f: a source file in a Package folder that is not kebab-case' "$AGH1" "mkdir -p $MDSRC/packages/Loose && printf 'export const loose = 1;\\n' > $MDSRC/packages/Loose/index.ts"

E='the markdown public entry moved with its file'
# ENVIRONMENT: tsc stays green on this plant when the checkout sits inside another checkout that has its own node_modules (a worktree under .claude/worktrees): the bundler resolution falls through to the outer node_modules/@hancrafted/markdown. Run it from a checkout with no node_modules above it.
plantswap "$E" 'U3f: the markdown export still names the removed src/index.ts' "$TS" $EXPORTS '"./src/packages/cli/index.ts"' '"./src/index.ts"'
plantswap "$E" 'U3f: the markdown export names a cli root file that is not the factory' "$TS" $EXPORTS '"./src/packages/cli/index.ts"' '"./src/packages/cli/module-set.ts"'
plant "$E" 'U3f: a deep import of the moved entry from cli compose' "$TS" "printf \"import { createMarkdownCommand as planted } from '@hancrafted/markdown/src/packages/cli/index.ts';\\nexport const plantedDeep = planted;\\n\" >> $CL/lib/compose.impure.ts"

B='the moved tests still drive the real command'
plantswap "$B" 'U3f: markdown prints a trailing space (conformance runner)' "$CONFT" $MDCLI/index.ts "if (stdout !== '') io.out(stdout);" "if (stdout !== '') io.out(stdout + ' ');"
plantswap "$B" 'U3f: markdown always exits 0 (conformance runner)' "$CONFT" $MDCLI/index.ts '      return code;' '      return 0;'
plantswap "$B" 'U3f: markdown ignores the cwd it is given (command test)' "$CMDT" $MDCLI/index.ts 'run(moduleScopedArgv(argv), cwd)' 'run(moduleScopedArgv(argv), ".")'
plantswap "$B" 'U3f: the hook branch is dropped from the factory (command test)' "$CMDT" $MDCLI/index.ts "argv[0] === 'assess' && argv[1] === '--hook'" "argv[0] === 'assess' && argv[1] === '--hook-off'"

P='the relative paths rewritten by the move are read'
plantswap "$P" 'U3f: the conformance runner finds no fixture folder (ROOT points at src/packages)' "$CONFT" $MDCLI/tests/conformance.test.ts "new URL('../../../../fixtures/conformance', import.meta.url)" "new URL('../..', import.meta.url)"
plantswap "$P" 'U3f: the CONFIG_ closure reads from one folder too high (SRC)' "$CONFT" $MDCLI/tests/conformance.test.ts "new URL('../..', import.meta.url)" "new URL('..', import.meta.url)"
plantswap "$P" 'U3f: the command test reads the fixture one folder short' "$CMDT" $MDCLI/tests/markdown-command.test.ts "'../../../../fixtures/conformance/frontmatter'" "'../../../fixtures/conformance/frontmatter'"


# ---- U3d: repo-only HCODE-006, generated .fallowrc.json, exemption units, CI runner ----------------------
# Run only these: APPEND=1 ONLY_PLANT='U3d:' bash .audit/u3-planted-reds.sh   (commit first; a plant ends in git checkout)
# The parity plant builds dist/hancrafted from the plant; rebuild it afterwards (npm run -s build:bin).
HC6=.archgate/adrs/HCODE-006-escalated-tech-debt; CFG=harness.config.json; FC=scripts/fallow-config.ts; GR=scripts/gen-fallowrc.ts
TODO=.audit/hancrafted-monorepo.todo.md; K=packages/kernel/src; A=packages/adr/src; PACKS=packages/adr/packs; AGD=.archgate/adrs
G='npm run -s gate'; AG='npx archgate check'; FA='npx fallow architecture'; SYNC='npm run -s adr:sync-check'; CLI='npx vitest run --project cli'
GENRC='npm run -s gen:fallowrc:check'; TOOLT='npx vitest run --project tooling'; ADRT='npx vitest run --project adr'
SHIPT='npx vitest run --project adr packages/adr/src/catalog/shipped-packs.test.ts'
HC6T="npx vitest run --project archgate $HC6.rules.test.ts"
INITCI='npx vitest run --project init packages/init/src/integrations/github-ci.test.ts'
says() { printf '! %s 2>&1 | grep -qF %q' "$1" "$2"; }
AGH6="! npx archgate check --base refs/hancrafted/no-base 2>/dev/null | grep -q '\"adrId\":\"HCODE-006\"'"
AGH5="! npx archgate check --base refs/hancrafted/no-base 2>/dev/null | grep -q '\"adrId\":\"HADR-005\"'"
PARITY6="npm run -s build:bin >/dev/null 2>&1; ! npm run -s parity:init 2>&1 | grep -q 'HCODE-006'"
LEAK="cp $AGD/HCODE-006-escalated-tech-debt.md $AGD/HCODE-006-escalated-tech-debt.rules.ts $AGD/HCODE-006-escalated-tech-debt.rules.test.ts $PACKS/adrs/"
LEAK_LIST="swap $PACKS/packs.json '\"HCODE-005\",' '\"HCODE-005\", \"HCODE-006\",'"

R6='HCODE-006 is repo-only: never shipped in a pack, never retired in a project'
plant "$R6" 'U3d: HCODE-006 listed in the core pack while packs.json still marks it project-owned' "$SYNC" "$LEAK && $LEAK_LIST"
plant "$R6" 'U3d: HCODE-006 shipped in the core pack (shipped-packs tests)' "$SHIPT" "$LEAK && $LEAK_LIST"
plant "$R6" 'U3d: HCODE-006 shipped in the core pack (the init render differs from typescript-ai-harness)' "$PARITY6" "$LEAK && $LEAK_LIST && npm run -s gen:embedded >/dev/null"
plantswap "$R6" 'U3d: HCODE-006 entered in the packs history, so adr sync would retire the repo HCODE-006 (replaces the projectOwned plant)' "$SYNC" $PACKS/packs.json '"history": [
    "GEN-001-adr",' '"history": [
    "HCODE-006-escalated-tech-debt",
    "GEN-001-adr",'
plantswap "$R6" 'U3d: retire deletes a project-owned ADR (shipped-packs test on a real folder)' "$SHIPT" $A/sync/retire.pure.ts 'return stem !== undefined && retired.has(stem);' 'return stem !== undefined;'
plant "$R6" 'U3d: the HCODE-006 link under .claude/rules removed (HADR-005)' "$AGH5" "rm .claude/rules/hcode-006-escalated-tech-debt.md"

RB='.fallowrc.json is generated from zoneGlobs and a hand edit or a stale file is red'
plant "$RB" 'U3d: an allow list of .fallowrc.json widened by hand' "$(says "$GENRC" 'rule differs: host')" "$(node_edit .fallowrc.json "p.boundaries.rules.find((r)=>r.from==='host').allow.push('cli')")"
plantswap "$RB" 'U3d: an allow list of .fallowrc.json widened by hand (gate)' "$G" .fallowrc.json '"allow": ["kernel", "host:pure"]' '"allow": ["kernel", "host:pure", "cli"]'
plant "$RB" 'U3d: a call ban dropped from .fallowrc.json by hand' "$(says "$GENRC" 'call ban missing from .fallowrc.json: verify')" "$(node_edit .fallowrc.json "p.boundaries.calls.forbidden=p.boundaries.calls.forbidden.filter((c)=>c.from!=='verify')")"
plant "$RB" 'U3d: a zone pattern of .fallowrc.json changed by hand' "$(says "$GENRC" 'zone differs: cli')" "$(node_edit .fallowrc.json "p.boundaries.zones.find((z)=>z.name==='cli').patterns=['packages/cli/**']")"
plant "$RB" 'U3d: a trailing blank line added to .fallowrc.json' "$(says "$GENRC" 'differs from the generated text')" "printf '\\n' >> .fallowrc.json"
plant "$RB" 'U3d: .fallowrc.json deleted' "$(says "$GENRC" '.fallowrc.json does not exist')" "rm .fallowrc.json"
plant "$RB" 'U3d: a zone added to harness.config.json without regenerating' "$(says "$GENRC" 'zone missing from .fallowrc.json: stray')" "$(node_edit $CFG "p.zoneGlobs.stray=Object.fromEntries([['globs',['packages/stray/src/**']],['allow',['kernel']]])")"
plantswap "$RB" 'U3d: a zone added to harness.config.json without regenerating (gate)' "$G" $CFG '    "tooling": {' '    "stray": { "globs": ["packages/stray/src/**"], "allow": ["kernel"] },
    "tooling": {'
plant "$RB" 'U3d: an allow list widened in harness.config.json without regenerating' "$(says "$GENRC" 'rule differs: slots')" "$(node_edit $CFG "p.zoneGlobs.slots.allow.push('verify')")"
plant "$RB" 'U3d: a zone glob narrowed in harness.config.json without regenerating' "$(says "$GENRC" 'zone differs: slots')" "$(node_edit $CFG "p.zoneGlobs.slots.globs=['packages/slots/src/lib/**']")"
plant "$RB" 'U3d: a zone gains gate in harness.config.json without regenerating' "$(says "$GENRC" 'call ban not in zoneGlobs: slots')" "$(node_edit $CFG "p.zoneGlobs.slots.gate=true")"
plant "$RB" 'U3d: a zone listed after a broader zone (slots:test after slots)' "$(says "$GENRC" "zone 'slots:test' is listed after 'slots'")" "$(node_edit $CFG "const n=p.zoneGlobs['slots:test'];delete p.zoneGlobs['slots:test'];p.zoneGlobs['slots:test']=n")"
plant "$RB" 'U3d: an allow entry that names no zone' "$(says "$GENRC" "'kernal' is no zone in zoneGlobs")" "$(node_edit $CFG "p.zoneGlobs.host.allow.push('kernal')")"
plant "$RB" 'U3d: a zone with no globs' "$(says "$GENRC" 'zoneGlobs.host.globs must be a non-empty list of globs')" "$(node_edit $CFG "p.zoneGlobs.host.globs=[]")"
plant "$RB" 'U3d: the gen-fallowrc step dropped from harness.config.json' "$CLI" "$(node_edit $CFG "p.extraVerifySteps=p.extraVerifySteps.filter((s)=>s.name!=='gen-fallowrc')")"
plant "$RB" 'U3d: the gen-fallowrc step leaves the commit plan' "$CLI" "$(node_edit $CFG "p.extraVerifySteps.find((s)=>s.name==='gen-fallowrc').plans=['static','all','push']")"
plant "$RB" 'U3d: the gen-fallowrc step moved to the code lane' "$CLI" "sed -i '' '/\"gen:fallowrc:check\"/,/\"phase\"/ s/\"lane\": \"docs\"/\"lane\": \"code\"/' $CFG"

RG='the generator keeps its derivation rules'
plantswap "$RG" 'U3d: a pure zone is placed after its parent' "$TOOLT" $FC '? [{ name: `${name}${PURE_SUFFIX}`, patterns: pure, parent: name }, own]' '? [own, { name: `${name}${PURE_SUFFIX}`, patterns: pure, parent: name }]'
plantswap "$RG" 'U3d: a gate zone is banned from process.*' "$TOOLT" $FC 'return gate === true || allow.some(' 'return allow.some('
plantswap "$RG" 'U3d: a zone that imports a gate of its own package is exempt from process.*' "$TOOLT" $FC ' && packageOf(other) !== packageOf(name)' ''
plantswap "$RG" 'U3d: Date is dropped from the pure bans' "$TOOLT" $FC "const PURE_BANS = ['Date', 'Date.now', 'Math.random', 'process.*'];" "const PURE_BANS = ['Date.now', 'Math.random', 'process.*'];"
plantswap "$RG" 'U3d: the shadow check is off' "$TOOLT" $FC '  assertNoShadow(entries);
' ''
plantswap "$RG" 'U3d: an unknown allow entry is ignored' "$TOOLT" $FC '  assertKnownAllows(zones);
' ''
plantswap "$RG" 'U3d: a file-list zone gets no pure bans' "$TOOLT" $FC "entry.patterns.every((glob) => !glob.includes('*'))" 'false'
plantswap "$RG" 'U3d: a zone outside every Package gets a pure zone' "$TOOLT" $FC '.filter((base) => packageGlobs.some(' '.filter((base) => true || packageGlobs.some('
plantswap "$RG" 'U3d: call bans are left out of the drift report' "$TOOLT" $FC "    ...keyedDrift({ label: 'call ban', field: 'from' }, calls, expected.boundaries.calls.forbidden),
" ''
plantswap "$RG" 'U3d: the generator skips the formatter' "$TOOLT" $GR '  return result.stdout;' '  return input;'
plantswap "$RG" 'U3d: --check passes whatever the file holds' "$TOOLT" $GR '  if (current === formatted(config)) return 0;' '  return 0;'

RE='every exemption names an open unit (HCODE-006)'
EX="p.adrExemptions={'HMOD-002':['packages/host/src/lib/loose.ts']}"
plant "$RE" 'U3d: an exemption added with no unit' "$AGH6" "$(node_edit $CFG "$EX")"
plantswap "$RE" 'U3d: an exemption added with no unit (gate)' "$G" $CFG '"adrExemptions": {},' '"adrExemptions": { "HMOD-002": ["packages/host/src/lib/loose.ts"] },'
plant "$RE" 'U3d: an exemption whose unit is ticked in the todo' "$AGH6" "$(node_edit $CFG "$EX;p.adrExemptionUnits={'HMOD-002':'U3e'}")"
plant "$RE" 'U3d: an exemption whose unit is not in the todo' "$AGH6" "$(node_edit $CFG "$EX;p.adrExemptionUnits={'HMOD-002':'U99'}")"
plant "$RE" 'U3d: an exemption whose unit value is not a unit id' "$AGH6" "$(node_edit $CFG "$EX;p.adrExemptionUnits={'HMOD-002':'soon'}")"
plant "$RE" 'U3d: a unit entry for an ADR with no exemption' "$AGH6" "$(node_edit $CFG "p.adrExemptionUnits={'HMOD-002':'U4'}")"
plant "$RE" 'U3d: the unit id no longer leads its todo line' "$AGH6" "$(node_edit $CFG "$EX;p.adrExemptionUnits={'HMOD-002':'U4'}") && sed -i '' 's/^- \\[ \\] U4 adr/- [ ] adr U4/' $TODO"
plant "$RE" 'U3d: the audit todo is deleted while an exemption names a unit' "$AGH6" "$(node_edit $CFG "$EX;p.adrExemptionUnits={'HMOD-002':'U4'}") && rm $TODO"
plantswap "$RE" 'U3d: the rule ignores a ticked unit' "$HC6T" $HC6.rules.ts '  if (open) return undefined;' '  return undefined;'
plantswap "$RE" 'U3d: a token that only starts like a unit id opens a unit (U3dd opens U3d)' "$HC6T" $HC6.rules.ts '(?![A-Za-z0-9])' ''
plantswap "$RE" 'U3d: a stale unit entry is not reported' "$HC6T" $HC6.rules.ts ', ...stale.map(staleProblem)]' ']'
plantswap "$RE" 'U3d: an empty glob list counts as an exemption' "$HC6T" $HC6.rules.ts 'Array.isArray(globs) && globs.length > 0' 'Array.isArray(globs)'
plantswap "$RE" 'U3d: a unit value is not checked against the unit id form' "$HC6T" $HC6.rules.ts "typeof unit !== 'string' || !UNIT_ID_RE.test(unit)" "typeof unit !== 'string'"
plantswap "$RE" 'U3d: a missing todo passes as an empty todo' "$HC6T" $HC6.rules.ts '  if (todo !== undefined) return unitStates(todo);' '  if (true) return unitStates(todo ?? "");'
plant "$RE" 'U3d: HCODE-006 rules file is formatted by hand (oxfmt reaches it)' 'npm run -s format:check' "printf 'const   loose =   1;\\n' >> $HC6.rules.ts"
plant "$RE" 'U3d: HCODE-006 rules file breaks a lint cap (oxlint reaches it)' 'npm run -s lint' "printf 'export function planted(a: number, b: number, c: number, d: number) { return a + b + c + d; }\\n' >> $HC6.rules.ts"

RF='the regenerated fallow config still enforces the zones'
plant "$RF" 'U3d: a pure file calls new Date (call ban on the generated pure zone)' "$FA" "printf 'export const plantedNow = () => new Date();\\n' >> packages/verify/src/plan/plans.pure.ts"
plant "$RF" 'U3d: an impure verify file calls process.cwd (call ban on the generated process zone)' "$FA" "printf 'export const plantedCwd = () => process.cwd();\\n' >> packages/verify/src/command/verify-command.impure.ts"
plant "$RF" 'U3d: adr imports host outside a test (generated edge)' "$FA" "printf \"import { nodeIo } from '@hancrafted/host';\\nexport const plantedIo = nodeIo;\\n\" >> $A/index.ts"
plant "$RF" 'U3d: slots imports verify (generated edge)' "$FA" "printf \"import { createVerifyCommand } from '@hancrafted/verify';\\nexport const plantedVerify = createVerifyCommand;\\n\" >> packages/slots/src/index.ts"
plant "$RF" 'U3d: a new kernel file that no generated zone covers' "$FA" "printf 'export function plantedHere() { return 1; }\\n' > $K/clock.ts"

RC='the generated CI runs on ubuntu-latest and installs the linux-x64 binary'
plantswap "$RC" 'U3d: a generated CI job runs on macos-latest' "$INITCI" packages/init/src/integrations/github-ci-workflow.pure.ts "'runs-on: ubuntu-latest'," "'runs-on: macos-latest',"
plantswap "$RC" 'U3d: the generated CI downloads the darwin asset' "$INITCI" packages/init/src/integrations/github-ci-steps.pure.ts "const HANCRAFTED_LINUX_ASSET = 'hancrafted-linux-x64';" "const HANCRAFTED_LINUX_ASSET = 'hancrafted-darwin-arm64';"
