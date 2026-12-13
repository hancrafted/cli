import { join } from 'node:path';
import type { AbsolutePath, LeaseId, LeaseOwner, SlotPool, SlotRequest } from '@hancrafted/kernel';
import { leaseStore } from '../store/lease-store.impure.ts';
import { decodeTicket, encode } from '../store/record-codec.pure.ts';
import { attempt, inspect } from './admission.impure.ts';
import type { PoolContext, SlotPorts } from './admission.types.ts';
import { loadMeter } from './load-meter.impure.ts';
import type { TicketRecord } from './pool.types.ts';
import { snapshotOf } from './snapshot.pure.ts';

const POLL_MILLISECONDS = 250;
const TICKET_HEARTBEAT_MILLISECONDS = 5_000;

interface Want {
  readonly request: SlotRequest;
  readonly owner: LeaseOwner;
}

let poolsCreated = 0;

function contextFor(ports: SlotPorts, capacity: number): PoolContext {
  const root = join(ports.machine.stateDirectory, 'slots') as AbsolutePath;
  poolsCreated += 1;
  const instance = poolsCreated;
  let serial = 0;
  return {
    ports,
    root,
    capacity: Math.max(Math.floor(capacity), 1),
    store: leaseStore(ports.fs, root),
    idle: loadMeter(ports),
    sleepers: new Set(),
    nextId: () => {
      serial += 1;
      return `${ports.proc.pid}-${ports.clock.now()}-${instance}-${serial}` as LeaseId;
    },
  };
}

function newTicket(context: PoolContext, { request, owner }: Want): TicketRecord {
  const now = context.ports.clock.now();
  return { id: context.nextId(), pid: context.ports.proc.pid, owner, request, createdAt: now, heartbeatAt: now };
}

function pause({ ports, sleepers }: PoolContext, signal: AbortSignal | undefined): Promise<void> {
  return new Promise((resolve) => {
    const done = (): void => {
      sleepers.delete(done);
      signal?.removeEventListener('abort', done);
      resolve();
    };
    sleepers.add(done);
    signal?.addEventListener('abort', done, { once: true });
    void ports.clock.sleep(POLL_MILLISECONDS).then(done);
  });
}

function refreshed(context: PoolContext, ticket: TicketRecord): TicketRecord {
  const now = context.ports.clock.now();
  if (now - ticket.heartbeatAt < TICKET_HEARTBEAT_MILLISECONDS) return ticket;
  const next = { ...ticket, heartbeatAt: now };
  context.store.putTicket(next);
  return next;
}

async function acquireLease(context: PoolContext, want: Want, signal: AbortSignal | undefined) {
  signal?.throwIfAborted();
  let ticket = newTicket(context, want);
  if (decodeTicket(encode(ticket)) === undefined) {
    throw new TypeError(`slot request ${JSON.stringify(want.request)} cannot be recorded in the pool`);
  }
  context.store.putTicket(ticket);
  try {
    for (;;) {
      const lease = await attempt(context, ticket);
      if (lease !== undefined) return lease;
      await pause(context, signal);
      signal?.throwIfAborted();
      ticket = refreshed(context, ticket);
    }
  } catch (error) {
    context.store.removeTicket(ticket.id);
    throw error;
  }
}

export function slotPool(ports: SlotPorts, capacity: number): SlotPool {
  const context = contextFor(ports, capacity);
  return {
    acquire: (request, owner, signal) => acquireLease(context, { request, owner }, signal),
    snapshot: () => snapshotOf(inspect(context).live, context.capacity),
  };
}
