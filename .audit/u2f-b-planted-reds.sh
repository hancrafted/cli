#!/usr/bin/env bash
AUDIT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$AUDIT_DIR/.." || exit 9
. "$AUDIT_DIR/lib/plant.sh"
PLANT_FORMAT=vitest
OUT=.audit/u2f-b-planted-reds.tsv
[ -n "${APPEND:-}" ] || printf 'unit\tplant\tcheck\tclean_exit\tplanted_exit\tresult\tred_tests\tfirst_red_test\tfirst_assertion\n' > "$OUT"
revert() { git checkout -q -- packages .archgate; }



S=packages/slots/src
SL='npx vitest run --project slots'

plant 1-queue 'a cpu ticket passes a waiting cpu ticket' "$SL src/pool/grant.test.ts" \
  "swap $S/pool/grant.pure.ts '  return free.cpuTicketWaits ? undefined : cpuStartable(request, free, capacity);' '  return cpuStartable(request, free, capacity);'"
plant 1-queue 'a grant ahead in the queue spends no idle cores' "$SL src/pool/grant.test.ts" \
  "swap $S/pool/grant.pure.ts ', idleCores: free.idleCores - holding.cpu }' ' }'"
retired '2-mutex' 'a breaker acts on its first judgement, not a fresh one under the break lock' 'the mutex U3i rebuilt as numbered generations has no break lock and no judge-then-discard step; one claim wins each generation, which u3i-slots-planted-reds.sh (slots-bugs 4) and u3i-fix-slots-planted-reds.sh (finding 9) plant'
retired '2-mutex' 'the break lock breaks at a dead pid' 'the break lock no longer exists (generational mutex); a dead holder is judged free by vacant() in lock-state.pure.ts, planted in u3i-fix-slots-planted-reds.sh (finding 6)'
retired '2-mutex' 'breakers skip the break lock' 'the break lock no longer exists; racing breakers are serialized by the rename that claims a generation, planted in u3i-slots-planted-reds.sh (slots-bugs 4)'
plant 2-mutex 'release marks the highest generation, not the one it holds' "$SL src/mutex/mutex.test.ts" \
  "swap $S/mutex/mutex.impure.ts '    release(seat, holding);
  }
}' '    release(seat, highest(seat) ?? holding);
  }
}'"
plant 3-lifecycle 'a waiter never refreshes its ticket' "$SL" \
  "swap $S/pool/admission.impure.ts '  if (filed !== undefined && now - filed.heartbeatAt < HEARTBEAT_MILLISECONDS) return [...queue];' '  if (filed !== undefined) return [...queue];'"
plant 3-lifecycle 'a held lease never heartbeats' "$SL src/pool/slot-pool.test.ts" \
  "swap $S/pool/admission.impure.ts '  const stopHeartbeat = heartbeat(context, holder);' '  const stopHeartbeat = (): void => undefined;'"
retired '3-lifecycle' 'release is unguarded, so a second release removes the lease the holder has since been granted again' 'removeHeld removes by the holder'"'"'s own lease id, so a second release can no longer free another holder'"'"'s lease and the unguarded release is an equivalent mutant'
plant 3-lifecycle 'an aborted waiter leaves its ticket behind' "$SL src/pool/slot-pool.test.ts" \
  "swap $S/pool/slot-pool.impure.ts '    await withdraw(context, ticket);
    throw error;' '    throw error;'"
