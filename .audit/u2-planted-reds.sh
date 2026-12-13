#!/usr/bin/env bash
cd ~/Developer/cli || exit 9
OUT=.audit/u2-planted-reds.tsv
printf 'rule\tplant\tcheck\tclean_exit\tplanted_exit\tresult\n' > "$OUT"
revert() { git checkout -q -- packages package.json harness.config.json .archgate; git clean -qfd packages >/dev/null; }
plant() {
  local rule="$1" what="$2" check="$3" doit="$4"
  bash -c "$check" >/dev/null 2>&1; local clean=$?
  bash -c "$doit"
  local log; log=$(bash -c "$check" 2>&1); local planted=$?
  revert
  local v=RED; [ "$clean" -ne 0 ] && v=DIRTY-BASELINE; [ "$planted" -eq 0 ] && v=STAYED-GREEN
  local failed; failed=$(printf '%s' "$log" | grep -o 'FAIL in [a-z, -]*' | head -1)
  printf '%s\t%s\t%s\t%s\t%s\t%s\n' "$rule" "$what" "$check" "$clean" "$planted" "$v${failed:+ ($failed)}" | tee -a "$OUT"
}
TS='npx tsc -p tsconfig.json'; OX='npx oxlint --type-aware'; FA='npx fallow architecture'; AG='npx archgate check'
V=packages/verify/src
plant '9 host adapter matches kernel port' 'rename Fs.read to readText in nodeFs only' "$TS" "sed -i '' 's/^  read(path) {/  readText(path) {/' packages/host/src/node-fs.ts"
plant '9 host adapter matches kernel port' 'rename Fs.read to readText in memoryFs only' "$TS" "sed -i '' 's/read: (path) => readText/readText: (path) => readText/' packages/host/src/memory-fs.ts"
plant '10 spawn carries environment' 'proc.run without environment in git-facts' "$TS" "sed -i '' 's/cwd, environment, output: .capture. });/cwd, output: \"capture\" });/' $V/facts/git-facts.impure.ts"
plant '22 pool off grants maximum' 'unboundedPool grants minimum' 'npx vitest run --project cli' "sed -i '' 's/request.maximum : 0/request.minimum : 0/' packages/cli/src/unbounded-pool.impure.ts"
plant '11 no step outside a lease (type half)' 'call execStep without a lease' "$TS" "sed -i '' 's/execStep(step, lease, context)/execStep(step, context)/' $V/schedule/run-plan.impure.ts"
plant '1 builtin import outside host' 'node:fs in verify shell' "$OX" "printf \"import { readFileSync } from 'node:fs';\nexport const plantedRead = readFileSync;\n\" >> $V/facts/config.impure.ts"
plant '3 package edge' 'verify imports host outside a test' "$FA" "printf \"import { nodeIo } from '@hancrafted/host';\nexport const plantedIo = nodeIo;\n\" >> $V/index.ts"
plant '3 package edge' 'verify zone allows host (ARCH-003 rule)' "$AG" "node -e \"const fs=require('fs');const h=JSON.parse(fs.readFileSync('harness.config.json'));h.zoneGlobs.verify.allow.push('host');fs.writeFileSync('harness.config.json',JSON.stringify(h,null,2)+'\n')\""
plant '8 pure file reads no clock' 'Date.now in plans.pure.ts' "$OX" "printf 'export const plantedNow = () => Date.now();\n' >> $V/plan/plans.pure.ts"
plant '8 pure file reads no clock' 'Date.now in plans.pure.ts (fallow)' "$FA" "printf 'export const plantedNow = () => Date.now();\n' >> $V/plan/plans.pure.ts"
plant 'quirk: step stdin closed' 'nodeProc leaves stdin open without input' 'npx vitest run --project host src/node-proc.test.ts --testTimeout=3000' "sed -i '' \"s/request.input === undefined ? 'ignore' : 'pipe'/'pipe'/\" packages/host/src/node-proc.ts"
G='npm run -s gate'
plant 'gate: typecheck' 'type error' "$G" "printf \"export const plantedType: number = 'x';\\n\" >> packages/cli/src/execute.ts"
plant 'gate: format' 'unformatted line' "$G" "printf 'export const   plantedFormat=1\n' >> packages/cli/src/execute.ts"
plant 'gate: lint' 'unnecessary assertion' "$G" "printf 'export const plantedCast = (value: number): number => value as number;\n' >> packages/cli/src/execute.ts"
plant 'gate: boundaries' 'verify imports host' "$G" "printf \"import { nodeIo } from '@hancrafted/host';\nexport const plantedIo = nodeIo;\n\" >> $V/index.ts"
plant 'gate: archgate' 'prose comment' "$G" "printf '// explains the next line\nexport const plantedComment = 1;\n' >> packages/cli/src/execute.ts"
plant 'gate: test' 'docs matcher breaks change-kind' "$G" "sed -i '' \"s#'\\*\\*/\\*.md'#'**/*.mdx'#\" $V/plan/change-kind.pure.ts"
plant 'gate: build-bin' 'build:bin points at a missing entry' "$G" "sed -i '' 's#--compile packages/cli/src/main.ts#--compile packages/cli/src/nope.ts#' package.json"
plant 'gate: parity-markdown' 'parity points at /usr/bin/true' "$G" "sed -i '' 's#scripts/parity-markdown.ts\"#scripts/parity-markdown.ts /usr/bin/true\"#' package.json"
plant 'gate: fallow dead-code (extra step)' 'unused export' "$G" "printf 'export const plantedUnused = 1;\n' >> $V/plan/plan-names.pure.ts"
npm run -s build:bin >/dev/null 2>&1
