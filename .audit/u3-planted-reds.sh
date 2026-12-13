#!/usr/bin/env bash
cd ~/Developer/cli || exit 9
OUT=.audit/u3-planted-reds.tsv
[ -n "${APPEND:-}" ] || printf 'rule\tplant\tcheck\tclean_exit\tplanted_exit\tresult\n' > "$OUT"
revert() {
  git checkout -q -- packages package.json harness.config.json .archgate .claude .husky scripts vitest.config.ts vitest.slow.config.ts .fallowrc.json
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

plantswap '9 host Assets adapter matches the kernel port' 'rename Assets.text to readText in treeAssets only' "$TS" $H/node-assets.ts '    text(id) {' '    readText(id) {'
plantswap '9 host Assets adapter matches the kernel port' 'rename Assets.text to readText in embeddedAssets only' "$TS" $H/embedded-assets.ts '    text(id) {' '    readText(id) {'
plantswap '9 host Assets adapter matches the kernel port' 'rename Assets.text to readText in memoryAssets only' "$TS" $H/memory-ports.ts '    text(id: AssetId) {' '    readText(id: AssetId) {'
plantswap '9 host Assets adapter matches the kernel port' 'rename Assets.list in the kernel only' "$TS" packages/kernel/src/ports.types.ts '  list(prefix: string): readonly AssetId[];' '  entries(prefix: string): readonly AssetId[];'
plantswap '9 host Assets adapter matches the kernel port' 'nodePorts returns no assets' "$TS" $H/node-ports.ts '    assets,
' ''
plantswap 'host Assets contract' 'treeAssets reads outside its root' "$HOST" $H/node-assets.ts 'if (!staysInside(id)) throw unknownAsset(id);' ''
plantswap 'host Assets contract' 'ids are listed unsorted' "$HOST" $H/assets.pure.ts '.sort(byCodePoint)' ''
plantswap 'host Assets contract' 'memory links resolve a relative target against the process cwd' "$HOST" $H/memory-fs.ts "return target.startsWith('/') ? target : join(dirname(link), target);" 'return target;'

plant '3 package edge' 'adr imports host outside a test (fallow)' "$FA" "printf \"import { nodeIo } from '@hancrafted/host';\nexport const plantedIo = nodeIo;\n\" >> $A/index.ts"
plant '3 package edge' 'adr zone allows host (ARCH-003 rule)' "$AG" "node -e \"const fs=require('fs');const h=JSON.parse(fs.readFileSync('harness.config.json'));h.zoneGlobs.adr.allow.push('host');fs.writeFileSync('harness.config.json',JSON.stringify(h,null,2)+'\n')\""
plant '3 package edge' 'adr depends on host in dependencies (ARCH-003 rule)' "$AG" "node -e \"const fs=require('fs');const p=JSON.parse(fs.readFileSync('packages/adr/package.json'));p.dependencies['@hancrafted/host']='*';fs.writeFileSync('packages/adr/package.json',JSON.stringify(p,null,2)+'\n')\""
plant '17 every command is registered' 'adr dropped from the command table' "$TS" "sed -i '' \"/  adr: ({ ports }) =>/d\" packages/cli/src/compose.ts"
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
