#!/usr/bin/env bash
AUDIT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$AUDIT_DIR/.." || exit 9
. "$AUDIT_DIR/lib/plant.sh"
PLANT_FORMAT=vitest
OUT=.audit/u7b-planted-reds.tsv
printf 'rule\tplant\tcheck\tclean_exit\tplanted_exit\tresult\tfailed\tfirst\tassertion\n' > "$OUT"

CIBIN="npx vitest run --project init packages/init/src/integrations/ci-binary.test.ts"
UPDATE="node packages/cli/src/main.ts update --check"
SOURCES="npx vitest run packages/eval/skills/hancrafted-setup/tests/"
PROBE="npx vitest run --project adr packages/adr/src/catalog/rule-context.test.ts"
CORES="NODE_OPTIONS=\"--import \$PWD/.audit/u7b-force-cores.mjs\""
COMPOSE4="FORCE_CORES=4 $CORES npx vitest run --project cli packages/cli/src/lib/compose.test.ts"
COMPOSE16="FORCE_CORES=16 $CORES npx vitest run --project cli packages/cli/src/lib/compose.test.ts"
SLOTS2="FORCE_CORES=2 $CORES npx vitest run --project slots packages/slots/src/pool/slot-pool-disk.test.ts"
W=packages/init/src/integrations/github-ci-workflow.pure.ts
S=packages/init/src/integrations/github-ci-steps.pure.ts
RC=packages/adr/src/catalog/rule-context.test.ts
CT=packages/cli/src/lib/compose.test.ts
SD=packages/slots/src/pool/slot-pool-disk.test.ts
LP=packages/cli/src/lib/lease-pool.impure.ts

R1="U7b with ciBinary set, the generated build job sets up the binary job's pinned bun before hancrafted verify build"
R2="U7b without ciBinary, and in the static and unit jobs, the generated ci.yml sets up no bun"
R3="U7b the repository's ci.yml is what update renders"
R4="U7b the setup skill cites the knowledge entry for the bun-less build job as K83"
R5="U7b the rule-context probe parses archgate's JSON on a machine where CI is set"
R6="U7b the compose and slot-pool tests give the same result on 2, 4 and 16 cores"
R7="U7b a nested verify mutation is granted the lesser of its parent's cpu and its own ceiling"

plantswap "$R1" "the build job is rendered without the bun step" "$CIBIN" "$W" "...(bun ? SETUP_BUN : [])," ""
plantswap "$R1" "the build entry no longer builds with bun" "$CIBIN" "$W" "{ id: 'build', name: 'Build and build tests', plan: 'build', buildsWithBun: true }" "{ id: 'build', name: 'Build and build tests', plan: 'build', buildsWithBun: false }"
plantswap "$R1" "the bun step runs after verify build" "$CIBIN" "$W" "[...setupSteps(archgate, binary), ...(bun ? SETUP_BUN : []), ...steps]" "[...setupSteps(archgate, binary), ...steps, ...(bun ? SETUP_BUN : [])]"
plantswap "$R1" "the shared bun step loses its version" "$CIBIN" "$S" "  \`    bun-version: \${BUN_VERSION}\`,
];" "];"
plantswap "$R2" "every job sets up bun when ciBinary is set" "$CIBIN" "$W" "bun: buildsWithBun && binary !== undefined," "bun: binary !== undefined,"
plantswap "$R2" "the build job sets up bun without ciBinary" "$CIBIN" "$W" "bun: buildsWithBun && binary !== undefined," "bun: buildsWithBun,"
plantswap "$R3" "the committed ci.yml lacks the bun step" "$UPDATE" ".github/workflows/ci.yml" "      - name: Set up bun
        uses: oven-sh/setup-bun@0c5077e51419868618aeaa5fe8019c62421857d6 # v2.2.0
        with:
          bun-version: 1.3.14
      - name: Build and build tests" "      - name: Build and build tests"
plantswap "$R4" "sources.md drops the K83 row" "$SOURCES" "packages/eval/skills/hancrafted-setup/references/sources.md" "| K83 | The generated CI build job has no bun when ciBinary builds with bun | compiled |
" ""
plantswap "$R5" "the probe asks for no output format" "$PROBE" "$RC" "['check', '--output', 'json']" "['check']"
plantswap "$R5" "the probe asks for no output format and pins no CI (the runner's CI=true)" "CI=true $PROBE" "$RC" "    stdout = execFileSync(binary, ['check', '--output', 'json'], {
      cwd: root,
      encoding: 'utf8',
      env: { ...process.env, CI: 'true' },
      stdio: ['ignore', 'pipe', 'ignore'],
    });" "    stdout = execFileSync(binary, ['check'], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });"
plantswap "$R6" "the nested-mutation helper runs on the host's cores (4, as on the runner)" "$COMPOSE4" "$CT" "machine: { ...real.machine, cores, variables," "machine: { ...real.machine, variables,"
plantswap "$R6" "the slot-pool disk tests run on the host's cores (2)" "$SLOTS2" "$SD" "machine: { ...real.machine, cores: 8, stateDirectory," "machine: { ...real.machine, stateDirectory,"
plantswap "$R7" "a nested request keeps its own ceiling with no parent cap (7 on 8 cores under a parent of 4)" "$COMPOSE4" "$LP" "const maximum = Math.min(request.maximum, parentCpu);" "const maximum = request.maximum;"
plantswap "$R7" "a nested request takes its parent's cpu over its own ceiling (4 on 4 cores under a parent of 4)" "$COMPOSE4" "$LP" "const maximum = Math.min(request.maximum, parentCpu);" "const maximum = parentCpu;"
