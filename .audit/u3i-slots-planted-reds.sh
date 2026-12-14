#!/usr/bin/env bash
AUDIT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$AUDIT_DIR/.." || exit 9
. "$AUDIT_DIR/lib/plant.sh"
OUT=.audit/u3i-slots-planted-reds.tsv
[ -n "${APPEND:-}" ] || printf 'rule\tplant\tcheck\tclean_exit\tplanted_exit\tresult\n' > "$OUT"
revert() {
  git checkout -q -- packages harness.config.json
  git clean -qfd packages >/dev/null
}

M=packages/slots/src/mutex
P=packages/slots/src/pool
S=packages/slots/src/store
MUTEX='npx vitest run --project slots src/mutex/mutex.test.ts'
LOCK='npx vitest run --project slots src/mutex/lock-state.test.ts'
PROCESSES='for run in 1 2 3; do npx vitest run --project slots src/mutex/mutex-processes.test.ts || exit 1; done'
POOL='npx vitest run --project slots src/pool/slot-pool.test.ts'
CODEC='npx vitest run --project slots src/store/record-codec.test.ts'
GRANT='npx vitest run --project slots src/pool/grant.test.ts'
SLOTS='npx vitest run --project slots'

B='slots-bugs 4: one claim wins each mutex generation, so racing breakers never both enter'
plantswap "$B" 'processes: a claim replaces a generation another waiter claimed' "$PROCESSES" $M/mutex.impure.ts "  if (seat.ports.fs.rename(staging, inFolder(seat, number)) === 'renamed') return true;" "  seat.ports.fs.remove(inFolder(seat, number));
  if (seat.ports.fs.rename(staging, inFolder(seat, number)) === 'renamed') return true;"
plantswap "$B" 'a claimer holds a reused number without looking for a higher one' "$MUTEX" $M/mutex.impure.ts "    if (highest(seat) === next) return next;
    release(seat, next);" "    return next;"
plantswap "$B" 'processes: a waiter renames away the highest generation it judged free' "$PROCESSES" $M/mutex.impure.ts "    const next = (watch.generation ?? 0) + 1;" "    if (watch.generation !== undefined) seat.ports.fs.rename(inFolder(seat, watch.generation), inFolder(seat, trashName(seat.token, watch.generation)));
    const next = watch.generation ?? 1;"
retired 'slots-bugs 4: one claim wins each mutex generation, so racing breakers never both enter' 'a live young holder is judged free' 'the clock-step fix moved the staleness verdict from the holder'"'"'s wall-clock age to the waiter'"'"'s own waited time; the plant is re-pointed in u3i-fix-slots-planted-reds.sh (finding 6: a live young holder is judged free)'
retired 'slots-bugs 4: one claim wins each mutex generation, so racing breakers never both enter' 'a dead holder waits out the 10 s' 'same move as the live-young-holder plant: re-pointed in u3i-fix-slots-planted-reds.sh (finding 6: a dead holder waits out the 10 s)'
plantswap "$B" 'the sweep removes the generation it holds' "$MUTEX" $M/lock-state.pure.ts "  if (GENERATION_NAME.test(entry.name)) return Number(entry.name) < holding;" "  if (GENERATION_NAME.test(entry.name)) return Number(entry.name) <= holding;"
plantswap "$B" 'the sweep removes nothing' "$MUTEX" $M/mutex.impure.ts "    sweep(seat, holding);
" ""

Q='U3i quality refactors keep their MUSTs'
plantswap "$Q" 'SQ5: a tokenless owner is read as an owner' "$LOCK" $M/lock-state.pure.ts "  if (typeof fields.token !== 'string') return undefined;" "  if (typeof fields.token !== 'string') return { pid: fields.pid, acquiredAt: fields.acquiredAt as EpochMilliseconds, token: '' };"
plantswap "$Q" 'SQ6: a heartbeat error is not caught' "$POOL" $P/admission.impure.ts "      .catch(keepRunningOnCoordinationError)
" ""
plantswap "$Q" 'SQ8: a record without a heartbeat decodes' "$CODEC" $S/record-codec.pure.ts " || !isStamp(heartbeatAt)) return undefined;" ") return undefined;"
plantswap "$Q" 'SQ9: an exclusive request keeps every field on disk' "$CODEC" $S/record-codec.pure.ts "  return holding?.kind === 'exclusive' ? holding : undefined;" "  return holding?.kind === 'exclusive' ? (value as SlotRequest) : undefined;"
plantswap "$Q" 'SQ11: cpuOf drops the cpu of a holding' "$GRANT" $P/grant.pure.ts "  return holding.kind === 'cpu' ? holding.cpu : 0;" "  return 0;"
plantswap "$Q" 'SQ7: time-triggered race: arrival order reversed' "$POOL" $P/grant.pure.ts "    left.createdAt - right.createdAt ||" "    right.createdAt - left.createdAt ||"
plantswap "$Q" 'SQ7: time-triggered race: class order ignored' "$POOL" $P/grant.pure.ts "    classRank(left.request) - classRank(right.request) ||" "    0 ||"
plantswap "$Q" 'SQ1: a record of a dead pid is kept' "$SLOTS" $P/reclaim.pure.ts "  return !alive || now - record.heartbeatAt > RECORD_STALE_MILLISECONDS;" "  return now - record.heartbeatAt > RECORD_STALE_MILLISECONDS;"
