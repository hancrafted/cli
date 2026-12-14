#!/usr/bin/env bash
cd "$(dirname "$0")/.." || exit 9
OUT=.audit/u3h-planted-reds.tsv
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

V=packages/verify/src
P=packages/slots/src/pool
HOOKPUSH='npx vitest run --project verify src/snapshot/hook-push.test.ts'
MUTATION='npx vitest run --project verify src/mutation/mutation.test.ts'
POOL='npx vitest run --project slots src/pool/slot-pool.test.ts'
DISK='npx vitest run --project slots src/pool/slot-pool-disk.test.ts'
GRANT='npx vitest run --project slots src/pool/grant.test.ts'
COMPOSE='npx vitest run --project cli src/lib/compose.test.ts'
PROBE='bash .audit/u3h-probe.sh'

R1='T4.1 push and commit priority follow the plan name, not its label'
plantswap "$R1" 'the plan run passes a label-free default name' "$HOOKPUSH" $V/schedule/run-plan.impure.ts "cpuRequestFor(step, context.ports.machine.cores, plan.name)" "cpuRequestFor(step, context.ports.machine.cores, 'all')"
plantswap "$R1" 'the push plan maps to other' "$HOOKPUSH" $V/plan/plans.pure.ts "priority: 'push', hook: 'push'" "priority: 'other', hook: 'push'"
plantswap "$R1" 'mutation drops its priority again' "$MUTATION" $V/mutation/mutation.impure.ts "cpuRequest('test', ports.machine.cores, 'other')" "{ kind: 'cpu', minimum: 2, maximum: Math.max(ports.machine.cores - 1, 1) }"

R2='T4.2 a heartbeat never recreates a lease another process reclaimed'
plantswap "$R2" 'the heartbeat refreshes a missing lease file' "$DISK" $P/admission.impure.ts "if (holder.standing === 'held' && context.store.hasLease(holder.record.id)) {" "if (holder.standing === 'held') {"
plantswap "$R2" 'probe: the heartbeat refreshes a missing lease file' "$PROBE" $P/admission.impure.ts "if (holder.standing === 'held' && context.store.hasLease(holder.record.id)) {" "if (holder.standing === 'held') {"

R3='T4.3 one decision per admission, so no process passes the head'
plantswap "$R3" 'the decider writes only its own grant' "$DISK" $P/admission.impure.ts "  const records = apply(context, decide({ leases: standing.leases, queue }, conditions));" "  const records = apply(context, decide({ leases: standing.leases, queue }, conditions).filter((grant) => grant.ticket.id === ticket.id));"
plantswap "$R3" 'probe: the decider writes only its own grant' "$PROBE" $P/admission.impure.ts "  const records = apply(context, decide({ leases: standing.leases, queue }, conditions));" "  const records = apply(context, decide({ leases: standing.leases, queue }, conditions).filter((grant) => grant.ticket.id === ticket.id));"
plantswap "$R3" 'decide backfills past a waiting cpu ticket' "$GRANT" $P/grant.pure.ts "  return free.cpuTicketWaits ? undefined : cpuStartable(request, free, capacity);" "  return cpuStartable(request, free, capacity);"

R4='T4.4 an unrecordable request throws; a re-filed ticket is decided at once'
plantswap "$R4" 'acquire no longer checks its ticket round-trips' "$POOL" $P/slot-pool.impure.ts "  if (decodeTicket(encode(ticket)) === undefined) {" "  if (decodeTicket(encode(ticket)) === null) {"
plantswap "$R4" 'probe: acquire no longer checks its ticket round-trips' "$PROBE" $P/slot-pool.impure.ts "  if (decodeTicket(encode(ticket)) === undefined) {" "  if (decodeTicket(encode(ticket)) === null) {"
plantswap "$R4" 'a re-filed ticket is left out of the queue it is decided on' "$POOL" $P/admission.impure.ts "  return [...queue.filter((queued) => queued.id !== ticket.id), fresh];" "  return [...queue.filter((queued) => queued.id !== ticket.id)];"

