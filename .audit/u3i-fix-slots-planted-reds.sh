#!/usr/bin/env bash
AUDIT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$AUDIT_DIR/.." || exit 9
. "$AUDIT_DIR/lib/plant.sh"
OUT=.audit/u3i-fix-slots-planted-reds.tsv
[ -n "${APPEND:-}" ] || printf 'rule\tplant\tcheck\tclean_exit\tplanted_exit\tresult\n' > "$OUT"
revert() {
  git checkout -q -- packages harness.config.json
  git clean -qfd packages >/dev/null
}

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
