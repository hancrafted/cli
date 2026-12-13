import type { AbsolutePath, Lease, LeaseId, Ports } from '@hancrafted/kernel';
import { withMutex } from '../store/admission-mutex.impure.ts';
import type { LeaseStore } from '../store/lease-store.impure.ts';
import { decide } from './grant.pure.ts';
import { timeoutScaleFor } from './load.pure.ts';
import type { Holding, LeaseRecord, Standing, TicketRecord } from './pool.types.ts';
import { reclaimable } from './reclaim.pure.ts';

const HEARTBEAT_MILLISECONDS = 5_000;

export type SlotPorts = Pick<Ports, 'fs' | 'proc' | 'clock' | 'machine'>;

export interface PoolContext {
  readonly ports: SlotPorts;
  readonly root: AbsolutePath;
  readonly capacity: number;
  readonly store: LeaseStore;
  readonly idle: () => Promise<number>;
  readonly sleepers: Set<() => void>;
  readonly nextId: () => LeaseId;
}

interface Inspection {
  readonly live: Standing;
  readonly dead: { readonly leases: readonly LeaseRecord[]; readonly tickets: readonly TicketRecord[] };
}

function split<T extends { pid: number; heartbeatAt: LeaseRecord['heartbeatAt'] }>(
  { ports }: PoolContext,
  records: readonly T[],
): { live: T[]; dead: T[] } {
  const now = ports.clock.now();
  const verdicts = records.map((record) => reclaimable(record, ports.proc.isAlive(record.pid), now));
  return { live: records.filter((_, index) => !verdicts[index]), dead: records.filter((_, index) => verdicts[index]) };
}

export function inspect(context: PoolContext): Inspection {
  const leases = split(context, context.store.leases());
  const tickets = split(context, context.store.tickets());
  return { live: { leases: leases.live, queue: tickets.live }, dead: { leases: leases.dead, tickets: tickets.dead } };
}

function reclaim(context: PoolContext): Standing {
  const { live, dead } = inspect(context);
  for (const { id } of dead.leases) context.store.removeLease(id);
  for (const { id } of dead.tickets) context.store.removeTicket(id);
  return live;
}

function beat(context: PoolContext, record: LeaseRecord): void {
  try {
    context.store.putLease({ ...record, heartbeatAt: context.ports.clock.now() });
  } catch {
    return;
  }
}

function leaseOf(context: PoolContext, record: LeaseRecord, timeoutScale: number): Lease {
  const stopHeartbeat = context.ports.clock.repeat(HEARTBEAT_MILLISECONDS, () => beat(context, record));
  let released = false;
  return {
    id: record.id,
    cpu: record.holding.kind === 'cpu' ? record.holding.cpu : 0,
    timeoutScale,
    environment: {},
    release() {
      if (released) return;
      released = true;
      stopHeartbeat();
      context.store.removeLease(record.id);
      for (const wake of [...context.sleepers]) wake();
    },
  };
}

function grant(context: PoolContext, ticket: TicketRecord, won: { holding: Holding; idle: number }): Lease {
  const now = context.ports.clock.now();
  const record: LeaseRecord = {
    id: ticket.id,
    pid: context.ports.proc.pid,
    owner: ticket.owner,
    holding: won.holding,
    grantedAt: now,
    heartbeatAt: now,
  };
  context.store.putLease(record);
  context.store.removeTicket(ticket.id);
  return leaseOf(context, record, timeoutScaleFor(won.idle));
}

function admit(context: PoolContext, ticket: TicketRecord, idle: number): Lease | undefined {
  const standing = reclaim(context);
  if (!standing.queue.some((queued) => queued.id === ticket.id)) context.store.putTicket(ticket);
  const conditions = { capacity: context.capacity, cores: context.ports.machine.cores, idle };
  const verdict = decide(standing, ticket, conditions);
  return verdict === 'wait' ? undefined : grant(context, ticket, { holding: verdict, idle });
}

export async function attempt(context: PoolContext, ticket: TicketRecord): Promise<Lease | undefined> {
  const idle = await context.idle();
  return withMutex(context.ports, context.root, () => admit(context, ticket, idle));
}
