#!/usr/bin/env bash
AUDIT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$AUDIT_DIR/.." || exit 9
. "$AUDIT_DIR/lib/plant.sh"
PLANT_FORMAT=plain
OUT=.audit/u6c6-fix-planted-reds.tsv
[ -n "${APPEND:-}" ] || printf 'rule\tplant\tcheck\tclean_exit\tplanted_exit\tresult\n' > "$OUT"

UPDATE=packages/init/src/update
RUN="npx vitest run --project init"
CMD="$RUN $UPDATE/update-command.test.ts"
only() { printf "%s -t '%s'" "$CMD" "$1"; }
FROZEN="$RUN $UPDATE/frozen-inits.test.ts"
SHAPE="$RUN $UPDATE/manifest-shape.test.ts"
PREVTEST='npx vitest run --project tooling scripts/update-e2e-previous.test.ts'
E2E='npm run -s build:bin && node scripts/update-e2e.ts dist/hancrafted'
ADR6='npx archgate check --adr ARCH-006'
ADR7='npx archgate check --adr ARCH-007'
ADR8='npx archgate check --adr ARCH-008'

F5="fix 5 a fresh init then update --check exits 0"
F2="fix 2 a manifest a newer binary wrote is named first"
F3="fix 3 the labels retry never writes on a dirty tree or outside the checkpoint"
F4="fix 4 a JSON value of another type is conflict reshaped, naming file and value"
F1="fix 1 real frozen inits update with no conflict, and a shape change raises the version"
F6="fix 6 T9 runs offline, builds the previous binary from its own lockfile, scenarios at both commits, oxfmt after update"
R="rules catch drift beyond lists"

plantswap "$F5" "update plans with the installed TypeScript again" "$(only TypeScript)" $UPDATE/setup.impure.ts "facts: withoutInstalledTypescript(facts)" "facts"

plantswap "$F2" "the setup is read before the manifest" "$(only 'newer hancrafted')" $UPDATE/propose.impure.ts "  const recorded = recordedManifest(session);
  const setup = await setupOf(session, recorded);" "  const setup = await setupOf(session, undefined);
  const recorded = recordedManifest(session);"

