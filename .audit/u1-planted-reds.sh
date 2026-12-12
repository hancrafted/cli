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
plant '2 process global outside entry' "$OX" "printf 'export const plantedExit = process.exitCode;\n' >> packages/cli/src/execute.ts"
plant '3 forbidden package edge (import)' "$FA" "printf \"import { nodeIo } from '@hancrafted/host';\nexport const plantedIo = nodeIo;\n\" >> $BS/check.ts"
plant '3 forbidden package edge (package.json)' "$AG" "node -e \"const f='packages/markdown/package.json',p=require('./'+f);p.dependencies['@hancrafted/host']='*';require('fs').writeFileSync(f,JSON.stringify(p,null,2)+'\n')\""
plant '4 deep import into another package' "$TS" "printf \"import { createMarkdownCommand as planted } from '@hancrafted/markdown/src/index.ts';\nexport const plantedDeep = planted;\n\" >> packages/cli/src/compose.ts"
plant '5 Module imports another Module' "$FA" "printf \"import { frontmatterModule } from '../frontmatter-harness/module.ts';\nexport const plantedModule = frontmatterModule;\n\" >> $BS/check.ts"
plant '7 cycle kernel -> host' "$FA" "printf \"import type { nodeIo } from '@hancrafted/host';\nexport type PlantedCycle = typeof nodeIo;\n\" >> packages/kernel/src/command.types.ts"
plant '8 Date.now in pure file (oxlint)' "$OX" "printf 'export const plantedNow = () => Date.now();\n' >> $PURE"
plant '8 Date.now in pure file (fallow)' "$FA" "printf 'export const plantedNow = () => Date.now();\n' >> $PURE"
plant '14 31-line function' "$OX" "node -e \"const b=Array.from({length:31},(_,i)=>'  const v'+i+' = '+i+';').join('\n');require('fs').appendFileSync('$BS/check.ts','export function plantedLong(): number {\n'+b+'\n  return v0;\n}\n')\""
plant '15 unused export (knip)' 'npx knip' "printf 'export function plantedUnused(): number {\n  return 1;\n}\n' >> $PURE"
plant '15 unused export (fallow dead-code)' 'npx fallow dead-code' "printf 'export function plantedUnused(): number {\n  return 1;\n}\n' >> $PURE"
plant '17 CommandName without a package' "$TS" "sed -i '' \"s/export type CommandName = 'markdown';/export type CommandName = 'markdown' | 'doctor';/\" packages/kernel/src/command.types.ts"
plant '18 suppression directive' "$AG" "printf '// oxlint-disable-next-line\nexport const plantedSuppressed = 1;\n' >> packages/cli/src/execute.ts"
plant '18 prose comment' "$AG" "printf '// explains the next line\nexport const plantedComment = 1;\n' >> packages/cli/src/execute.ts"
plant '19 file in no zone' "$FA" "printf 'export const plantedStray = 1;\n' > packages/kernel/src/stray.ts"
plant '13 binary behaves like source' 'npm run -s build:bin && npm run -s parity:markdown' "printf \"export const plantedBanner = 'x';\n\" >/dev/null; sed -i '' \"s/if (stdout !== '') io.out(stdout);/if (stdout !== '') io.out(stdout + ' ');/\" packages/markdown/src/index.ts"
npm run -s build:bin >/dev/null 2>&1