R5='T4.5 a nested verify mutation runs under its parent lease'
plantswap "$R5" 'leasePool ignores HANCRAFTED_LEASE' "$COMPOSE" packages/cli/src/lib/lease-pool.impure.ts "inherited === undefined ? machine : nestedPool(inherited, unbounded)" "machine"

R6='T4.6 the push reserve: one step cannot hold back a push'
plantswap "$R6" 'no push reserve' "$GRANT" $P/grant.pure.ts "  return Math.min(PUSH_RESERVE_CEILING, Math.floor(capacity / SLOTS_PER_RESERVED_SLOT));" "  return 0;"
plantswap "$R6" 'outside load holds a push back again' "$GRANT" $P/grant.pure.ts "  const ceiling = push || free.cpu === capacity ?" "  const ceiling = free.cpu === capacity ?"
plantswap "$R6" 'pool level: no push reserve' "$POOL" $P/grant.pure.ts "  return Math.min(PUSH_RESERVE_CEILING, Math.floor(capacity / SLOTS_PER_RESERVED_SLOT));" "  return 0;"

R7='slots item 7: crash leftovers are swept'
plantswap "$R7" 'the sweep removes nothing' "$DISK" $P/admission.impure.ts "      if (litter({ name, modifiedAt: ports.fs.modifiedAt(path) }, now)) ports.fs.remove(path);" "      if (litter({ name, modifiedAt: ports.fs.modifiedAt(path) }, now)) continue;"

R8='U3h review: the re-queue, release and withdraw paths keep their MUSTs'
plantswap "$R8" 'review: a heartbeat runs outside the mutex' "$DISK" $P/admission.impure.ts ".then((idle) => withMutex(context.ports, context.root, () => keep(context, holder, idle)))" ".then((idle) => keep(context, holder, idle))"
plantswap "$R8" 'review: a re-queued ticket loses its first arrival' "$DISK" $P/admission.impure.ts "  const requeue = { ...holder.ticket, request:" "  const requeue = { ...holder.ticket, createdAt: context.ports.clock.now(), request:"
plantswap "$R8" 'review: a re-queued request drops its priority' "$GRANT" $P/grant.pure.ts "  return { ...request, maximum: holding.cpu };" "  return { kind: 'cpu', minimum: request.minimum, maximum: holding.cpu };"
plantswap "$R8" 'review: release leaves the re-queued ticket' "$DISK" $P/admission.impure.ts "  context.store.removeLease(id);
  context.store.removeTicket(id);" "  context.store.removeLease(id);"
plantswap "$R8" 'review: withdraw leaves a lease another process granted' "$DISK" $P/admission.impure.ts "    context.store.removeTicket(ticket.id);
    context.store.removeLease(ticket.id);" "    context.store.removeTicket(ticket.id);"
plantswap "$R8" 'review: a re-queued holder releases outside the mutex' "$DISK" $P/admission.impure.ts "      if (requeued)
        void withMutex(context.ports, context.root, () => removeHeld(context, record.id)).catch(
          keepRunningOnCoordinationError,
        );
      else removeHeld(context, record.id);" "      removeHeld(context, record.id);"
plantswap "$R8" 'review: a re-queued push asks for all it held' "$GRANT" $P/grant.pure.ts "  return { ...request, maximum: holding.cpu };" "  return { ...request, minimum: holding.cpu, maximum: holding.cpu };"
plantswap "$R8" 'review: disk: a re-queued push asks for all it held' "$DISK" $P/grant.pure.ts "  return { ...request, maximum: holding.cpu };" "  return { ...request, minimum: holding.cpu, maximum: holding.cpu };"
plantswap "$R8" 'review: a re-granted holder heartbeats what it held' "$DISK" $P/admission.impure.ts "  holder.record = granted;
" ""
plantswap "$R8" 'review: probe: a dead pid keeps its lease until its heartbeat is stale' "$PROBE" $P/reclaim.pure.ts "  return !alive || now - record.heartbeatAt > RECORD_STALE_MILLISECONDS;" "  return now - record.heartbeatAt > RECORD_STALE_MILLISECONDS;"
