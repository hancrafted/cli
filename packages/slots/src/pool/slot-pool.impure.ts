import { join } from 'node:path';
import type { AbsolutePath, LeaseId, LeaseOwner, SlotPool, SlotRequest } from '@hancrafted/kernel';
import { leaseStore } from '../store/lease-store.impure.ts';
import { decodeTicket, encode } from '../store/record-codec.pure.ts';
import { attempt, inspect, withdraw } from './admission.impure.ts';
import type { PoolContext, SlotPorts } from './admission.types.ts';
import { loadMeter } from './load-meter.impure.ts';
import type { TicketRecord } from '../store/records.types.ts';
import type { PoolLimits } from './pool.types.ts';
import { snapshotOf } from './snapshot.pure.ts';

const POLL_MILLISECONDS = 250;

interface Want {
  readonly request: SlotRequest;
  readonly owner: LeaseOwner;
}

let poolsCreated = 0;

function contextFor(ports: SlotPorts, { capacity, pushReserve }: PoolLimits): PoolContext {
  const root = join(ports.machine.stateDirectory, 'slots') as AbsolutePath;
  poolsCreated += 1;
  const instance = poolsCreated;
  let serial = 0;
  return {
    ports,
    root,
    capacity: Math.max(Math.floor(capacity), 1),
    pushReserve,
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

async function acquireLease(context: PoolContext, want: Want, signal: AbortSignal | undefined) {
  signal?.throwIfAborted();
  const ticket = newTicket(context, want);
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
    }
  } catch (error) {
    await withdraw(context, ticket);
    throw error;
  }
}

export function slotPool(ports: SlotPorts, limits: PoolLimits): SlotPool {
  const context = contextFor(ports, limits);
  return {
    acquire: (request, owner, signal) => acquireLease(context, { request, owner }, signal),
    snapshot: () => snapshotOf(inspect(context).live, context.capacity),
  };
}
