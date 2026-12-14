#!/usr/bin/env bash
AUDIT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$AUDIT_DIR/.." || exit 9
. "$AUDIT_DIR/lib/plant.sh"
PLANT_FORMAT=plain
OUT=.audit/u6a-fix-planted-reds.tsv
[ -n "${APPEND:-}" ] || printf 'rule\tplant\tcheck\tclean_exit\tplanted_exit\tresult\n' > "$OUT"

revert() {
  git reset -q
  git checkout -q HEAD -- .
  git clean -qfd packages scripts >/dev/null
}

HARNESS=packages/eval/evals/harness
BUILD=packages/init/src/plan/build-plan.pure.ts
MIRROR=scripts/adopter-eval-mirror.ts
INIT_TEST="npx vitest run --project init packages/init/src/integrations/eval.test.ts"
STANDALONE="npx vitest run --project eval $HARNESS/skills-standalone.test.ts"
MIRROR_TEST="npx vitest run scripts/adopter-eval-mirror.test.ts"
FORMAT="npx oxfmt --check packages/eval/skills packages/eval/evals/skills"
LINT="npx oxlint packages/eval/skills"
BUILDBIN="npm run -s gen:embedded >/dev/null && npm run -s build:bin >/dev/null"
DEAD="NO_PROXY=127.0.0.1,localhost HTTPS_PROXY=http://127.0.0.1:9 HTTP_PROXY=http://127.0.0.1:9 https_proxy=http://127.0.0.1:9 http_proxy=http://127.0.0.1:9"
ADOPTER="$BUILDBIN && node scripts/adopter-eval.ts dist/hancrafted"
OFFLINE="$BUILDBIN && env $DEAD node scripts/adopter-eval.ts dist/hancrafted"
PARITY="npx vitest run scripts/oxfmt-adopter-parity.test.ts"
COLD="$BUILDBIN && env $DEAD ADOPTER_EVAL_MIRROR=\$(mktemp -d) node scripts/adopter-eval.ts dist/hancrafted 2>&1 | grep -q 'mirror could not be warmed.*git clone --mirror https://github.com/'"
SKILL=packages/eval/skills/refine/scripts/paths.test.ts

plantswap 'adopter tsc covers graders' 'the eval integration leaves tsc on src alone' "$INIT_TEST" \
  $BUILD 'has(input, '"'eval'"') ? [...BASE_INCLUDE, ...EVAL_INCLUDE] : BASE_INCLUDE' 'BASE_INCLUDE'
plantswap 'adopter tsc covers graders' 'the eval include loses skills' "$INIT_TEST" \
  $BUILD "const EVAL_INCLUDE = ['evals', 'skills'];" "const EVAL_INCLUDE = ['evals'];"
plantswap 'adopter tsc covers graders' 'a fresh adopter tsc no longer sees a type error in the example grader' "$ADOPTER" \
  $BUILD "const EVAL_INCLUDE = ['evals', 'skills'];" "const EVAL_INCLUDE: string[] = [];"
plantswap 'skill folders stand alone' 'every project gets the eval include' "$INIT_TEST" \
  $BUILD 'has(input, '"'eval'"') ? [...BASE_INCLUDE, ...EVAL_INCLUDE] : BASE_INCLUDE' '[...BASE_INCLUDE, ...EVAL_INCLUDE]'

plant 'skill imports stay in the skill' 'a relative import escapes into the harness' "$STANDALONE" \
  "printf \"import { isRecord } from '../../../evals/harness/guards.pure.ts';\\n\" >> $SKILL"
plant 'skill imports stay in the skill' 'a side-effect import escapes' "$STANDALONE" \
  "printf \"import '../../../evals/harness/guards.pure.ts';\\n\" >> $SKILL"
plant 'skill imports stay in the skill' 'a dynamic import escapes' "$STANDALONE" \
  "printf \"export const lazy = import('../../../evals/harness/guards.pure.ts');\\n\" >> $SKILL"
plant 'skill imports stay in the skill' 'a package an adopter lacks' "$STANDALONE" \
  "printf \"import { z } from 'zod';\\n\" >> $SKILL"
plantswap 'skill imports stay in the skill' 'the check lets any relative import through' "$STANDALONE" \
  $HARNESS/skills-standalone.test.ts "if (resolved !== undefined && insideFolder(own, resolved)) return [];" "if (resolved !== undefined) return [];"

plantswap 'skills format for adopters' 'the import-sorting override no longer covers the skills' "$PARITY" \
  .oxfmtrc.json '"files": ["packages/eval/skills/**", "packages/eval/evals/skills/**"]' '"files": ["packages/eval/none/**"]'
plantswap 'skills format for adopters' 'the override covers the skills but not the suites' "$PARITY" \
  .oxfmtrc.json '"files": ["packages/eval/skills/**", "packages/eval/evals/skills/**"]' '"files": ["packages/eval/skills/**"]'
plantswap 'skills format for adopters' 'the override sorts with options other than init writes' "$PARITY" \
  .oxfmtrc.json '"sortImports": {}' '"sortImports": { "newlinesBetween": false }'
plant 'skills format for adopters' 'an unsorted import lands in a refine script test' "$FORMAT" \
  "printf \"import { z } from 'vitest';\\nimport { a } from './a.ts';\\nimport { b } from 'node:path';\\n\" >> $SKILL"

plantswap 'offline adopter check' 'init reads the global git config again' "$OFFLINE" \
  $MIRROR 'environment: { GIT_CONFIG_GLOBAL: config }' "environment: {}"
plantswap 'offline adopter check' 'the config routes a different host' "$MIRROR_TEST" \
  $MIRROR 'insteadOf = ${GITHUB}' 'insteadOf = https://gitlab.com/'
plantswap 'offline adopter check' 'the mirror is never fetched, so the warm step passes with nothing' "$COLD" \
  $MIRROR 'if (await holds(repository, commit)) return undefined;' 'return undefined;'
plantswap 'offline adopter check' 'a failed warm-up is not reported' "$COLD" \
  scripts/adopter-eval.ts 'console.log(`adopter eval: ${mirror.report}`);' 'void mirror.report;'
plant 'skill helpers zone' 'a new skill script importing a builtin, with the zone back on refine only' "$LINT" \
  "mkdir -p packages/eval/skills/other/scripts && printf \"import { readFileSync } from 'node:fs';\\nexport const read = readFileSync;\\n\" > packages/eval/skills/other/scripts/read.ts && perl -pi -e 's#packages/eval/skills/\\*/scripts/\\*\\*#packages/eval/skills/refine/scripts/test-helpers.ts#' .oxlintrc.json"

DRIFT="node scripts/gen-fallowrc.ts --check"
FALLOWCFG="npx vitest run scripts/fallow-config.test.ts"
plant 'skill helpers zone keeps its ban' 'the zone stops declaring itself pure' "$DRIFT" \
  "node -e \"const fs=require('fs');const f='harness.config.json';const p=JSON.parse(fs.readFileSync(f));delete p.zoneGlobs['eval:skill-helpers'].pure;fs.writeFileSync(f,JSON.stringify(p,null,2)+'\\\\n')\""
plantswap 'skill helpers zone keeps its ban' 'calleesOf ignores the pure flag' "$FALLOWCFG" \
  scripts/fallow-config.ts 'entry.parent !== undefined || zones[entry.name].pure === true' 'entry.parent !== undefined'
plantswap 'skill helpers zone keeps its ban' 'calleesOf infers the ban from wildcard-less globs again' "$FALLOWCFG" \
  scripts/fallow-config.ts 'zones[entry.name].pure === true' "entry.patterns.every((glob) => !glob.includes('*'))"
