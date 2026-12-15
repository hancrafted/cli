#!/usr/bin/env bash
AUDIT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$AUDIT_DIR/.." || exit 9
. "$AUDIT_DIR/lib/plant.sh"
PLANT_FORMAT=plain
OUT=.audit/u6c6-planted-reds.tsv
[ -n "${APPEND:-}" ] || printf 'rule\tplant\tcheck\tclean_exit\tplanted_exit\tresult\n' > "$OUT"

UPDATE=packages/init/src/update
RUN="npx vitest run --project init"
CMDTEST="$RUN $UPDATE/update-command.test.ts"
PACKADR="$CMDTEST -t 'ADR a pack'"
COMPAT="$RUN $UPDATE/manifest-compat.test.ts"
FIXEDPOINT='node scripts/template-fixed-point.ts packages/cli/src/main.ts'
FIXEDTEST='npx vitest run --project tooling scripts/template-fixed-point.test.ts'
PREVTEST='npx vitest run --project tooling scripts/update-e2e-previous.test.ts'
ADRRULES='npx archgate check --adr ARCH-006'
DECIDERULE='npx archgate check --adr ARCH-008'
E2E='npm run -s build:bin && node scripts/update-e2e.ts dist/hancrafted'
PLAN='node packages/cli/src/main.ts verify build --dry-run'

P13="design 13 the archgate integration plans the full desired set as tool files"
P14="design 14 every template init renders is an oxfmt fixed point"
T8="T8 the fixed point check is in the build plan and names the file"
T9="T9 the previous-binary end to end is in the build plan and fails on a broken update"
CM="compat a manifest an older binary wrote stays readable"
AD="ARCH-006 the ADR lists equal the code"

plantswap "$P13" "the pack ADRs become seeds, so an older ADR is an offer not a replace" "$PACKADR" packages/init/src/integrations/archgate.pure.ts "    overwrite: true," "    overwrite: false,"
plantswap "$P13" "the pack ADR files are left out of the plan" "$PACKADR" packages/init/src/integrations/archgate.pure.ts "  ...desired.files.map((file): Action => ({" "  ...desired.files.filter(() => false).map((file): Action => ({"

plantswap "$P14" "a trailing space in the dependabot yml template" "$FIXEDPOINT" packages/init/src/integrations/dependabot.pure.ts "      interval: weekly" "      interval: weekly "
plantswap "$P14" "the same trailing space fails the fast-lane test too" "$FIXEDTEST" packages/init/src/integrations/dependabot.pure.ts "      interval: weekly" "      interval: weekly "
plantswap "$P14" "a JSON template printed compact, not in the formatter's shape" "$FIXEDPOINT" packages/init/src/integrations/knip.pure.ts "  return formatJson(config);" "  return JSON.stringify(config);"
plantswap "$T8" "the churn check names nothing" "$FIXEDTEST" scripts/template-churn.ts "formatted.get(path)?.text !== entry.text" "false"
plantswap "$T8" "the script formats nothing before it compares" "$FIXEDTEST" scripts/template-fixed-point.ts "oxfmt(['--write', '.'], formatted)" "oxfmt(['--version'], formatted)"
plantswap "$T8" "the step is dropped from the build plan" "$PLAN | grep -q template-fixed-point" harness.config.json '"args": ["run", "-s", "check:templates"],
      "plans": ["build"],' '"args": ["run", "-s", "check:templates"],
      "plans": [],'

plantswap "$T9" "the step is dropped from the build plan" "$PLAN | grep -q update-previous-binary" harness.config.json '"args": ["run", "-s", "smoke:update"],
      "plans": ["build"],' '"args": ["run", "-s", "smoke:update"],
      "plans": [],'
