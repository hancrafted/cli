#!/usr/bin/env bash
cd "$(dirname "$0")/.." || exit 9
OUT=.audit/u3i-fix-slots-planted-reds.tsv
[ -n "${APPEND:-}" ] || printf 'rule\tplant\tcheck\tclean_exit\tplanted_exit\tresult\n' > "$OUT"
revert() {
  git checkout -q -- packages harness.config.json
  git clean -qfd packages >/dev/null
}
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
swap() {
  python3 -c '
import sys
path, old, new = sys.argv[1:4]
text = open(path).read()
if old not in text:
    sys.exit("plant target missing: " + old)
open(path, "w").write(text.replace(old, new, 1))
' "$1" "$2" "$3"
}
export -f swap
plantswap() { export PLANT_FILE="$4" PLANT_OLD="$5" PLANT_NEW="$6"; plant "$1" "$2" "$3" 'swap "$PLANT_FILE" "$PLANT_OLD" "$PLANT_NEW"'; }

M=packages/slots/src/mutex

M=packages/slots/src/mutex
H=packages/host/src/lib
MUTEX='timeout -k 5 120 npx vitest run --project slots src/mutex/mutex.test.ts'
CONTRACT='npx vitest run --project host src/lib/ports-contract.test.ts'
PROCESSES='for run in 1 2 3; do npx vitest run --project slots src/mutex/mutex-processes.test.ts || exit 1; done'

F5='finding 5: a claim whose staging folder is swept before its owner write is a lost claim, retried'
plantswap "$F5" 'a swept claim rethrows ENOENT' "$MUTEX" $M/mutex.impure.ts "    if (sweptAway(error)) return undefined;
" ""
plantswap "$F5" 'every coded claim error is retried, a full disk included' "$MUTEX" $M/mutex.impure.ts "error.code === 'ENOENT'" "typeof error.code === 'string'"
plantswap "$F5" 'the memory fs throws an uncoded ENOENT' "$CONTRACT" $H/memory-fs.impure.ts "Object.assign(new Error(\`\${code}: \${path}\`), { code })" "new Error(\`\${code}: \${path}\`)"

F6='finding 6: a waiter frees a live holder only after 10 s of its own waiting, whatever the wall clock says'
plantswap "$F6" 'the holder time against the waiter clock decides again' "$MUTEX" $M/mutex.impure.ts "  return top === undefined || vacant(generationAt(seat, top), watch.waitedMilliseconds);" "  if (top === undefined) return true;
  const generation = generationAt(seat, top);
  const age = generation.kind === 'held' ? seat.ports.clock.now() - generation.owner.acquiredAt : watch.waitedMilliseconds;
  return vacant(generation, age);"
plantswap "$F6" 'a waiter never counts its sleeps' "$MUTEX" $M/mutex.impure.ts "      watch.waitedMilliseconds += RETRY_MILLISECONDS;
" ""
plantswap "$F6" 'the wait carries over to a newer holder' "$MUTEX" $M/mutex.impure.ts "  if (top !== watch.generation) Object.assign(watch, { generation: top, waitedMilliseconds: 0 });" "  if (top !== watch.generation) Object.assign(watch, { generation: top });"
plantswap "$F6" 'a live young holder is judged free' "$MUTEX" $M/lock-state.pure.ts "      return !generation.alive || waitedMilliseconds > MUTEX_STALE_MILLISECONDS;" "      return true;"
plantswap "$F6" 'a dead holder waits out the 10 s' "$MUTEX" $M/lock-state.pure.ts "      return !generation.alive || waitedMilliseconds > MUTEX_STALE_MILLISECONDS;" "      return waitedMilliseconds > MUTEX_STALE_MILLISECONDS;"
plantswap "$F6" 'an unreadable generation is freed at once' "$MUTEX" $M/lock-state.pure.ts "    case 'unreadable':
      return waitedMilliseconds > MUTEX_STALE_MILLISECONDS;" "    case 'unreadable':
      return true;"

F9='finding 9: the crashed-holder race still proves one claim wins each generation'
plantswap "$F9" 'processes: a claim replaces the generation another waiter claimed' "$PROCESSES" $M/mutex.impure.ts "  if (seat.ports.fs.rename(staging, inFolder(seat, number)) === 'renamed') return true;" "  seat.ports.fs.remove(inFolder(seat, number));
  if (seat.ports.fs.rename(staging, inFolder(seat, number)) === 'renamed') return true;"
