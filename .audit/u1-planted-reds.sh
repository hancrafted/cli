#!/usr/bin/env bash
# Plant one violation per U1 rule, run its check, expect non-zero, revert.
cd ~/Developer/cli || exit 9
OUT=/private/tmp/claude-501/s/505101373360/scratchpad/planted/results.tsv
printf 'rule\tcheck\tclean_exit\tplanted_exit\tverdict\n' > "$OUT"
BS=packages/markdown/src/packages/body-structure-harness
PURE=$BS/lib/validate/section-faults.pure.ts
revert() { git checkout -q -- . ; git clean -qfd packages scripts >/dev/null; }
plant() { # rule, check-cmd, plant-cmd
  local rule="$1" check="$2" doit="$3"
  bash -c "$check" >/dev/null 2>&1; local clean=$?
  bash -c "$doit"
  bash -c "$check" >/dev/null 2>&1; local planted=$?
  revert
  local v=RED; [ "$clean" -ne 0 ] && v=DIRTY-BASELINE; [ "$planted" -eq 0 ] && v=STAYED-GREEN
  printf '%s\t%s\t%s\t%s\t%s\n' "$rule" "$check" "$clean" "$planted" "$v" | tee -a "$OUT"
}
OX='npx oxlint --type-aware'; FA='npx fallow architecture'; TS='npx tsc -p tsconfig.json'; AG='npx archgate check'
plant '1 builtin import outside host' "$OX" "printf \"import { readFileSync } from 'node:fs';\nexport const plantedRead = readFileSync;\n\" >> $BS/check.ts"
plant '2 process global outside entry' "$OX" "printf 'export const plantedExit = process.exitCode;\n' >> packages/cli/src/lib/execute.impure.ts"
plant '3 forbidden package edge (import)' "$FA" "printf \"import { nodeIo } from '@hancrafted/host';\nexport const plantedIo = nodeIo;\n\" >> $BS/check.ts"
plant '3 forbidden package edge (package.json)' "$AG" "node -e \"const f='packages/markdown/package.json',p=require('./'+f);p.dependencies['@hancrafted/host']='*';require('fs').writeFileSync(f,JSON.stringify(p,null,2)+'\n')\""
plant '4 deep import into another package' "$TS" "printf \"import { createMarkdownCommand as planted } from '@hancrafted/markdown/src/packages/cli/index.ts';\nexport const plantedDeep = planted;\n\" >> packages/cli/src/lib/compose.impure.ts"
plant '5 Module imports another Module' "$FA" "printf \"import { frontmatterModule } from '../frontmatter-harness/module.ts';\nexport const plantedModule = frontmatterModule;\n\" >> $BS/check.ts"
plant '7 cycle kernel -> host' "$FA" "printf \"import type { nodeIo } from '@hancrafted/host';\nexport type PlantedCycle = typeof nodeIo;\n\" >> packages/kernel/src/lib/command.types.ts"
plant '8 Date.now in pure file (oxlint)' "$OX" "printf 'export const plantedNow = () => Date.now();\n' >> $PURE"
plant '8 Date.now in pure file (fallow)' "$FA" "printf 'export const plantedNow = () => Date.now();\n' >> $PURE"
plant '14 31-line function' "$OX" "node -e \"const b=Array.from({length:31},(_,i)=>'  const v'+i+' = '+i+';').join('\n');require('fs').appendFileSync('$BS/check.ts','export function plantedLong(): number {\n'+b+'\n  return v0;\n}\n')\""
plant '15 unused export (knip)' 'npx knip' "printf 'export function plantedUnused(): number {\n  return 1;\n}\n' >> $PURE"
plant '15 unused export (fallow dead-code)' 'npx fallow dead-code' "printf 'export function plantedUnused(): number {\n  return 1;\n}\n' >> $PURE"
plant '17 CommandName without a package' "$TS" "sed -i '' \"s/export type CommandName = 'markdown';/export type CommandName = 'markdown' | 'doctor';/\" packages/kernel/src/lib/command.types.ts"
plant '18 suppression directive' "$AG" "printf '// oxlint-disable-next-line\nexport const plantedSuppressed = 1;\n' >> packages/cli/src/lib/execute.impure.ts"
plant '18 prose comment' "$AG" "printf '// explains the next line\nexport const plantedComment = 1;\n' >> packages/cli/src/lib/execute.impure.ts"
plant '19 file in no zone' "$FA" "printf 'export const plantedStray = 1;\n' > packages/kernel/src/stray.ts"
plant '13 binary behaves like source' 'npm run -s build:bin && npm run -s parity:markdown' "printf \"export const plantedBanner = 'x';\n\" >/dev/null; sed -i '' \"s/if (stdout !== '') io.out(stdout);/if (stdout !== '') io.out(stdout + ' ');/\" packages/markdown/src/packages/cli/index.ts"
C=packages/markdown/fixtures/conformance; CONF='npx vitest run --project markdown packages/markdown/src/packages/cli/tests/conformance.test.ts'
FQ=$C/body-structure/docs/maxCount__step-range
GOVERNED_CASE="mkdir -p \$D && printf 'frontmatter:\n  rules:\n    - ruleId: a\n      folders: [docs/]\n      intent: x\n      fields:\n        title: { presence: required }\n' > \$D/markdown-harness.config.yaml && printf '# bad\n' > \$D/bad.md"
plant 'R1 floating promise (type-aware)' "$OX" "printf 'export async function plantedAsync(): Promise<number> {\n  return 1;\n}\nexport function plantedFloat(): void {\n  plantedAsync();\n}\n' >> packages/cli/src/lib/execute.impure.ts"
plant 'R1 unnecessary type assertion (type-aware)' "$OX" "printf 'export const plantedCast = (value: number): number => value as number;\n' >> packages/cli/src/lib/execute.impure.ts"
plant 'R1 correctness category (use-isnan)' "$OX" "printf 'export const plantedNaN = (value: number): boolean => value === Number.NaN;\n' >> packages/cli/src/lib/execute.impure.ts"
plant 'R2 folder with only expected-governance.json' "$CONF" "D=$C/planted-only-governance; $GOVERNED_CASE && printf '{\"governed\":[],\"ungoverned\":[]}\n' > \$D/expected-governance.json"
plant 'R2 folder with a misspelled expected file only' "$CONF" "D=$C/planted-typo; $GOVERNED_CASE && printf '{}\n' > \$D/expected-chek.json"
plant 'R2 misspelled expected file beside valid ones' "$CONF" "cp $FQ/expected-check.json $FQ/expected-chek.json"
plant 'R2 empty expected file' "$CONF" "printf '{}\n' > $FQ/expected-query.json"
plant 'R2 rejection stdout differs from frozen response' "$CONF" "sed -i '' 's/\"root\": \".\"/\"root\": \"x\"/' $C/rejected-config/file__config-not-found/expected-check-response.json"
plant 'R2 config folder with no expected file' "$CONF" "D=$C/planted-bare; $GOVERNED_CASE"
plant 'R3 default import from bare process' "$OX" "printf \"import process from 'process';\nexport const plantedProcess = process;\n\" >> $BS/check.ts"
plant 'R3 globalThis.process' "$OX" "printf 'export const plantedGlobal = (): string => globalThis.process.cwd();\n' >> $BS/check.ts"
plant 'R3 bare builtin outside the old group (worker_threads)' "$OX" "printf \"import { Worker } from 'worker_threads';\nexport const plantedWorker = Worker;\n\" >> $BS/check.ts"
plant 'R3 bare builtin outside the old group (http)' "$OX" "printf \"import http from 'http';\nexport const plantedHttp = http;\n\" >> $BS/check.ts"
plant 'R3 resolve from node:path' "$OX" "printf \"import { resolve } from 'node:path';\nexport const plantedResolve = resolve;\n\" >> $BS/check.ts"
plant 'R3 process.* in an impure markdown zone (fallow)' "$FA" "printf 'export const plantedCwd = (): string => process.cwd();\n' >> $BS/check.ts"
plant 'R5 process.chdir in markdown (fallow)' "$FA" "printf 'export const plantedChdir = (): void => process.chdir(\"/\");\n' >> packages/markdown/src/packages/cli/lib/run/assess-hook.impure.ts"
plant 'R5 markdown ignores the cwd it is given' 'npx vitest run --project markdown packages/markdown/src/packages/cli/tests/markdown-command.test.ts' "sed -i '' 's/run(moduleScopedArgv(argv), cwd)/run(moduleScopedArgv(argv), \".\")/' packages/markdown/src/packages/cli/index.ts"
plant 'R6 project loses its only test file' 'npx vitest run --project cli' "rm packages/cli/src/*.test.ts"
plant 'R7 edge zoneGlobs allows but ARCH-003 forbids' "$AG" "node -e \"const fs=require('fs');const h=JSON.parse(fs.readFileSync('harness.config.json'));h.zoneGlobs.host.allow.push('markdown');fs.writeFileSync('harness.config.json',JSON.stringify(h,null,2)+'\n');const f='packages/host/package.json',p=JSON.parse(fs.readFileSync(f));p.dependencies={...p.dependencies,'@hancrafted/markdown':'*'};fs.writeFileSync(f,JSON.stringify(p,null,2)+'\n')\""
plant 'R7 unparseable workspace manifest' "$AG" "printf '{\n' > packages/host/package.json"
plant 'R8 type error in an archgate rule' "$TS" "printf 'export const plantedTypeError: number = \"x\";\n' >> .archgate/adrs/ARCH-003-workspace-package-graph.rules.ts"
plant 'R9 module flags looked up with in' 'npx vitest run --project markdown packages/markdown/src/packages/cli/lib/argv/module-flags.test.ts' "git show 5380221^:packages/markdown/src/packages/cli/lib/argv/module-flags.pure.ts > packages/markdown/src/packages/cli/lib/argv/module-flags.pure.ts"
npm run -s build:bin >/dev/null 2>&1