plantswap "$F3" "the retry takes a dirty tree" "$(only 'tracker labels')" $UPDATE/write-all.impure.ts "  if (tree.kind === 'folder' || !tree.clean) {" "  if (tree.kind === 'folder') {"
plantswap "$F3" "the retry runs outside the checkpoint" "$(only 'tracker labels')" $UPDATE/write-all.impure.ts "  await underCheckpoint({ session, tree, actions }, async (context) => {
    const ran = await runEffects(RETRY" "  await (async (body: (context: ApplyContext) => Promise<void>) => body(contextOf(session, () => false)))(async (context) => {
    const ran = await runEffects(RETRY"

plantswap "$F4" "no part is found reshaped" "$(only 'another type')" $UPDATE/propose.impure.ts "const reshaped = reshapedParts(parts, textOf);" "const reshaped = new Map();"
plantswap "$F4" "a list is judged as an object" "$(only 'another type')" $UPDATE/reshaped.pure.ts "kind === 'jsonItem' && index === containers.length - 1 ? 'list' : 'object';" "'object';"
plantswap "$F4" "a reshaped create is let through" "$(only 'another type')" $UPDATE/reconcile.pure.ts "new Set(['create', 'replace', 'conflict'])" "new Set(['replace', 'conflict'])"
plantswap "$F4" "the refusal offers --force for a reshaped value" "$(only 'another type')" $UPDATE/update-command.impure.ts "  if (entries.some(({ reshaped }) => reshaped !== undefined)) return REFUSED_RESHAPED;" ""
plantswap "$F4" "the conflict line shows the diff, not the value" "$(only 'another type')" $UPDATE/report.pure.ts "entry.reshaped === undefined ? diffOf" "entry.reshaped !== undefined || true ? diffOf"

plantswap "$F1" "the check:docs an early init recorded is not adopted" "$FROZEN" $UPDATE/propose.impure.ts "const manifest = adoptDriveAppend(based.manifest, currents, digest);" "const manifest = based.manifest;"
plantswap "$F1" "the adoption strips any appended command" "$(only 'drive')" $UPDATE/migrate.pure.ts "  if (typeof script !== 'string' || !script.endsWith(DRIVE_APPEND)) return undefined;
  return JSON.stringify(script.slice(0, -DRIVE_APPEND.length));" "  if (typeof script !== 'string') return undefined;
  return JSON.stringify(script.slice(0, script.lastIndexOf(' && ')));"
plantswap "$F1" "a block record now needs a comment style" "$SHAPE" $UPDATE/manifest.pure.ts "  const comment = commentField(raw, key);" "  const comment = commentField(raw, key);
  if (key.startsWith('block:') && comment === undefined) throw new ManifestError('no comment');"
plantswap "$F1" "the same change fails the first frozen init" "$FROZEN" $UPDATE/manifest.pure.ts "  const comment = commentField(raw, key);" "  const comment = commentField(raw, key);
  if (key.startsWith('block:') && comment === undefined) throw new ManifestError('no comment');"
plantswap "$F1" "a key stops escaping =" "$SHAPE" $UPDATE/locator.pure.ts ".replaceAll('=', '%3D')" ""
plantswap "$F1" "the canonical JSON text changes" "$SHAPE" $UPDATE/canonical.pure.ts "  const readBack = extract(locator, inject(locator, undefined, text));" "  const readBack = extract(locator, inject(locator, undefined, text))?.replaceAll(',', ', ');"
plantswap "$F1" "the manifest is written with a four-space indent" "$SHAPE" $UPDATE/manifest.pure.ts "null, 2)}\n\`;" "null, 4)}\n\`;"
plantswap "$F1" "a pin names a version above HANCRAFTED_VERSION" "$SHAPE" $UPDATE/manifest-shape.pure.ts "{ version: '0.2.0'," "{ version: '0.2.1',"

plantswap "$F6" "npm may reach the network in the offline run" "$PREVTEST" scripts/update-e2e-previous.ts "network === 'offline' ? { npm_config_offline: 'true' }" "network === 'offline' ? { npm_config_prefer_offline: 'true' }"
plantswap "$F6" "the previous binary is built without its own lockfile install" "$E2E" scripts/update-e2e-previous.ts "args: ['ci', '--ignore-scripts', '--no-audit', '--no-fund']," "args: ['--version'],"
plantswap "$F6" "the first manifest scenario is dropped" "$E2E | grep -q 'made at 6eaf91be'" scripts/update-e2e.ts "const SCENARIOS = [BEFORE_THE_MANIFEST, FIRST_MANIFEST];" "const SCENARIOS = [BEFORE_THE_MANIFEST];"
plantswap "$F6" "update writes package.json with a trailing space the formatter removes" "$E2E" $UPDATE/json-pointer.pure.ts "return (next) => \`\${formatJson(next).trimEnd()}\${ending}\`;" "return (next) => \`\${formatJson(next).trimEnd()} \${ending}\`;"
retired "$F6" "the skills mirror is fetched in the offline run" "no cheap check can see a network clone; run by hand with ADOPTER_EVAL_MIRROR=<empty folder> node scripts/update-e2e.ts: exit 1, 'the mirror holds no mattpocock/skills@fe3b143d', naming npm run smoke:update -- --warm"

plantswap "$R" "a new conflict reason" "$ADR8" $UPDATE/decide.types.ts "'unknown' | 'reshaped'" "'unknown' | 'reshaped' | 'moved'"
plantswap "$R" "the ADR drops a provenance" "$ADR8" .archgate/adrs/ARCH-008-update-ownership-policies-and-decision-table.md ", \`unknown\`, \`absent\`." ", \`unknown\`."
plantswap "$R" "a new part key kind in the parser" "$ADR6" $UPDATE/manifest.pure.ts "line|link|skill):" "line|link|skill|tree):"
plantswap "$R" "a new locator kind" "$ADR6" $UPDATE/part.types.ts "  | { kind: 'skill'; name: string };" "  | { kind: 'skill'; name: string }
  | { kind: 'tree'; name: string };"
plantswap "$R" "the ADR drops a key kind" "$ADR6" .archgate/adrs/ARCH-006-update-manifest.md "\`link\`, \`skill\`. A key" "\`link\`. A key"
plantswap "$R" "a pinned version has no frozen init" "$ADR7" $UPDATE/manifest-shape.pure.ts "{ version: '0.2.0'," "{ version: '0.1.0',"
plant "$R" "the first manifest frozen init is deleted" "$ADR7" "git rm -q packages/init/fixtures/inits/first-manifest-6eaf91be.json"
retired "$R" "a decision table cell changes in the ADR" "the rule reads names, not a cell's meaning; ARCH-008 Risks 1 records it, and decide.test.ts holds a test per row"
