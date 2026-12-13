import type { PoolContext } from './admission.types.ts';
import { join } from 'node:path';
import type { AbsolutePath, Lease } from '@hancrafted/kernel';
import { withMutex } from '../mutex/mutex.impure.ts';
import { cpuOf, decide, heldAs } from './grant.pure.ts';
import { timeoutScaleFor } from './load.pure.ts';
import type { LeaseRecord, RecordBase, TicketRecord } from '../store/records.types.ts';
import type { Grant, Standing } from './pool.types.ts';
import { HEARTBEAT_MILLISECONDS, litter, reclaimable } from './reclaim.pure.ts';

interface Inspection {
  readonly live: Standing;
  readonly dead: { readonly leases: readonly LeaseRecord[]; readonly tickets: readonly TicketRecord[] };
}

function split<T extends RecordBase>({ ports }: PoolContext, records: readonly T[]): { live: T[]; dead: T[] } {
  const now = ports.clock.now();
  const verdicts = records.map((record) => reclaimable(record, ports.proc.isAlive(record.pid), now));
  return { live: records.filter((_, index) => !verdicts[index]), dead: records.filter((_, index) => verdicts[index]) };
}

export function inspect(context: PoolContext): Inspection {
  const leases = split(context, context.store.leases());
  const tickets = split(context, context.store.tickets());
  return { live: { leases: leases.live, queue: tickets.live }, dead: { leases: leases.dead, tickets: tickets.dead } };
}

function sweep({ ports, root }: PoolContext): void {
  const now = ports.clock.now();
  const places = [
    { place: 'pool', folder: root },
    { place: 'records', folder: join(root, 'leases') },
    { place: 'records', folder: join(root, 'tickets') },
  ] as const;
  for (const { place, folder } of places) {
    for (const { name } of ports.fs.list(folder as AbsolutePath) ?? []) {
      const path = join(folder, name) as AbsolutePath;
      if (litter({ place, name, modifiedAt: ports.fs.modifiedAt(path) }, now)) ports.fs.remove(path);
    }
  }
}

function reclaim(context: PoolContext): Standing {
  sweep(context);
  const { live, dead } = inspect(context);
  for (const { id } of dead.leases) context.store.removeLease(id);
  for (const { id } of dead.tickets) context.store.removeTicket(id);
  return live;
}

interface Holder {
  record: LeaseRecord;
  readonly ticket: TicketRecord;
  standing: 'held' | 'requeued' | 'released';
}

function keep(context: PoolContext, holder: Holder, idle: number): void {
  if (holder.standing === 'released') return;
  if (holder.standing === 'held' && context.store.hasLease(holder.record.id)) {
    context.store.putLease({ ...holder.record, heartbeatAt: context.ports.clock.now() });
    return;
  }
  holder.standing = 'requeued';
  const requeue = { ...holder.ticket, request: heldAs(holder.ticket.request, holder.record.holding) };
  const granted = admit(context, requeue, idle);
  if (granted === undefined) return;
  holder.record = granted;
  holder.standing = 'held';
}

function retryUnlessDefect(error: unknown): void {
  if (!(error instanceof Error && 'code' in error)) throw error;
}

function heartbeat(context: PoolContext, holder: Holder): () => void {
  let beating = false;
  return context.ports.clock.repeat(HEARTBEAT_MILLISECONDS, () => {
    if (beating) return;
    beating = true;
    void context
      .idle()
      .then((idle) => withMutex(context.ports, context.root, () => keep(context, holder, idle)))
      .catch(retryUnlessDefect)
      .finally(() => {
        beating = false;
      });
  });
}

function removeHeld(context: PoolContext, id: LeaseRecord['id']): void {
  context.store.removeLease(id);
  context.store.removeTicket(id);
  for (const wake of [...context.sleepers]) wake();
}

function leaseOf(context: PoolContext, holder: Holder, timeoutScale: number): Lease {
  const { record } = holder;
  const stopHeartbeat = heartbeat(context, holder);
  return {
    id: record.id,
    cpu: cpuOf(record.holding),
    timeoutScale,
    environment: {},
    release() {
      if (holder.standing === 'released') return;
      const requeued = holder.standing === 'requeued';
      holder.standing = 'released';
      stopHeartbeat();
      if (requeued)
        void withMutex(context.ports, context.root, () => removeHeld(context, record.id)).catch(retryUnlessDefect);
      else removeHeld(context, record.id);
    },
  };
}

function filedQueue(context: PoolContext, queue: readonly TicketRecord[], ticket: TicketRecord): TicketRecord[] {
  const now = context.ports.clock.now();
  const filed = queue.find((queued) => queued.id === ticket.id);
  if (filed !== undefined && now - filed.heartbeatAt < HEARTBEAT_MILLISECONDS) return [...queue];
  const fresh = { ...ticket, heartbeatAt: now };
  context.store.putTicket(fresh);
  return [...queue.filter((queued) => queued.id !== ticket.id), fresh];
}

function apply(context: PoolContext, grants: readonly Grant[]): LeaseRecord[] {
  const now = context.ports.clock.now();
  return grants.map(({ ticket, holding }) => {
    const record: LeaseRecord = {
      id: ticket.id,
      pid: ticket.pid,
      owner: ticket.owner,
      holding,
      grantedAt: now,
      heartbeatAt: now,
    };
    context.store.putLease(record);
    context.store.removeTicket(ticket.id);
    return record;
  });
}

function admit(context: PoolContext, ticket: TicketRecord, idle: number): LeaseRecord | undefined {
  const standing = reclaim(context);
  const granted = standing.leases.find((record) => record.id === ticket.id);
  if (granted !== undefined) return granted;
  const queue = filedQueue(context, standing.queue, ticket);
  const conditions = { capacity: context.capacity, cores: context.ports.machine.cores, idle };
  const records = apply(context, decide({ leases: standing.leases, queue }, conditions));
  if (records.some((record) => record.id !== ticket.id)) for (const wake of [...context.sleepers]) wake();
  return records.find((record) => record.id === ticket.id);
}

export async function attempt(context: PoolContext, ticket: TicketRecord): Promise<Lease | undefined> {
  const idle = await context.idle();
  const record = await withMutex(context.ports, context.root, () => admit(context, ticket, idle));
  if (record === undefined) return undefined;
  return leaseOf(context, { record, ticket, standing: 'held' }, timeoutScaleFor(idle));
}

export function withdraw(context: PoolContext, ticket: TicketRecord): Promise<void> {
  return withMutex(context.ports, context.root, () => {
    context.store.removeTicket(ticket.id);
    context.store.removeLease(ticket.id);
  });
}
