import { memoryPorts, type MemorySeed } from '@hancrafted/host/testing';
import type { AbsolutePath, Lease, SlotPool } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';
import { cpu, leaseRecord, owner, port, ticketRecord, at } from '../fixtures/records.pure.ts';
import { after, watched } from '../fixtures/watched-clock.impure.ts';
import { leaseStore } from '../store/lease-store.impure.ts';
import { slotPool } from './slot-pool.impure.ts';

const root = '/state/slots' as AbsolutePath;
const quarterIdle = [[{ idle: 0, busy: 0 }], [{ idle: 25, busy: 75 }]];
const saturated = [[{ idle: 0, busy: 0 }], [{ idle: 0, busy: 100 }]];
const idleThenBusy = [[{ idle: 0, busy: 0 }], [{ idle: 100, busy: 0 }], [{ idle: 100, busy: 300 }]];
const idleThenBusyThenEasing = [
  [{ idle: 0, busy: 0 }],
  [{ idle: 100, busy: 0 }],
  [{ idle: 100, busy: 300 }],
  [{ idle: 160, busy: 340 }],
];
const SCALE_AT_NO_IDLE = 1 / 0.01 / 1.5;

function machine(seed: MemorySeed = {}) {
  const alive = new Set<number>();
  const base = memoryPorts({ cores: 8, ...seed, isAlive: (pid) => alive.has(pid) });
  const store = leaseStore(base.fs, root);
  const poolFor = (pid: number, capacity: number, onSleep: () => void = () => undefined): SlotPool => {
    alive.add(pid);
    return slotPool(watched({ ...base, proc: { ...base.proc, pid } }, onSleep), capacity);
  };
  const after_ = (milliseconds: number, action: () => void) => after(base.clock, milliseconds, action);
  return { base, store, alive, poolFor, after: after_ };
}

const seededLease = (pid: number, cpus: number, heartbeatAt: number) =>
  leaseRecord({
    id: `${pid}-seed`,
    pid,
    holding: { kind: 'cpu', cpu: cpus },
    grantedAt: at(heartbeatAt),
    heartbeatAt: at(heartbeatAt),
  });

