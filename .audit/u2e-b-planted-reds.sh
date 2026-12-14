#!/usr/bin/env bash
cd "$(git rev-parse --show-toplevel)" || exit 9
OUT=.audit/u2e-b-planted-reds.tsv
[ -n "${APPEND:-}" ] || printf 'unit\tplant\tcheck\tclean_exit\tplanted_exit\tresult\tred_tests\tfirst_red_test\tfirst_assertion\n' > "$OUT"
revert() { git checkout -q -- packages .archgate; }
[ -z "$(git status --porcelain packages .archgate)" ] || { echo "commit or stash packages/.archgate before planting" >&2; exit 8; }

HOGS=()
stop_hogs() {
  kill "${HOGS[@]}" 2>/dev/null
  wait "${HOGS[@]}" 2>/dev/null
}
hogged() {
  local cores
  cores=$(sysctl -n hw.ncpu 2>/dev/null || nproc)
  HOGS=()
  trap stop_hogs EXIT
  for _ in $(seq "$cores"); do yes >/dev/null & HOGS+=($!); done
  sleep 3
  "$@"
}

plant() {
  local unit="$1" what="$2" check="$3" doit="$4"
  [ -z "${ONLY_PLANT:-}" ] || [[ "$what" == *"$ONLY_PLANT"* ]] || return 0
  local clean planted log
  bash -c "$check" >/dev/null 2>&1; clean=$?
  bash -c "$doit"
  if git diff --quiet -- packages .archgate; then echo "plant changed nothing: $what" >&2; revert; return 1; fi
  log=$(bash -c "$check" 2>&1); planted=$?
  revert
  local verdict=RED
  [ "$clean" -ne 0 ] && verdict=DIRTY-BASELINE
  [ "$planted" -eq 0 ] && verdict=STAYED-GREEN
  local first count assertion
  first=$(printf '%s' "$log" | grep -m1 '×' | sed 's/^[[:space:]]*//' | cut -c1-110)
  count=$(printf '%s' "$log" | grep -c '^ *×')
  assertion=$(printf '%s' "$log" | grep -m1 'AssertionError' | cut -c1-110)
  printf '%s\t%s\t%s\t%s\t%s\t%s\t%s\t%s\t%s\n' "$unit" "$what" "$check" "$clean" "$planted" "$verdict" "$count" "$first" "$assertion" | tee -a "$OUT"
}

S=packages/slots/src
C=packages/cli/src
H=packages/host/src
V=packages/verify/src
SL='npx vitest run --project slots'
CL='npx vitest run --project cli'
HO='npx vitest run --project host'
VE='npx vitest run --project verify'
export -f hogged stop_hogs

retired() {
  [ -z "${ONLY_PLANT:-}" ] || [[ "$2" == *"$ONLY_PLANT"* ]] || return 0
  printf '%s\t%s\t-\t-\t-\tRETIRED: %s\t\t\t\n' "$1" "$2" "$3" | tee -a "$OUT"
}
plant 1-valve 'valve removed: a lone request waits for load' "$SL src/pool/grant.test.ts src/pool/slot-pool.test.ts" \
  "sed -i '' 's/const ceiling = push || free.cpu === capacity ? Math.max(free.idleCores, minimum) : free.idleCores;/const ceiling = free.idleCores;/' $S/pool/grant.pure.ts"
plant 2-win32 'slotsEnabled ignores win32' "$CL src/lib/slots-setting.test.ts src/lib/compose.test.ts" \
  "sed -i '' \"/platform === 'win32'/d\" $C/lib/slots-setting.pure.ts"
plant 2b-default 'slotsEnabled defaults to on again' "$CL src/lib/slots-setting.test.ts src/lib/compose.test.ts" \
  "sed -i '' \"s/return configured === 'on';/return configured !== 'off';/\" $C/lib/slots-setting.pure.ts"
