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

retired() {
  [ -z "${ONLY_PLANT:-}" ] || [[ "$2" == *"$ONLY_PLANT"* ]] || return 0
  printf '%s\t%s\t-\t-\t-\tRETIRED: %s\t\t\t\n' "$1" "$2" "$3" | tee -a "$OUT"
}
plant 1-queue 'a cpu ticket passes a waiting cpu ticket' "$SL src/pool/grant.test.ts" \
  "edit $S/pool/grant.pure.ts '  return free.cpuTicketWaits ? undefined : cpuStartable(request, free, capacity);' '  return cpuStartable(request, free, capacity);'"
plant 1-queue 'a grant ahead in the queue spends no idle cores' "$SL src/pool/grant.test.ts" \
  "edit $S/pool/grant.pure.ts ', idleCores: free.idleCores - holding.cpu }' ' }'"
retired '2-mutex' 'a breaker acts on its first judgement, not a fresh one under the break lock' 'the mutex U3i rebuilt as numbered generations has no break lock and no judge-then-discard step; one claim wins each generation, which u3i-slots-planted-reds.sh (slots-bugs 4) and u3i-fix-slots-planted-reds.sh (finding 9) plant'
retired '2-mutex' 'the break lock breaks at a dead pid' 'the break lock no longer exists (generational mutex); a dead holder is judged free by vacant() in lock-state.pure.ts, planted in u3i-fix-slots-planted-reds.sh (finding 6)'
retired '2-mutex' 'breakers skip the break lock' 'the break lock no longer exists; racing breakers are serialized by the rename that claims a generation, planted in u3i-slots-planted-reds.sh (slots-bugs 4)'
plant 2-mutex 'release marks the highest generation, not the one it holds' "$SL src/mutex/mutex.test.ts" \
  "edit $S/mutex/mutex.impure.ts '    release(seat, holding);
  }
}' '    release(seat, highest(seat) ?? holding);
  }
}'"
# TEST GAP: stays green. No test keeps a waiter's queue position past the record stale window; the plant is kept so the gap stays visible.
plant 3-lifecycle 'a waiter never refreshes its ticket' "$SL" \
  "edit $S/pool/admission.impure.ts '  if (filed !== undefined && now - filed.heartbeatAt < HEARTBEAT_MILLISECONDS) return [...queue];' '  if (filed !== undefined) return [...queue];'"
plant 3-lifecycle 'a held lease never heartbeats' "$SL src/pool/slot-pool.test.ts" \
  "edit $S/pool/admission.impure.ts '  const stopHeartbeat = heartbeat(context, holder);' '  const stopHeartbeat = (): void => undefined;'"
retired '3-lifecycle' 'release is unguarded, so a second release removes the lease the holder has since been granted again' 'removeHeld removes by the holder'"'"'s own lease id, so a second release can no longer free another holder'"'"'s lease and the unguarded release is an equivalent mutant'
plant 3-lifecycle 'an aborted waiter leaves its ticket behind' "$SL src/pool/slot-pool.test.ts" \
  "edit $S/pool/slot-pool.impure.ts '    await withdraw(context, ticket);
    throw error;' '    throw error;'"
