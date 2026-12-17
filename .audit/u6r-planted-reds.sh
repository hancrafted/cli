#!/usr/bin/env bash
AUDIT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$AUDIT_DIR/.." || exit 9
. "$AUDIT_DIR/lib/plant.sh"
PLANT_FORMAT=plain
OUT=.audit/u6r-planted-reds.tsv
printf 'rule\tplant\tcheck\tclean_exit\tplanted_exit\tresult\n' > "$OUT"

I=packages/init/src
VERSIONS="npx vitest run --project init $I/integrations/vitest-versions.test.ts"
MUTATION="npx vitest run --project init $I/integrations/mutation.test.ts"
DEVDEPS="npx vitest run --project init $I/update/devdeps.test.ts"
APPLY="npx vitest run --project init $I/apply/apply.test.ts"
INIT="npx vitest run --project init $I/command/init-existing.test.ts"
UPDATE="npx vitest run --project init $I/update/update-command.test.ts"
SEMVER="npx vitest run --project init $I/apply/semver-range.test.ts"
SIGNALS="npx vitest run packages/eval/skills/hancrafted-setup/tests/signals.test.ts"
L=$I/apply/locked-specs.pure.ts

R1="U6r vitest and mutation ship vite, vitest and coverage-v8 at ranges, from one constant"
R2="U6r the shipped ranges hold the versions this repository installs, and vite's is vitest's peer range"
R3="U6r a ranged spec stays an add-only union part; only a single ~ or ^ comparator is a tool part"
R4="U6r a union range the lock holds inside is installed at the locked version, so no locked version moves"
R5="U6r a version the root package.json declares outside the range is left as is, with a keep note in init and update"
R6="U6r a transitive version outside the range does not block the install of the range"

