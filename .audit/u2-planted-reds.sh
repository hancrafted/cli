#!/usr/bin/env bash
cd ~/Developer/cli || exit 9
OUT=.audit/u2-planted-reds.tsv
[ -n "${APPEND:-}" ] || printf 'rule\tplant\tcheck\tclean_exit\tplanted_exit\tresult\n' > "$OUT"
revert() { git checkout -q -- packages package.json harness.config.json .archgate; git clean -qfd packages >/dev/null; }
plant() {
  local rule="$1" what="$2" check="$3" doit="$4"
  [ -z "${ONLY_PLANT:-}" ] || [[ "$what" == *"$ONLY_PLANT"* ]] || return 0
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
if [ -z "${U2B_ONLY:-}" ]; then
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
fi

G='npm run -s gate'
SL='npx vitest run --project slots'
SLOW='npx vitest run --config vitest.slow.config.ts'
GRANT=packages/slots/src/pool/grant.pure.ts
RECLAIM=packages/slots/src/pool/reclaim.pure.ts
plant '11 pool never exceeds capacity' 'decide allows capacity + 1' "$SLOW" "sed -i '' 's/let cpu = capacity;/let cpu = capacity + 1;/' $GRANT"
plant '21 only cli imports slots' 'verify imports @hancrafted/slots (fallow zone)' "$FA" "printf \"import { slotPool } from '@hancrafted/slots';\nexport const plantedPool = slotPool;\n\" >> $V/schedule/run-plan.impure.ts"
plant '21 only cli imports slots' 'verify imports @hancrafted/slots (ARCH-005 slot-seam)' "$AG" "printf \"import { slotPool } from '@hancrafted/slots';\nexport const plantedPool = slotPool;\n\" >> $V/schedule/run-plan.impure.ts"
plant '21 only cli imports slots' 'verify imports @hancrafted/slots (knip unlisted dependency)' 'npx knip' "printf \"import { slotPool } from '@hancrafted/slots';\nexport const plantedPool = slotPool;\n\" >> $V/schedule/run-plan.impure.ts"
plant '21 only cli imports slots' 'verify imports @hancrafted/slots (gate)' "$G" "printf \"import { slotPool } from '@hancrafted/slots';\nexport const plantedPool = slotPool;\n\" >> $V/schedule/run-plan.impure.ts"
plant '21 only cli imports slots' 'verify zone allows slots (ARCH-003 rule)' "$AG" "node -e \"const fs=require('fs');const h=JSON.parse(fs.readFileSync('harness.config.json'));h.zoneGlobs.verify.allow.push('slots');fs.writeFileSync('harness.config.json',JSON.stringify(h,null,2)+'\n')\""
EQ='npx vitest run --project cli src/pool-equivalence.test.ts'
plant '22 pool off and on behave the same' 'unboundedPool grants minimum' "$EQ" "sed -i '' 's/request.maximum : 0/request.minimum : 0/' packages/cli/src/unbounded-pool.impure.ts"
plant '22 pool off and on behave the same' 'slotPool grants minimum' "$EQ" "sed -i '' 's/return cpu >= minimum ? { kind: .cpu., cpu } : undefined;/return cpu >= minimum ? { kind: \"cpu\", cpu: minimum } : undefined;/' $GRANT"
plant 'reclaim: dead pid' 'a lease of a dead pid is never reclaimed' "$SL" "sed -i '' 's/return !alive || now - record.heartbeatAt > RECORD_STALE_MILLISECONDS;/return now - record.heartbeatAt > RECORD_STALE_MILLISECONDS;/' $RECLAIM"
plant 'reclaim: stale heartbeat' 'a lease of a live pid with a stale heartbeat is never reclaimed' "$SL" "sed -i '' 's/return !alive || now - record.heartbeatAt > RECORD_STALE_MILLISECONDS;/return !alive;/' $RECLAIM"
plant 'reclaim: never' 'no lease is ever reclaimed' "$SL" "sed -i '' 's/return !alive || now - record.heartbeatAt > RECORD_STALE_MILLISECONDS;/return false;/' $RECLAIM"
plant 'mutex: dead owner' 'a mutex whose owner is dead is not broken' "$SL" "sed -i '' 's/return !alive || now - owner.acquiredAt > MUTEX_STALE_MILLISECONDS;/return now - owner.acquiredAt > MUTEX_STALE_MILLISECONDS;/' $RECLAIM"
plant 'mutex: older than 10 s' 'a mutex a live owner holds for over 10 s is not broken' "$SL" "sed -i '' 's/return !alive || now - owner.acquiredAt > MUTEX_STALE_MILLISECONDS;/return !alive;/' $RECLAIM"
plant 'mutex: no owner file' 'a mutex directory with no owner file is never broken' "$SL" "sed -i '' 's/return modifiedAt !== undefined \&\& now - modifiedAt > MUTEX_STALE_MILLISECONDS;/return false;/' $RECLAIM"
plant 'nesting: inherited lease' 'HANCRAFTED_LEASE is never parsed' 'npx vitest run --project cli' "sed -i '' 's/const match = FORMAT.exec(value ?? .*);/const match = null;/' packages/cli/src/inherited-lease.pure.ts"
plant 'nesting: lease environment' 'execStep drops the lease environment' 'npx vitest run --project verify' "sed -i '' 's/PATH: binPath(context), ...lease.environment/PATH: binPath(context)/' $V/schedule/exec-step.impure.ts"
plant 'flag: HANCRAFTED_SLOTS off' 'the off value is ignored' 'npx vitest run --project cli' "sed -i '' \"s/if (isSetting(forced)) return forced === 'on';/if (isSetting(forced)) return true;/\" packages/cli/src/slots-setting.pure.ts"
plant 'windows: shell spawn' 'the win32 branch spawns without a shell' 'npx vitest run --project host src/node-proc.test.ts' "sed -i '' \"s/if (platform !== 'win32') return spawn/if (platform) return spawn/\" packages/host/src/node-proc.ts"
plant 'windows: tool names' 'which ignores the .cmd suffix' 'npx vitest run --project host src/windows-spawn.test.ts' "sed -i '' \"s/return platform === 'win32' ? WINDOWS_EXECUTABLE_SUFFIXES/return platform === 'never' ? WINDOWS_EXECUTABLE_SUFFIXES/\" packages/host/src/windows-spawn.pure.ts"
npm run -s build:bin >/dev/null 2>&1
