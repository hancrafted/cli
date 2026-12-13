#!/usr/bin/env bash
cd "$(git rev-parse --show-toplevel)" || exit 9
OUT=.audit/u2f-b-planted-reds.tsv
[ -n "${APPEND:-}" ] || printf 'unit\tplant\tcheck\tclean_exit\tplanted_exit\tresult\tred_tests\tfirst_red_test\tfirst_assertion\n' > "$OUT"
revert() { git checkout -q -- packages .archgate; }
[ -z "$(git status --porcelain packages .archgate)" ] || { echo "commit or stash packages/.archgate before planting" >&2; exit 8; }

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
  assertion=$(printf '%s' "$log" | grep -m1 -E 'AssertionError|AbortError' | cut -c1-110)
  printf '%s\t%s\t%s\t%s\t%s\t%s\t%s\t%s\t%s\n' "$unit" "$what" "$check" "$clean" "$planted" "$verdict" "$count" "$first" "$assertion" | tee -a "$OUT"
}

edit() {
  python3 - "$1" "$2" "$3" <<'PY'
import sys
path, old, new = sys.argv[1:4]
text = open(path).read()
if old not in text:
    sys.exit(f'pattern not found in {path}: {old[:60]}')
open(path, 'w').write(text.replace(old, new, 1))
PY
}
export -f edit

S=packages/slots/src
SL='npx vitest run --project slots'

plant 1-queue 'a cpu ticket passes a waiting cpu ticket' "$SL src/pool/grant.test.ts" \
  "edit $S/pool/grant.pure.ts '  if (free.cpuTicketWaits) return undefined;' ''"
plant 1-queue 'a grant ahead in the queue spends no idle cores' "$SL src/pool/grant.test.ts" \
  "edit $S/pool/grant.pure.ts ', idleCores: free.idleCores - holding.cpu }' ' }'"
plant 2-mutex 'a breaker acts on its first judgement, not a fresh one under the break lock' "$SL src/store/admission-mutex.test.ts" \
  "edit $S/store/admission-mutex.impure.ts \"if (stale(seat, 'mutex')) discard(seat, 'mutex');\" \"discard(seat, 'mutex');\""
plant 2-mutex 'the break lock breaks at a dead pid' "$SL src/store/admission-mutex.test.ts" \
  "edit $S/store/admission-mutex.impure.ts '{ mutex: true, break: false }' '{ mutex: true, break: true }'"
plant 2-mutex 'breakers skip the break lock' "$SL src/store/admission-mutex.test.ts" \
  "edit $S/store/admission-mutex.impure.ts 'async function withBreakLock(seat: Seat, body: () => void): Promise<void> {' 'async function withBreakLock(seat: Seat, body: () => void): Promise<void> {
  if (seat.token !== \"\") return body();'"
plant 2-mutex 'release deletes whatever mutex is there' "$SL src/store/admission-mutex.test.ts" \
  "edit $S/store/admission-mutex.impure.ts \"    releaseIfCarrying(seat, 'mutex');\" \"    discard(seat, 'mutex');\""
plant 3-lifecycle 'a waiter never refreshes its ticket' "$SL src/pool/slot-pool.test.ts" \
  "edit $S/pool/slot-pool.impure.ts '  if (now - ticket.heartbeatAt < TICKET_HEARTBEAT_MILLISECONDS) return ticket;' '  if (now >= 0) return ticket;'"
plant 3-lifecycle 'a held lease never heartbeats' "$SL src/pool/slot-pool.test.ts" \
  "edit $S/pool/admission.impure.ts 'const stopHeartbeat = context.ports.clock.repeat(HEARTBEAT_MILLISECONDS, () => beat(context, record));' 'const stopHeartbeat = (): void => undefined;'"
plant 3-lifecycle 'release is unguarded and frees the oldest lease, so a second release frees another holder' "$SL src/pool/slot-pool.test.ts" \
  "edit $S/pool/admission.impure.ts '      if (released) return;
' '' && edit $S/pool/admission.impure.ts '      context.store.removeLease(record.id);' '      context.store.removeLease(context.store.leases()[0]?.id ?? record.id);'"
plant 3-lifecycle 'an aborted waiter leaves its ticket behind' "$SL src/pool/slot-pool.test.ts" \
  "edit $S/pool/slot-pool.impure.ts '    context.store.removeTicket(ticket.id);
    throw error;' '    throw error;'"