retired 3-mutex 'break without the token check' 'the break lock and its token check no longer exist (generational mutex); a release that touches another holder is the release-marks-the-highest-generation plant below'
plant 3-mutex 'release marks the highest generation, not the one it holds' "$SL src/mutex/mutex.test.ts" \
  "sed -i '' 's/    release(seat, holding);/    release(seat, highest(seat) ?? holding);/' $S/mutex/mutex.impure.ts"
plant 3-mutex 'rename back may replace an existing mutex (memoryFs rename clobbers)' "$SL src/mutex/mutex.test.ts" \
  "sed -i '' \"/if (entries.has(to)) return 'exists';/d\" $H/lib/memory-fs.impure.ts"
plant 3-mutex 'nodeFs rename replaces an existing target' "$HO src/lib/ports-contract.test.ts" \
  "sed -i '' \"/if (lstatSync(to, { throwIfNoEntry: false }) !== undefined) return 'exists';/d\" $H/lib/node-fs.impure.ts"
plant 5-priority 'push ticket queued behind a lower class' "$SL src/pool/grant.test.ts src/pool/slot-pool.test.ts src/pool/snapshot.test.ts" \
  "sed -i '' '/classRank(left.request) - classRank(right.request) ||/d' $S/pool/grant.pure.ts"
plant 5-priority 'backfill of a lower class delays the blocked higher class' "$SL src/pool/grant.test.ts" \
  "sed -i '' 's/Math.min(request.maximum, free.cpu - reserved, ceiling)/Math.min(request.maximum, free.cpu, ceiling)/' $S/pool/grant.pure.ts"
plant 5-priority 'the ticket codec drops the priority' "$SL src/store/record-codec.test.ts src/pool/slot-pool.test.ts" \
  "sed -i '' 's/, ...priority };/ };/' $S/store/record-codec.pure.ts"
plant 5-priority 'verify sends every request as other' "$VE src/schedule/cpu-request.test.ts" \
  "sed -i '' 's/PLANS\[plan\].priority/\"other\"/' $V/schedule/cpu-request.pure.ts"
plant 6-sampling 'unboundedPool samples once per pool' "$CL src/lib/unbounded-pool.test.ts" \
  "sed -i '' 's/ .. age < REUSE_MILLISECONDS//' $C/lib/idle-meter.impure.ts"
plant 6-sampling 'slot pool samples once per pool' "$SL src/pool/slot-pool.test.ts" \
  "sed -i '' 's/ .. age < REUSE_MILLISECONDS//' $S/pool/load-meter.impure.ts"
plant 6-sampling 'unboundedPool averages a long gap instead of sampling afresh' "$CL src/lib/unbounded-pool.test.ts" \
  "sed -i '' 's/const LONGEST_WINDOW_MILLISECONDS = 5_000;/const LONGEST_WINDOW_MILLISECONDS = Infinity;/' $C/lib/idle-meter.impure.ts"
plant 6-sampling 'slot pool averages a long gap instead of sampling afresh' "$SL src/pool/slot-pool.test.ts" \
  "sed -i '' 's/const LONGEST_WINDOW_MILLISECONDS = 5_000;/const LONGEST_WINDOW_MILLISECONDS = Infinity;/' $S/pool/load-meter.impure.ts"
plant 7-clock 'sleepAtLeast waits once and trusts the timer' "$HO src/lib/node-clock.test.ts" \
  "python3 - <<'PY'
p='$H/lib/node-clock.impure.ts'
s=open(p).read()
a=s.index('    for (let remaining')
b=s.index('  };\n}', a)
open(p,'w').write(s[:a]+'    await timer.wait(milliseconds);\n'+s[b:])
PY"
plant 7-slow-test 'capacity test runs on the real idle reading, with a cpu hog on every core' "hogged npx vitest run --config vitest.slow.config.ts --project cli" \
  "sed -i '' \"s/return \['--import', fixedIdlePreload, ENTRY, 'verify', 'unit'\];/return [ENTRY, 'verify', 'unit'];/\" $C/lib/pool-capacity.slow.test.ts"
