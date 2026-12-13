#!/usr/bin/env bash
cd ~/Developer/cli || exit 9
OUT=.audit/u3-planted-reds.tsv
[ -n "${APPEND:-}" ] || printf 'rule\tplant\tcheck\tclean_exit\tplanted_exit\tresult\n' > "$OUT"
revert() {
  git checkout -q -- packages package.json harness.config.json .archgate .claude .husky scripts vitest.config.ts vitest.slow.config.ts vitest.setup.ts .fallowrc.json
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
plant '23 synced ADR copies equal the pack' 'rules.d.ts edited' "$SYNC" "printf '\n' >> .archgate/rules.d.ts"
plant '23 synced ADR copies equal the pack' 'a pack edited and not synced' "$SYNC" "sed -i '' 's/^## Context\$/## Context (pack edit)/' $PACKS/adrs/HCODE-003-comments.md"
plant '23 synced ADR copies equal the pack' 'a retired ADR file left in .archgate/adrs' "$SYNC" "printf 'old\n' > $SYNCED/HADR-001-old-name.md"
plant '23 synced ADR copies equal the pack' 'a pack domain unregistered in .archgate/config.json' "$SYNC" "sed -i '' '/\"harness-code\": \"HCODE\",/d' .archgate/config.json"
plant '23 synced ADR copies equal the pack' 'a pack ADR link replaced by a copied body' "$SYNC" "rm .claude/rules/hcode-003-comments.md && cp $SYNCED/HCODE-003-comments.md .claude/rules/hcode-003-comments.md"
plant '23 synced ADR copies equal the pack' 'a pack ADR link removed' "$SYNC" "rm .claude/rules/hcode-003-comments.md"
plant '23 synced ADR copies equal the pack' 'the adr-sync step dropped from harness.config.json' "$CLI" "node -e \"const fs=require('fs');const h=JSON.parse(fs.readFileSync('harness.config.json'));h.extraVerifySteps=h.extraVerifySteps.filter((s)=>s.name!=='adr-sync');fs.writeFileSync('harness.config.json',JSON.stringify(h,null,2)+'\n')\""
plant '23 synced ADR copies equal the pack' 'the adr-sync step moved to the code lane' "$CLI" "sed -i '' '/\"adr:sync-check\"/,/\"phase\"/ s/\"lane\": \"docs\"/\"lane\": \"code\"/' harness.config.json"

plantswap 'retire policy' 'a retired stem is also shipped (packs.json)' "$ADRT" $PACKS/packs.json '"retired": ["GEN-001-adr",' '"retired": ["HADR-001-adr-content", "GEN-001-adr",'
plantswap 'retire policy' 'planSync stops deleting retired files' "$ADRT" $A/sync/plan.pure.ts '...retired.map((file): Change => ({ kind: '"'"'delete'"'"', path: `${ADRS_TARGET}/${file}` })),' ''
plantswap 'retire policy' 'retire ignores the legacy list' "$ADRT" $A/sync/retire.pure.ts 'legacy.has(stem) || (reserved.has(prefix) && !keep.has(stem))' '(reserved.has(prefix) && !keep.has(stem))'
plantswap 'retire policy' 'retire deletes a project-owned ADR' "$ADRT" $A/sync/retire.pure.ts 'if (owned.has(id)) return false;' ''
plantswap 'retire policy' 'retire deletes repo-only ADRs outside the reserved domains' "$ADRT" $A/sync/retire.pure.ts 'legacy.has(stem) || (reserved.has(prefix) && !keep.has(stem))' 'legacy.has(stem) || !keep.has(stem)'
plantswap 'retire policy' 'the link of a retired ADR is not removed' "$ADRT" $A/sync/plan.pure.ts '...unlinks(desired, observed, retired),' ''
plantswap 'retire policy' 'a shipped ADR is retired as well (keep list empty)' "$ADRT" $A/sync/desire.pure.ts 'keep: catalog.adrs.map((adr) => stemOf(adr.doc)),' 'keep: [],'
plantswap 'retire policy' 'the manifest accepts a shipped ADR as project-owned' "$ADRT" $A/catalog/manifest.pure.ts 'for (const id of raw) if (shipped.has(id)) fail(' 'for (const id of raw) if (id === "") fail('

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
plantswap 'adr sync behaviour' 'the pack domains are never registered' "$ADRT" $A/sync/plan.pure.ts '...registration(desired, observed),' ''
plantswap 'adr sync behaviour' 'an optional pack is always selected' "$ADRT" $A/catalog/manifest.pure.ts '!pack.optional || chosen.includes(pack.id)' 'true'
plantswap 'adr sync behaviour' 'adrPacks in harness.config.json is ignored' "$ADRT" $A/command/adr-command.impure.ts '...configuredPacks(ports.fs, cwd), ' ''
plantswap 'adr sync behaviour' 'a link to another ADR counts as ok' "$ADRT" $A/sync/observe.impure.ts "linked !== undefined && linked === fs.realPath(absolute(cwd, link.adr)) ? 'ok' : 'wrong'" "linked !== undefined ? 'ok' : 'wrong'"
plantswap 'adr sync behaviour' 'a hand edit is not seen' "$ADRT" $A/sync/plan.pure.ts 'if (current === text) return [];' 'if (current !== undefined) return [];'
plantswap 'adr check' '--base is not passed to archgate' "$ADRT" $A/check/archgate.impure.ts "['check', '--base', base]" "['check']"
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
plantswap "$RT" 'U3b: HMOD-001 any file under src/ passes' "$ARCHT" $AGD/HMOD-001-source-layout.rules.ts '!SOURCE_FOLDER_RE.test(file) || sitsInPackage' 'true || sitsInPackage'
plantswap "$RT" 'U3b: HMOD-001 packageGlob is ignored for the default glob' "$ARCHT" $AGD/HMOD-001-source-layout.rules.ts 'packageGlob: packageGlobs(raw.packageGlob),' 'packageGlob: DEFAULT_PACKAGE_GLOB,'
plantswap "$RT" 'U3b: HMOD-002 a classified Package root file passes' "$ARCHT" $AGD/HMOD-002-file-classifiers-and-names.rules.ts 'if (inside.length === 0 && !ENTRY_POINT_RE.test(name)) {' 'if (false) {'
plantswap "$RT" 'U3b: HMOD-002 a file beside the Packages is judged as inside one' "$ARCHT" $AGD/HMOD-002-file-classifiers-and-names.rules.ts 'if (beside) {' 'if (false) {'
plantswap "$RT" 'U3b: HMOD-002 the wildcard folder name is not checked' "$ARCHT" $AGD/HMOD-002-file-classifiers-and-names.rules.ts '[...names, ...inside].find(' '[...inside].find('
plantswap "$RT" 'U3b: HMOD-003 only src/packages/ is read' "$ARCHT" $AGD/HMOD-003-types-classifier.rules.ts 'packageGlob: packageGlobs(raw.packageGlob),' 'packageGlob: DEFAULT_PACKAGE_GLOB,'
plantswap "$RT" 'U3b: HMOD-003 a file beside the Packages is not judged' "$ARCHT" $AGD/HMOD-003-types-classifier.rules.ts '|| (beside?.test(file) ?? false)' ''
plantswap "$RT" 'U3b: HMOD-004 path.resolve is not a clock-like read' "$ARCHT" $AGD/HMOD-004-pure-classifier.rules.ts "{ pattern: /\\b(?:path|posix|win32)\\.resolve\\b/, what: 'a working-directory read (path.resolve)' }," ''
plantswap "$RT" 'U3b: HMOD-004 a multi-line resolve import passes' "$ARCHT" $AGD/HMOD-004-pure-classifier.rules.ts 'for (const found of source.matchAll(RESOLVE_IMPORT_RE)) {' 'for (const found of []) {'
plantswap "$RT" 'U3b: HCODE-004 has no debt label' "$ARCHT" $AGD/HCODE-004-pointer-markers.rules.ts "  debt: repoPathCheck('debt'),
" ''
plantswap "$RT" 'U3b: HCODE-003 does not admit the debt marker' "$ARCHT" $AGD/HCODE-003-comments.rules.ts '(?:decision|spec|evidence|debt):/;' '(?:decision|spec|evidence):/;'

SCH='harness.config.json packageGlob schema'
plantswap "$SCH" 'U3b: verify skips the packageGlob validity check' "$VERIFYT" $V/plan/config.pure.ts "  if (!valid) fail('packageGlob'," "  if (false) fail('packageGlob',"
plantswap "$SCH" 'U3b: verify default package glob is src/*' "$VERIFYT" $V/plan/config.pure.ts "DEFAULT_PACKAGE_GLOB: readonly string[] = ['src/packages/*']" "DEFAULT_PACKAGE_GLOB: readonly string[] = ['src/*']"
plantswap "$SCH" 'U3b: verify reads only the first packageGlob of a list' "$VERIFYT" $V/plan/config.pure.ts "typeof value === 'string' ? [value] : value, null" "typeof value === 'string' ? [value] : [value[0]], null"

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
plantswap "$L" 'U3e: HMOD-002 stops skipping *.generated.* files' "$ARCHT" $AGD/HMOD-002-file-classifiers-and-names.rules.ts '.filter((file) => !exempt.has(file) && !GENERATED_RE.test(file))' '.filter((file) => !exempt.has(file))'
plantswap "$L" 'U3e: ARCH-002 accepts types files at the src root only' "$ARCHT" $AGD/ARCH-002-ports-in-kernel-adapters-in-host.rules.ts '(?:index\.ts|(?:[^/]+\/)*[^/]+\.types\.ts)' '(?:index\.ts|[^/]+\.types\.ts)'

W='HDEP-002 reads the workspace manifests'
plant "$W" 'U3e: HDEP-002 a * for a non-workspace dependency in a workspace manifest' "$AGALL" "$(node_edit packages/adr/package.json "p.dependencies['left-pad']='*'")"
plant "$W" 'U3e: HDEP-002 a * for a non-workspace dependency in a workspace manifest (gate)' "$G" "$(node_edit packages/adr/package.json "p.dependencies['left-pad']='*'")"
plant "$W" 'U3e: HDEP-002 a caret on a workspace dependency' "$AGALL" "$(node_edit packages/host/package.json "p.dependencies['@hancrafted/kernel']='^1.0.0'")"
plant "$W" 'U3e: HDEP-002 a caret on a devDependency of a workspace manifest' "$AGALL" "$(node_edit packages/cli/package.json "p.devDependencies={vitest:'^5.1.2'}")"
plantswap "$W" 'U3e: HDEP-002 allows * for every dependency name' "$ARCHT" $AGD/HDEP-002-version-ranges.rules.ts 'if (value === WORKSPACE_RANGE && workspaceNames.has(name)) continue;' 'if (value === WORKSPACE_RANGE) continue;'
plantswap "$W" 'U3e: HDEP-002 reads the root manifest only' "$ARCHT" $AGD/HDEP-002-version-ranges.rules.ts 'const workspaces = root === null ? [] : await workspaceManifests(ctx, workspacePatterns(root));' 'const workspaces: string[] = [];'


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