plantswap "$R1" "mutation installs bare vite" "$MUTATION" "$I/integrations/mutation.pure.ts" "\`\${TYPE_AWARE_PACKAGE}@\${FALLOW_VERSION}\`, VITE_DEPENDENCY]" "\`\${TYPE_AWARE_PACKAGE}@\${FALLOW_VERSION}\`, 'vite']"
plantswap "$R1" "mutation installs bare vite (the specs disagree)" "$VERSIONS" "$I/integrations/mutation.pure.ts" "\`\${TYPE_AWARE_PACKAGE}@\${FALLOW_VERSION}\`, VITE_DEPENDENCY]" "\`\${TYPE_AWARE_PACKAGE}@\${FALLOW_VERSION}\`, 'vite']"
plantswap "$R1" "vitest installs bare vitest" "$VERSIONS" "$I/integrations/vitest.pure.ts" "dev: [\`vitest@\${VITEST_RANGE}\`," "dev: ['vitest',"
plantswap "$R1" "vitest installs bare coverage-v8" "$VERSIONS" "$I/integrations/vitest.pure.ts" "\`@vitest/coverage-v8@\${VITEST_RANGE}\`" "'@vitest/coverage-v8'"
plantswap "$R1" "vitest installs bare vite" "$VERSIONS" "$I/integrations/vitest.pure.ts" "\`@vitest/coverage-v8@\${VITEST_RANGE}\`, VITE_DEPENDENCY]" "\`@vitest/coverage-v8@\${VITEST_RANGE}\`, 'vite']"
plantswap "$R2" "the vitest range moves above the installed 5.1.2" "$VERSIONS" "$I/integrations/vitest.pure.ts" "VITEST_RANGE = '>=5.1.2 <5.2.0'" "VITEST_RANGE = '>=5.1.3 <5.2.0'"
plantswap "$R2" "the vite range drops the installed major" "$VERSIONS" "$I/integrations/vitest.pure.ts" "VITE_RANGE = '^6.4.0 || ^7.0.0 || ^8.0.0'" "VITE_RANGE = '^6.4.0 || ^7.0.0'"
plantswap "$R2" "the vite range drifts from vitest's peer range" "$VERSIONS" "$I/integrations/vitest.pure.ts" "VITE_RANGE = '^6.4.0 || ^7.0.0 || ^8.0.0'" "VITE_RANGE = '^7.0.0 || ^8.0.0'"
plantswap "$R3" "any ~ or ^ prefix is a tool part again" "$DEVDEPS" "$I/update/devdeps.pure.ts" "const RANGE = /^[~^]\\d+\\.\\d+\\.\\d+(?:[-+][0-9A-Za-z.+-]*)?\$/;" "const RANGE = /^[~^]/;"
plantswap "$R3" "any ~ or ^ prefix is a tool part again (shipped parts)" "$VERSIONS" "$I/update/devdeps.pure.ts" "const RANGE = /^[~^]\\d+\\.\\d+\\.\\d+(?:[-+][0-9A-Za-z.+-]*)?\$/;" "const RANGE = /^[~^]/;"
plantswap "$R4" "the install step ignores the lock" "$APPLY" "$I/apply/apply-commands.impure.ts" "const dev = lockedSpecs(planned, lockedState(session.ports.fs, session.cwd));" "const dev = planned;"
plantswap "$R4" "the install step ignores the lock (init)" "$INIT" "$I/apply/apply-commands.impure.ts" "const dev = lockedSpecs(planned, lockedState(session.ports.fs, session.cwd));" "const dev = planned;"
plantswap "$R4" "the install step ignores the lock (update)" "$UPDATE" "$I/apply/apply-commands.impure.ts" "const dev = lockedSpecs(planned, lockedState(session.ports.fs, session.cwd));" "const dev = planned;"
plantswap "$R4" "an in-range lock installs the range, and npm takes the newest" "$APPLY" "$L" "if (satisfies(version, range)) return { kind: 'locked', name, version };" "if (satisfies(version, range)) return { kind: 'asShipped' };"
plantswap "$R4" "an in-range lock installs the range (update)" "$UPDATE" "$L" "if (satisfies(version, range)) return { kind: 'locked', name, version };" "if (satisfies(version, range)) return { kind: 'asShipped' };"
retired "$R4" "a nested lock entry counts as the root's" "equivalent mutant: a nested key such as foo/node_modules/vite never equals a package name, so the filter was dead and is deleted"
plantswap "$R4" "a caret on 0.x allows the next minor" "$SEMVER" "$I/apply/semver-range.pure.ts" "if (major > 0 || minor === undefined) return between(lowest, at(major + 1));" "if (true) return between(lowest, at(major + 1));"
plantswap "$R5" "a declared version outside the range is installed over" "$APPLY" "$L" "return declared.has(name) ? { kind: 'declaredOutside', name, version, range } : { kind: 'asShipped' };" "return { kind: 'asShipped' };"
plantswap "$R5" "init prints no keep note" "$INIT" "$I/command/init-command.impure.ts" "    ...keepNotes(installs, lockedState(ports.fs, cwd)),
" ""
plantswap "$R5" "update prints no keep note" "$UPDATE" "$I/update/propose.impure.ts" "  return keepNotes(shipped.filter(isDevDependency).map(installSpec), lockedState(ports.fs, cwd));" "  return [];"
plantswap "$R5" "the keep note drifts from the setup skill's signal" "$SIGNALS" "$L" "the range hancrafted ships; it is left as is." "the shipped range; left as is."
plantswap "$R5" "only devDependencies count as declared" "$APPLY" "$L" "const DECLARING_FIELDS = ['devDependencies', 'dependencies', 'optionalDependencies', 'peerDependencies'] as const;" "const DECLARING_FIELDS = ['devDependencies'] as const;"
plantswap "$R6" "a transitive version outside the range blocks the install" "$APPLY" "$L" "return declared.has(name) ? { kind: 'declaredOutside', name, version, range } : { kind: 'asShipped' };" "return { kind: 'declaredOutside', name, version, range };"
plantswap "$R6" "a transitive version outside the range blocks the install (update)" "$UPDATE" "$L" "return declared.has(name) ? { kind: 'declaredOutside', name, version, range } : { kind: 'asShipped' };" "return { kind: 'declaredOutside', name, version, range };"
