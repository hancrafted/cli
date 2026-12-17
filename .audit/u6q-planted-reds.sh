#!/usr/bin/env bash
AUDIT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$AUDIT_DIR/.." || exit 9
. "$AUDIT_DIR/lib/plant.sh"
PLANT_FORMAT=plain
OUT=.audit/u6q-planted-reds.tsv
printf 'rule\tplant\tcheck\tclean_exit\tplanted_exit\tresult\n' > "$OUT"

UPDATE="npx vitest run --project init packages/init/src/update/update-command.test.ts"
ADR="npx vitest run --project adr packages/adr/src/catalog/pack-sources.test.ts"
ARCHGATE=packages/init/src/integrations/archgate.pure.ts
SOURCES=packages/adr/src/catalog/pack-sources.pure.ts

R1="U6q in a repo that tracks the pack sources, update and init leave the pack files, links and domains to adr sync"
R2="U6q update drops the records of handed-off parts with no delete and no conflict"
R3="U6q a repo that does not track the pack catalog (an adopter) is updated as before"

plantswap "$R1" "update writes the pack paths in the owning repo again" "$UPDATE" "$ARCHGATE" "  repository: handedToAdrSync," "  repository: writtenFromTheBinary,"
plantswap "$R1" "holdsPackSources always answers no (update)" "$UPDATE" "$SOURCES" "trackedPaths.includes(PACK_CATALOG)" "trackedPaths.includes(PACK_CATALOG) && false"
plantswap "$R1" "holdsPackSources always answers no (unit)" "$ADR" "$SOURCES" "trackedPaths.includes(PACK_CATALOG)" "trackedPaths.includes(PACK_CATALOG) && false"
plantswap "$R1" "rules links are still written, not handed off" "$UPDATE" "$ARCHGATE" "  ...[...desired.files, ...desired.seeds, ...desired.links].map(({ path }): Action => ({ kind: 'handOff', path }))," "  ...[...desired.files, ...desired.seeds].map(({ path }): Action => ({ kind: 'handOff', path })),
  ...desired.links.map((link): Action => ({ kind: 'symlink', path: link.path, target: link.target })),"
plantswap "$R1" "rules links are neither written nor handed off" "$UPDATE" "$ARCHGATE" "[...desired.files, ...desired.seeds, ...desired.links]" "[...desired.files, ...desired.seeds]"
plantswap "$R1" "pack domains are still merged, not handed off" "$UPDATE" "$ARCHGATE" "  ...Object.keys(desired.domains).map((name): Action => ({
    kind: 'handOff',
    path: CONFIG_PATH,
    pointer: \`/domains/\${pointerSegment(name)}\`,
  }))," "  { kind: 'mergeJson', path: CONFIG_PATH, patch: { domains: desired.domains } },"
plantswap "$R1" "an untracked pack catalog makes the repo an owner" "$UPDATE" "packages/init/src/detect/detect.impure.ts" "['ls-files', '-z']" "['ls-files', '-z', '--cached', '--others']"
plantswap "$R2" "handed-off records still go through the retired parts" "$UPDATE" "packages/init/src/update/propose.impure.ts" "owned: withoutHandedOff(based.manifest, request.handedOff)" "owned: based.manifest"
plantswap "$R2" "handed-off records stay in the manifest" "$UPDATE" "packages/init/src/update/retired.pure.ts" "!handedOff.has(key as PartKey)" "key !== ''"
plantswap "$R3" "holdsPackSources always answers yes (update)" "$UPDATE" "$SOURCES" "trackedPaths.includes(PACK_CATALOG)" "trackedPaths.length >= 0"
plantswap "$R3" "holdsPackSources always answers yes (unit)" "$ADR" "$SOURCES" "trackedPaths.includes(PACK_CATALOG)" "trackedPaths.length >= 0"
plantswap "$R3" "holdsPackSources matches a catalog below another folder" "$ADR" "$SOURCES" "trackedPaths.includes(PACK_CATALOG)" "trackedPaths.some((path) => path.endsWith(PACK_CATALOG))"
