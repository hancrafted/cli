import { join } from 'node:path';

import type { AbsolutePath, Lease, LeaseId, LeaseOwner, SlotPool, SlotRequest } from '@hancrafted/kernel';

import { leaseStore } from '../store/lease-store.impure.ts';
import { decodeTicket, encode } from '../store/record-codec.pure.ts';
import type { TicketRecord } from '../store/records.types.ts';
import { attempt, inspect, withdraw } from './admission.impure.ts';
import type { PoolContext, SlotPorts } from './admission.types.ts';
import { loadMeter } from './load-meter.impure.ts';
import { poolSwitch } from './pool-switch.impure.ts';
import type { PoolLimits, PoolSwitch, WithoutPool } from './pool.types.ts';
import { snapshotOf } from './snapshot.pure.ts';

const POLL_MILLISECONDS = 250;

interface Want {
  readonly request: SlotRequest;
  readonly owner: LeaseOwner;
}

let poolsCreated = 0;

function contextFor(
  ports: SlotPorts,
  { capacity, pushReserve }: PoolLimits,
  { root, turnsOff }: Pick<PoolContext, 'root' | 'turnsOff'>,
): PoolContext {
  poolsCreated += 1;
  const instance = poolsCreated;
  let serial = 0;
  return {
    ports,
    root,
    capacity: Math.max(Math.floor(capacity), 1),
    pushReserve,
    store: leaseStore(ports.fs, root),
    turnsOff,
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

function releasingWithout(lease: Lease, { turnsOff }: PoolSwitch): Lease {
  const release = (): void => {
    try {
      lease.release();
    } catch (error) {
      if (!turnsOff(error)) throw error;
    }
  };
  return { ...lease, release };
}

export function slotPool(ports: SlotPorts, limits: PoolLimits, withoutPool?: WithoutPool): SlotPool {
  const root = join(ports.machine.stateDirectory, 'slots') as AbsolutePath;
  const token = `${ports.proc.pid}-${ports.clock.now()}-probe`;
  const power = poolSwitch({ fs: ports.fs, root, token }, withoutPool);
  const context = contextFor(ports, limits, { root, turnsOff: power.turnsOff });
  const acquire: SlotPool['acquire'] = async (request, owner, signal) => {
    const replacement = power.replacement();
    if (replacement !== undefined) return replacement.acquire(request, owner, signal);
    try {
      return releasingWithout(await acquireLease(context, { request, owner }, signal), power);
    } catch (error) {
      if (!power.turnsOff(error)) throw error;
      signal?.throwIfAborted();
      return acquire(request, owner, signal);
    }
  };
  return {
    acquire,
    snapshot: () => power.replacement()?.snapshot() ?? snapshotOf(inspect(context).live, context),
  };
}
