#!/usr/bin/env bash
AUDIT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$AUDIT_DIR/.." || exit 9
. "$AUDIT_DIR/lib/plant.sh"
PLANT_FORMAT=plain
OUT=.audit/u5c1-fix-planted-reds.tsv
[ -n "${APPEND:-}" ] || printf 'rule\tplant\tcheck\tclean_exit\tplanted_exit\tresult\n' > "$OUT"
revert() {
  git checkout -q HEAD -- .
  git clean -qfd packages scripts .archgate >/dev/null
}

INIT=packages/init/src/integrations
PACKS=packages/adr/packs/adrs
VERIFY=packages/verify/src
H=packages/eval/evals/harness
RUBRIC=packages/eval/evals/skills/refine/graders/llm-judge/asks-update-or-another-concern/rubric.test.ts
SYNC='node packages/cli/src/main.ts adr sync >/dev/null'
LINT='npx oxlint --type-aware .'
ARCH='npx archgate check'
write() { printf 'printf %q > %q' "$2" "$1"; }
cut_block() { printf "python3 -c %q %q %q %q" 'import sys,re
p,start,end=sys.argv[1:4]
s=open(p).read()
i=s.index(start); j=s.index(end,i)
open(p,"w").write(s[:i]+s[j:])' "$1" "$2" "$3"; }

plantswap "1 fast config skips live files" "init's fast config no longer excludes live files" \
  "npx vitest run --project init src/integrations/vitest.test.ts" \
  $INIT/vitest.pure.ts "const LANE_GLOBS = ['**/*.slow.test.ts', '**/*.build.test.ts', LIVE_GLOB];" "const LANE_GLOBS = ['**/*.slow.test.ts', '**/*.build.test.ts'];"
plantswap "1 live lane refuses without opt-in" "the rendered live guard lets any run start" \
  "npx vitest run --project init src/integrations/vitest.test.ts" \
  $INIT/vitest.pure.ts "if (env.\${LIVE_VARIABLE} !== '1') {" "if (env.\${LIVE_VARIABLE} === 'never') {"
plantswap "1 live lane has a script" "init renders no test:live script" \
  "npx vitest run --project init src/integrations/vitest.test.ts" \
  $INIT/vitest.pure.ts "            'test:live': 'vitest run --config vitest.live.config.ts',"$'\n' ""
plantswap "1 fallow takes the live files" "the live setup is no unzoned root file" \
  "npx vitest run --project init src/integrations/fallow.test.ts" \
  $INIT/fallow.pure.ts "  'vitest.live.setup.ts',"$'\n'"];" "];"
plantswap "1 fallow takes the live files" "the live setup is no fallow entry point" \
  "npx vitest run --project init src/integrations/fallow.test.ts" \
  $INIT/fallow.pure.ts "      'vitest.live.setup.ts',"$'\n' ""
plantswap "1 HMOD-002 counts .live.test" "HMOD-002 drops the live lane suffix" \
  "$SYNC && npx vitest run --project archgate .archgate/adrs/HMOD-002-file-classifiers-and-names.rules.test.ts" \
  $PACKS/HMOD-002-file-classifiers-and-names.rules.ts "|build\\\\.test|live\\\\.test)" "|build\\\\.test)"

plantswap "2 no fast block from a live file" "a fast file draws blocks from its live sibling" \
  "$SYNC && npx vitest run --project archgate .archgate/adrs/HTEST-002-test-shape.rules.test.ts" \
  $PACKS/HTEST-002-test-shape.rules.ts "  '': ['.slow']," "  '': ['.slow', '.live'],"
plantswap "2 no slow block from a live file" "a slow file draws blocks from its live sibling" \
  "$SYNC && npx vitest run --project archgate .archgate/adrs/HTEST-002-test-shape.rules.test.ts" \
  $PACKS/HTEST-002-test-shape.rules.ts "  '.slow': ['']," "  '.slow': ['', '.live'],"
plantswap "2 fast never leans on build" "a fast file draws blocks from its build sibling" \
  "$SYNC && npx vitest run --project archgate .archgate/adrs/HTEST-002-test-shape.rules.test.ts" \
  $PACKS/HTEST-002-test-shape.rules.ts "  '': ['.slow']," "  '': ['.slow', '.build'],"
plantswap "2 a live file draws from its siblings" "a live file draws only from itself" \
  "$SYNC && npx vitest run --project archgate .archgate/adrs/HTEST-002-test-shape.rules.test.ts" \
  $PACKS/HTEST-002-test-shape.rules.ts "  '.live': ['', '.slow', '.build']," "  '.live': [],"
plant "2 rubric fast suite has a failure case" "rubric.test.ts loses its failure block" "$ARCH" \
  "$(cut_block $RUBRIC "describe('failure cases'" "describe('edge cases'")"
plant "2 export slow suite has a success case" "export.slow.test.ts loses its success block" "$ARCH" \
  "$(cut_block $H/phoenix/export.slow.test.ts "describe('success cases'" "describe('failure cases'")"
plantswap "2 export slow success case exports a run" "export.ts names another run in its output" \
  "npx vitest run --config vitest.slow.config.ts --project eval phoenix/export.slow.test.ts" \
  $H/phoenix/export.ts 'spans of run ${stored.runId}' 'spans of run ${skill}'

plantswap "3 stale node_modules refused" "a missing install lock reads as fresh" \
  "npx vitest run --project verify src/facts/install-drift.test.ts" \
  $VERIFY/facts/install-drift.pure.ts "if (installed === undefined) return true;" "if (installed === undefined) return false;"
plantswap "3 stale node_modules refused" "an installed version is not compared" \
  "npx vitest run --project verify src/facts/install-drift.test.ts" \
  $VERIFY/facts/install-drift.pure.ts "const COMPARED_FIELDS = ['version', 'resolved', 'link'] as const;" "const COMPARED_FIELDS = ['resolved', 'link'] as const;"
plantswap "3 stale node_modules refused" "preflight ignores a stale install" \
  "npx vitest run --project verify src/plan/preflight.test.ts src/facts/checkout-facts.test.ts" \
  $VERIFY/plan/preflight.pure.ts "facts.nodeModules === 'stale'" "facts.nodeModules === 'directory' && facts.coreBare && false"
plantswap "3 the hook worktree sees the install lock" "the worktree skips node_modules/.package-lock.json" \
  "npx vitest run --project verify src/snapshot/hook-commit.test.ts" \
  $VERIFY/snapshot/worktree.impure.ts "!name.startsWith('.') || name === INSTALL_LOCK" "!name.startsWith('.')"
plant "3 stale node_modules refused" "package-lock.json names another vitest than node_modules holds" \
  "node packages/cli/src/main.ts verify commit" \
  "$(node_edit package-lock.json "p.packages['node_modules/vitest'].version='0.0.0'")"

plantswap "4 eval fast lane skips slow and live" "the eval exclude covers evals only" \
  "npx vitest run --project tooling scripts/vitest-configs.test.ts" \
  vitest.config.ts "exclude: [...configDefaults.exclude, '**/*.slow.test.ts', '**/*.live.test.ts']," "exclude: [...configDefaults.exclude, 'evals/**/*.slow.test.ts', 'evals/**/*.live.test.ts'],"
plantswap "4 eval slow lane takes skills" "the eval slow lane includes evals only" \
  "npx vitest run --project tooling scripts/vitest-configs.test.ts" \
  vitest.slow.config.ts "include: ['evals/**/*.slow.test.ts', 'skills/**/*.slow.test.ts']," "include: ['evals/**/*.slow.test.ts'],"

plant "5 a skill script imports only its own skill" "a new skill imports a refine script" "$LINT" \
  "mkdir -p packages/eval/skills/zz && $(write packages/eval/skills/zz/probe.ts $'import { home } from \'../refine/scripts/test-helpers.ts\';\nexport const probe = home;\n')"
plant "5 a skill script imports only its own skill" "refine re-exports from another skill" "$LINT" \
  "$(write packages/eval/skills/refine/scripts/probe.ts $'export * from \'../../drive/scripts/home.ts\';\n')"
plantswap "5 a skill script imports only its own skill" "the rule compares no skill names" \
  "npx vitest run --project tooling scripts/oxlint-import-rules.test.ts" \
  scripts/oxlint-import-rules.ts "if (target !== undefined && target !== own)" "if (target !== undefined && target === own)"

plant "6 path.resolve banned by member access" "a kernel file calls path.resolve on a default import" "$LINT" \
  "$(write packages/kernel/src/probe.ts $'import path from \'node:path\';\nexport const probe = path.resolve(\'a\');\n')"
plant "6 path.resolve banned by member access" "a harness core file calls resolve on a namespace import" "$LINT" \
  "$(write $H/probe.ts $'import * as p from \'node:path\';\nexport const probe = p.resolve(\'a\');\n')"
plantswap "6 path.resolve banned by member access" "proof.ts goes back to path.resolve" "$LINT" \
  $H/proof.ts "? path.join(skillFolder, assertion.value.slice(FILE_PREFIX.length))" "? path.resolve(skillFolder, assertion.value.slice(FILE_PREFIX.length))"
