#!/usr/bin/env bash
AUDIT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$AUDIT_DIR/.." || exit 9
. "$AUDIT_DIR/lib/plant.sh"
PLANT_FORMAT=vitest
OUT=.audit/u6q-planted-reds.tsv
printf 'rule\tplant\tcheck\tclean_exit\tplanted_exit\tresult\tred_tests\tfirst_red_test\tfirst_assertion\n' > "$OUT"

UPDATE="npx vitest run --project init packages/init/src/update/update-command.test.ts"
ADR="npx vitest run --project adr packages/adr/src/catalog/pack-sources.test.ts"
ARCHGATE=packages/init/src/integrations/archgate.pure.ts
SOURCES=packages/adr/src/catalog/pack-sources.pure.ts
BUNDLE=packages/init/src/plan/bundle.impure.ts
DETECT=packages/init/src/detect/detect.impure.ts
PLAN=packages/init/src/plan/build-plan.pure.ts
HAND_OFF="  return [...actions, ...handedToAdrSync(input.bundle.adrSyncRecords)];"

R1="U6q in a repo that tracks the pack sources, update and init leave the pack files, links and domains to adr sync"
R2="U6q update drops the records of handed-off parts with no delete and no conflict"
R4="U6q the hand-off covers every record adr sync may write or delete, whatever adrPacks selects"
R5="U6q a git working tree whose index git cannot list stops init and update with exit 3"
R6="U6q the hand-off is a repository fact: it holds whatever integrations harness.config.json selects"
R3="U6q a repo that does not track the pack catalog (an adopter) is updated as before"

plantswap "$R1" "update writes the pack paths in the owning repo again" "$UPDATE" "$ARCHGATE" "  repository: () => []," "  repository: ({ packs }) => writtenFromTheBinary(packs.desired),"
plantswap "$R1" "holdsPackSources always answers no (update)" "$UPDATE" "$SOURCES" "trackedPaths.includes(PACK_CATALOG)" "trackedPaths.includes(PACK_CATALOG) && false"
plantswap "$R1" "holdsPackSources always answers no (unit)" "$ADR" "$SOURCES" "trackedPaths.includes(PACK_CATALOG)" "trackedPaths.includes(PACK_CATALOG) && false"
plantswap "$R1" "rules links are still written, not handed off" "$UPDATE" "$PLAN" "$HAND_OFF" "  return [
    ...actions,
    ...handedToAdrSync(input.bundle.adrSyncRecords).filter((action) => action.kind !== 'handOff' || !action.path.startsWith('.claude/')),
    ...input.bundle.packs.desired.links.map((link): Action => ({ kind: 'symlink', path: link.path, target: link.target })),
  ];"
plantswap "$R1" "rules links are neither written nor handed off" "$UPDATE" "$BUNDLE" "[...every.files, ...every.seeds, ...every.links]" "[...every.files, ...every.seeds]"
plantswap "$R1" "pack domains are still merged, not handed off" "$UPDATE" "$PLAN" "$HAND_OFF" "  return [
    ...actions,
    ...handedToAdrSync(input.bundle.adrSyncRecords).filter((action) => action.kind !== 'handOff' || action.pointer === undefined),
    { kind: 'mergeJson', path: ARCHGATE_CONFIG_PATH, patch: { domains: input.bundle.packs.desired.domains } },
  ];"
plantswap "$R1" "an untracked pack catalog makes the repo an owner" "$UPDATE" "packages/init/src/detect/detect.impure.ts" "['ls-files', '-z']" "['ls-files', '-z', '--cached', '--others']"
plantswap "$R2" "handed-off records still go through the retired parts" "$UPDATE" "packages/init/src/update/propose.impure.ts" "owned: withoutHandedOff(based.manifest, request.handedOff)" "owned: based.manifest"
plantswap "$R2" "handed-off records stay in the manifest" "$UPDATE" "packages/init/src/update/retired.pure.ts" "!handedOff.has(key as PartKey)" "key !== ''"
plantswap "$R3" "holdsPackSources always answers yes (update)" "$UPDATE" "$SOURCES" "trackedPaths.includes(PACK_CATALOG)" "trackedPaths.length >= 0"
plantswap "$R3" "holdsPackSources always answers yes (unit)" "$ADR" "$SOURCES" "trackedPaths.includes(PACK_CATALOG)" "trackedPaths.length >= 0"
plantswap "$R3" "holdsPackSources matches a catalog below another folder" "$ADR" "$SOURCES" "trackedPaths.includes(PACK_CATALOG)" "trackedPaths.some((path) => path.endsWith(PACK_CATALOG))"
plantswap "$R4" "hand-off limited to the selected packs again" "$UPDATE" "$PLAN" "$HAND_OFF" "  const { desired } = input.bundle.packs;
  return [...actions, ...handedToAdrSync({ paths: [...desired.files, ...desired.seeds, ...desired.links].map(({ path }) => path), domains: Object.keys(desired.domains) })];"
plantswap "$R4" "retired pack ADRs and links not handed off" "$UPDATE" "$BUNDLE" "        ...removed," ""
plantswap "$R4" "dropped domains not handed off: domains of the selected packs only" "$UPDATE" "$PLAN" "$HAND_OFF" "  return [...actions, ...handedToAdrSync({ ...input.bundle.adrSyncRecords, domains: Object.keys(input.bundle.packs.desired.domains) })];"
plantswap "$R5" "ls-files failure treated as binary again" "$UPDATE" "$DETECT" "  throw new Error(listingFailure(listed));" "  return [];"
plantswap "$R6" "hand-off emitted only when archgate is selected" "$UPDATE" "$PLAN" "$HAND_OFF" "  return has(input, 'archgate') ? [...actions, ...handedToAdrSync(input.bundle.adrSyncRecords)] : actions;"