plantswap "$T9" "update never writes the manifest" "$E2E" $UPDATE/write-all.impure.ts "  writeManifestFile(manifestAfter(proposal, ran), context);" "  void manifestAfter(proposal, ran);"
plantswap "$T9" "the bootstrap finds no init commit, so every differing tool file is unknown" "$E2E" $UPDATE/bootstrap.impure.ts "  return commits?.split('\n').find((line) => line !== '');" "  return commits === undefined ? undefined : undefined;"
plantswap "$T9" "the previous commit is one that does not exist" "$E2E" scripts/update-e2e-previous.ts "6ee864a6ba4b49221257de48490be0125d74b876" "0000000000000000000000000000000000000000"
retired "$T9" "the previous tree resolves the current workspaces" "the U6c-6 fix round builds the previous binary from its own lockfile with npm ci, so no workspace links are layered; u6c6-fix plant 'the previous binary is built without its own lockfile install' covers the build"

plantswap "$CM" "the parser rejects schema 1" "$COMPAT" $UPDATE/manifest.pure.ts "  if (raw.schema !== 1) throw" "  if (raw.schema !== 2) throw"
plantswap "$CM" "the parser forgets the labels field" "$COMPAT" $UPDATE/manifest.pure.ts "rejectUnknown(raw, ['schema', 'writer', 'parts', 'labels'], '');" "rejectUnknown(raw, ['schema', 'writer', 'parts'], '');"
plantswap "$CM" "the parser forgets the union policy" "$COMPAT" $UPDATE/manifest.pure.ts "['tool', 'seed', 'union'];" "['tool', 'seed'];"
plantswap "$CM" "the parser forgets the block comment field" "$COMPAT" $UPDATE/manifest.pure.ts "rejectUnknown(raw, ['policy', 'digest', 'comment'], \`\${key}: \`);" "rejectUnknown(raw, ['policy', 'digest'], \`\${key}: \`);"
plantswap "$CM" "the parser forgets pending labels" "$COMPAT" $UPDATE/manifest.pure.ts "  rejectUnknown(raw.labels, ['pending'], 'labels: ');" "  rejectUnknown(raw.labels, [], 'labels: ');"
plantswap "$CM" "an older writer is refused" "$COMPAT" $UPDATE/writer.pure.ts "  compareVersions(parseVersion(writer), parseVersion(binary)) > 0;" "  compareVersions(parseVersion(writer), parseVersion(binary)) !== 0;"
retired "$CM" "every fixture of the current schema is moved to another number" "the manifest-compat-fixtures rule is gone; ARCH-007 manifest-shape-pinned reads frozen real inits, and u6c6-fix plants 'a pinned version has no frozen init' and 'the first manifest frozen init is deleted' cover it"

plantswap "$AD" "the parser gains a manifest field the ADR does not list" "$ADRRULES" $UPDATE/manifest.pure.ts "rejectUnknown(raw, ['schema', 'writer', 'parts', 'labels'], '');" "rejectUnknown(raw, ['schema', 'writer', 'parts', 'labels', 'writtenAt'], '');"
plantswap "$AD" "the parser gains a recorded policy the ADR does not list" "$ADRRULES" $UPDATE/manifest.pure.ts "['tool', 'seed', 'union'];" "['tool', 'seed', 'union', 'pinned'];"
plantswap "$AD" "the decision type gains a decision the ADR does not list" "$DECIDERULE" $UPDATE/decide.types.ts "  | { readonly do: 'leave' };" "  | { readonly do: 'leave' }
  | { readonly do: 'skip' };"
plantswap "$AD" "the policy type gains a policy the ADR does not list" "$DECIDERULE" $UPDATE/part.types.ts "export type Policy = 'tool' | 'seed' | 'union';" "export type Policy = 'tool' | 'seed' | 'union' | 'pin';"
plantswap "$AD" "the schema number moves and the ADR stays" "$ADRRULES" $UPDATE/manifest.types.ts "  readonly schema: 1;" "  readonly schema: 2;"
plantswap "$AD" "the ADR drops a policy the parser reads" "$ADRRULES" .archgate/adrs/ARCH-006-update-manifest-and-ownership-policies.md 'The recorded policies MUST be exactly: `tool`, `seed`, `union`, `kept`.' 'The recorded policies MUST be exactly: `tool`, `seed`, `kept`.'