function refusingRecords(world: ReturnType<typeof machine>, pid: number) {
  const state = { refusing: false };
  const refuse = (path: string): void => {
    if (state.refusing && /\/(leases|tickets)\//.test(path)) throw new Error('a defect in the pool');
  };
  const fs = {
    ...world.base.fs,
    write: (...args: Parameters<typeof world.base.fs.write>) => {
      refuse(args[0]);
      world.base.fs.write(...args);
    },
    remove: (...args: Parameters<typeof world.base.fs.remove>) => {
      refuse(args[0]);
      return world.base.fs.remove(...args);
    },
  };
  world.alive.add(pid);
  const ports = watched({ ...world.base, fs, proc: { ...world.base.proc, pid } }, () => undefined);
  const pool = slotPool(ports, 4);
  return { pool, state };
}

const settled = () => new Promise((done) => setTimeout(done, 0));

async function unhandledDuring(action: () => Promise<void>): Promise<unknown[]> {
  const seen: unknown[] = [];
  const listener = (reason: unknown) => seen.push(reason);
  process.on('unhandledRejection', listener);
  try {
    await action();
    await settled();
  } finally {
    process.off('unhandledRejection', listener);
  }
  return seen;
}

describe('success cases', () => {
  describe('slotPool', () => {
    it('grants a cpu request the free slots up to its maximum and lists the holder', async () => {
      // ARRANGE
      const world = machine();
      const pool = world.poolFor(11, 4);
      // ACT
      const lease = await pool.acquire(cpu(2, 8), owner);
      // ASSERT
      expect(lease.cpu).toBe(4);
      expect(pool.snapshot()).toEqual({
        bounded: true,
        capacity: 4,
        holders: [{ id: lease.id, owner, cpu: 4 }],
        waiting: [],
      });
    });

    it('splits the capacity between two processes and never grants more than the pool owns', async () => {
      // ARRANGE
      const world = machine();
      const first = world.poolFor(11, 4);
      const second = world.poolFor(12, 4);
      // ACT
      const early = await first.acquire(cpu(1, 2), owner);
      const late = await second.acquire(cpu(1, 4), owner);
      // ASSERT
      expect([early.cpu, late.cpu]).toEqual([2, 2]);
    });

    it('grants an exclusive resource as a lease with no cpu and lists the resource', async () => {
      // ARRANGE
      const world = machine();
      const pool = world.poolFor(11, 4);
      // ACT
      const lease = await pool.acquire(port(4318), owner);
      // ASSERT
      expect(lease.cpu).toBe(0);
      expect(pool.snapshot().holders).toEqual([{ id: lease.id, owner, cpu: 0, resource: 'port:4318' }]);
    });

    it('keeps a waiter waiting until the holder releases, then grants it the freed slots', async () => {
      // ARRANGE
      const world = machine();
      const holder = await world.poolFor(11, 4).acquire(cpu(1, 4), owner);
      let whileWaiting: ReturnType<SlotPool['snapshot']> | undefined;
      const waiterPool = world.poolFor(
        12,
        4,
        world.after(500, () => {
          whileWaiting = waiterPool.snapshot();
          holder.release();
        }),
      );
      // ACT
      const waiter = await waiterPool.acquire(cpu(2, 4), owner);
      // ASSERT
      expect(whileWaiting?.waiting.map((waiting) => waiting.request)).toEqual([cpu(2, 4)]);
      expect(whileWaiting?.holders.map((held) => held.cpu)).toEqual([4]);
      expect(waiter.cpu).toBe(4);
    });

    it('waits for an exclusive resource another process holds and takes it on release', async () => {
      // ARRANGE
      const world = machine();
      const holder = await world.poolFor(11, 4).acquire(port(4318), owner);
      const waiterPool = world.poolFor(
        12,
        4,
        world.after(500, () => holder.release()),
      );
      // ACT
      const waiter = await waiterPool.acquire(port(4318), owner);
      // ASSERT
      expect(waiterPool.snapshot().holders.map((held) => held.resource)).toEqual(['port:4318']);
      expect(waiter.cpu).toBe(0);
    });

    it('scales the timeout and the grant by the machine load it measures when it acquires', async () => {
      // ARRANGE
      const world = machine({ cpuTimes: quarterIdle });
      const pool = world.poolFor(11, 8);
      // ACT
      const lease = await pool.acquire(cpu(1, 8), owner);
      // ASSERT
      expect(lease.cpu).toBe(2);
      expect(lease.timeoutScale).toBeCloseTo(1 / 0.25 / 1.5, 5);
    });

    it('measures the load again at a later acquire, so a machine that got busy stretches the next timeout', async () => {
      // ARRANGE
      const world = machine({ cpuTimes: idleThenBusy });
      const pool = world.poolFor(11, 8);
      const first = await pool.acquire(cpu(1, 1), owner);
      first.release();
      await world.base.clock.sleep(1_500);
      // ACT
      const second = await pool.acquire(cpu(1, 1), owner);
      // ASSERT
      expect([first.timeoutScale, second.timeoutScale]).toEqual([1, SCALE_AT_NO_IDLE]);
    });

    it('reuses a load reading less than a second old instead of sampling again', async () => {
      // ARRANGE
      const world = machine({ cpuTimes: idleThenBusy });
      const pool = world.poolFor(11, 8);
      const first = await pool.acquire(cpu(1, 1), owner);
      first.release();
      await world.base.clock.sleep(500);
      // ACT
      const second = await pool.acquire(cpu(1, 1), owner);
      // ASSERT
      expect(second.timeoutScale).toBe(1);
    });

    it('measures afresh when the last reading is older than five seconds, not an average over the gap', async () => {
      // ARRANGE
      const world = machine({ cpuTimes: idleThenBusyThenEasing });
      const pool = world.poolFor(11, 8);
      const first = await pool.acquire(cpu(1, 1), owner);
      first.release();
      await world.base.clock.sleep(60_000);
      // ACT
      const second = await pool.acquire(cpu(1, 1), owner);
      // ASSERT
      expect(second.timeoutScale).toBeCloseTo(1 / 0.6 / 1.5, 5);
    });

    it('rewrites the heartbeat of a held lease and stops once it is released', async () => {
      // ARRANGE
      const world = machine();
      const lease = await world.poolFor(11, 4).acquire(cpu(1, 4), owner);
      const before = world.store.leases()[0]?.heartbeatAt ?? 0;
      // ACT
      await world.base.clock.sleep(5_000);
      await new Promise((settled) => setTimeout(settled, 0));
      const during = world.store.leases()[0]?.heartbeatAt ?? 0;
      lease.release();
      await world.base.clock.sleep(10_000);
      // ASSERT
      expect(during).toBeGreaterThan(before);
      expect(world.store.leases()).toEqual([]);
    });
  });
});

describe('failure cases', () => {
  describe('slotPool', () => {
    it('keeps its lease and beats again when a heartbeat throws an error with no code, instead of crashing the run', async () => {
      // ARRANGE
      const world = machine();
      const { pool, state } = refusingRecords(world, 11);
      const lease = await pool.acquire(cpu(1, 4), owner);
      const before = world.store.leases()[0]?.heartbeatAt ?? 0;
      // ACT
      const unhandled = await unhandledDuring(async () => {
        state.refusing = true;
        await world.base.clock.sleep(5_000);
        await settled();
        state.refusing = false;
        await world.base.clock.sleep(5_000);
      });
      const after = world.store.leases()[0]?.heartbeatAt ?? 0;
      lease.release();
      // ASSERT
      expect(unhandled).toEqual([]);
      expect(after).toBeGreaterThan(before);
    });

    it('releases a re-queued holder without crashing the run when removing its records throws an error with no code', async () => {
      // ARRANGE
      const world = machine();
      const { pool, state } = refusingRecords(world, 11);
      const stalled = await pool.acquire(cpu(1, 4), owner);
      const unhandledWhileStalled = await unhandledDuring(async () => {
        state.refusing = true;
        await world.base.clock.sleep(61_000);
        await settled();
      });
      const successor = await world.poolFor(12, 4).acquire(cpu(1, 4), owner);
      state.refusing = false;
      await world.base.clock.sleep(5_000);
      await settled();
      const requeued = world.store.tickets().map((ticket) => ticket.id);
      // ACT
      state.refusing = true;
      const unhandledAtRelease = await unhandledDuring(async () => stalled.release());
      successor.release();
      // ASSERT
      expect(requeued).toEqual([stalled.id]);
      expect([...unhandledWhileStalled, ...unhandledAtRelease]).toEqual([]);
    });

    it('releases idempotently, so a second release frees nothing that another lease holds', async () => {
      // ARRANGE
      const world = machine();
      const first = await world.poolFor(11, 8).acquire(cpu(1, 2), owner);
      const second = await world.poolFor(12, 8).acquire(cpu(1, 2), owner);
      // ACT
      first.release();
      first.release();
      // ASSERT
      expect(world.store.leases().map((record) => record.id)).toEqual([second.id]);
    });

    it('rejects a request whose signal is already aborted and writes no ticket', async () => {
      // ARRANGE
      const world = machine();
      const controller = new AbortController();
      controller.abort();
      // ACT
      const outcome = world.poolFor(11, 4).acquire(cpu(1, 4), owner, controller.signal);
      // ASSERT
      await expect(outcome).rejects.toThrow();
      expect(world.store.tickets()).toEqual([]);
    });

    it('rejects a waiting request when its signal aborts and removes its ticket', async () => {
      // ARRANGE
      const world = machine();
      await world.poolFor(11, 4).acquire(cpu(1, 4), owner);
      const controller = new AbortController();
      const waiterPool = world.poolFor(
        12,
        4,
        world.after(500, () => controller.abort()),
      );
      // ACT
      const outcome = waiterPool.acquire(cpu(2, 4), owner, controller.signal);
      // ASSERT
      await expect(outcome).rejects.toThrow();
      expect(waiterPool.snapshot().waiting).toEqual([]);
    });

    it('refuses at once a request its own ticket could not record, instead of waiting without end', async () => {
      // ARRANGE
      const world = machine();
      const pool = world.poolFor(11, 4);
      const unrecordable = [
        { kind: 'exclusive', resource: 'port:1.5' },
        { kind: 'exclusive', resource: 'tool:' },
        { kind: 'cpu', minimum: 1, maximum: Number.POSITIVE_INFINITY },
        { kind: 'cpu', minimum: -1, maximum: 2 },
      ] as const;
      // ACT
      const outcomes = await Promise.allSettled(unrecordable.map((request) => pool.acquire(request, owner)));
      // ASSERT
      expect(outcomes.map((outcome) => outcome.status)).toEqual(['rejected', 'rejected', 'rejected', 'rejected']);
      for (const outcome of outcomes) {
        expect(outcome.status === 'rejected' ? String(outcome.reason) : '').toMatch(/cannot be recorded/);
      }
      expect(world.store.tickets()).toEqual([]);
    });

    it('keeps the lease of a live process with a fresh heartbeat, so a waiter keeps waiting', async () => {
      // ARRANGE
      const world = machine({ startedAt: 100_000 });
      world.alive.add(99);
      world.store.putLease(seededLease(99, 4, 100_000));
      const controller = new AbortController();
      const waiterPool = world.poolFor(
        12,
        4,
        world.after(1_500, () => controller.abort()),
      );
      // ACT
      const outcome = waiterPool.acquire(cpu(1, 4), owner, controller.signal);
      // ASSERT
      await expect(outcome).rejects.toThrow();
      expect(world.store.leases().map((record) => record.pid)).toEqual([99]);
    });
  });
});

describe('edge cases', () => {
  describe('slotPool', () => {
    it('reclaims the lease of a process that died and grants its slots', async () => {
      // ARRANGE
      const world = machine({ startedAt: 100_000 });
      world.store.putLease(seededLease(99, 4, 100_000));
      // ACT
      const lease = await world.poolFor(12, 4).acquire(cpu(1, 4), owner);
      // ASSERT
      expect(lease.cpu).toBe(4);
      expect(world.store.leases().map((record) => record.pid)).toEqual([12]);
    });

    it('reclaims the lease of a live process whose heartbeat is older than 60 seconds', async () => {
      // ARRANGE
      const world = machine({ startedAt: 100_000 });
      world.alive.add(99);
      world.store.putLease(seededLease(99, 4, 100_000 - 60_001));
      // ACT
      const lease = await world.poolFor(12, 4).acquire(cpu(1, 4), owner);
      // ASSERT
      expect(lease.cpu).toBe(4);
    });

    it('drops the ticket of a waiter whose process died, so it never blocks the queue', async () => {
      // ARRANGE
      const world = machine({ startedAt: 100_000 });
      world.store.putTicket(
        ticketRecord({ id: '99-ticket', pid: 99, request: cpu(4, 4), createdAt: at(99_000), heartbeatAt: at(99_000) }),
      );
      // ACT
      const lease = await world.poolFor(12, 4).acquire(cpu(4, 4), owner);
      // ASSERT
      expect(lease.cpu).toBe(4);
      expect(world.store.tickets()).toEqual([]);
    });

    it('lists only live records in a snapshot and removes nothing', () => {
      // ARRANGE
      const world = machine({ startedAt: 100_000 });
      world.store.putLease(seededLease(99, 4, 100_000));
      const pool = world.poolFor(12, 4);
      // ACT
      const snapshot = pool.snapshot();
      // ASSERT
      expect(snapshot.holders).toEqual([]);
      expect(world.store.leases()).toHaveLength(1);
    });

    it('serves waiters in arrival order across processes', async () => {
      // ARRANGE
      const world = machine();
      const holder = await world.poolFor(11, 4).acquire(cpu(1, 4), owner);
      const order: string[] = [];
      const early = world.poolFor(
        12,
        4,
        world.after(1_000, () => holder.release()),
      );
      const late = world.poolFor(13, 4);
      const serve = async (pool: SlotPool, name: string): Promise<Lease> => {
        const lease = await pool.acquire(cpu(4, 4), owner);
        order.push(name);
        lease.release();
        return lease;
      };
      // ACT
      const first = serve(early, 'early');
      await world.base.clock.sleep(10);
      const second = serve(late, 'late');
      await Promise.all([first, second]);
      // ASSERT
      expect(order).toEqual(['early', 'late']);
    });

    it('serves a push waiter before an earlier waiter of a lower class', async () => {
      // ARRANGE
      const world = machine();
      const holder = await world.poolFor(11, 4).acquire(cpu(1, 4), owner);
      const order: string[] = [];
      const early = world.poolFor(
        12,
        4,
        world.after(1_000, () => holder.release()),
      );
      const late = world.poolFor(13, 4);
      const serve = async (pool: SlotPool, name: string, priority: 'push' | 'other'): Promise<Lease> => {
        const lease = await pool.acquire(cpu(4, 4, priority), owner);
        order.push(name);
        lease.release();
        return lease;
      };
      // ACT
      const first = serve(early, 'early other', 'other');
      await world.base.clock.sleep(10);
      const second = serve(late, 'late push', 'push');
      await Promise.all([first, second]);
      // ASSERT
      expect(order).toEqual(['late push', 'early other']);
    });

    it('re-files its ticket when another process reclaimed it while it waited', async () => {
      // ARRANGE
      const world = machine();
      const holder = await world.poolFor(11, 4).acquire(cpu(1, 4), owner);
      const reclaimTickets = world.after(400, () => {
        for (const ticket of world.store.tickets()) world.store.removeTicket(ticket.id);
      });
      const release = world.after(1_000, () => holder.release());
      const waiterPool = world.poolFor(12, 4, () => {
        reclaimTickets();
        release();
      });
      // ACT
      const waiter = await waiterPool.acquire(cpu(2, 4), owner);
      // ASSERT
      expect(waiter.cpu).toBe(4);
    });

    it('grants a re-filed ticket in the same attempt that re-files it, not one poll later', async () => {
      // ARRANGE
      const world = machine();
      let reclaimed = false;
      const pool = world.poolFor(12, 4, () => {
        if (reclaimed) return;
        reclaimed = world.store.tickets().length > 0;
        for (const ticket of world.store.tickets()) world.store.removeTicket(ticket.id);
      });
      const started = world.base.clock.now();
      // ACT
      const lease = await pool.acquire(cpu(2, 4), owner);
      // ASSERT
      expect(lease.cpu).toBe(4);
      expect(world.base.clock.now() - started).toBeLessThan(250);
    });

    it('keeps its ticket fresh while it waits past 60 seconds, so it is still granted when the holder releases', async () => {
      // ARRANGE
      const world = machine();
      const holder = await world.poolFor(11, 4).acquire(cpu(1, 4), owner);
      const giveUp = new AbortController();
      const release = world.after(65_000, () => holder.release());
      const abort = world.after(70_000, () => giveUp.abort());
      const waiterPool = world.poolFor(12, 4, () => {
        release();
        abort();
      });
      // ACT
      const waiter = await waiterPool.acquire(cpu(2, 4), owner, giveUp.signal);
      // ASSERT
      expect(waiter.cpu).toBe(4);
    });

    it('admits a push at once while a test step of another class runs, from the slots that step left free', async () => {
      // ARRANGE
      const world = machine({ cores: 16 });
      const test = await world.poolFor(11, 15).acquire(cpu(2, 15), owner);
      // ACT
      const push = await world.poolFor(12, 15).acquire(cpu(2, 15, 'push'), owner);
      // ASSERT
      expect([test.cpu, push.cpu]).toEqual([13, 2]);
    });

    it('grants a lone request its minimum even when outside load leaves no idle core', async () => {
      // ARRANGE
      const world = machine({ cpuTimes: saturated });
      const pool = world.poolFor(11, 8);
      // ACT
      const lease = await pool.acquire(cpu(2, 8), owner);
      // ASSERT
      expect(lease.cpu).toBe(2);
    });
  });
});
