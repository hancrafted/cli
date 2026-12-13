import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { nodePorts } from '@hancrafted/host';
import type { AbsolutePath, LeaseId, LeaseOwner, Ports, SlotPool } from '@hancrafted/kernel';
import { afterEach, describe, expect, it } from 'vitest';
import { leaseStore } from '../store/lease-store.impure.ts';
import { slotPool } from './slot-pool.impure.ts';

const owner: LeaseOwner = { repo: '/repo' as AbsolutePath, worktree: '/repo' as AbsolutePath, label: 'disk' };
const cleanups: (() => void)[] = [];

afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
});

function diskPorts(): { ports: Ports; root: AbsolutePath } {
  const stateDirectory = realpathSync(mkdtempSync(join(tmpdir(), 'slots-disk-'))) as AbsolutePath;
  cleanups.push(() => rmSync(stateDirectory, { recursive: true, force: true }));
  const real = nodePorts();
  return {
    ports: { ...real, machine: { ...real.machine, stateDirectory, cpuTimes: () => [] } },
    root: join(stateDirectory, 'slots') as AbsolutePath,
  };
}

function processSeeing(ports: Ports, idle: number): Ports {
  let tick = 0;
  const cpuTimes = () => {
    tick += 1_000;
    return [{ idle: tick * idle, busy: tick * (1 - idle) }];
  };
  return { ...ports, machine: { ...ports.machine, cores: 16, cpuTimes } };
}

async function filed(root: AbsolutePath, count: number): Promise<void> {
  const store = leaseStore(nodePorts().fs, root);
  while (store.tickets().length < count) await pause(5);
}

async function headNeverPassed(scenario: {
  holder: { pool: SlotPool; cpu: number };
  head: SlotPool;
  behind: SlotPool;
  root: AbsolutePath;
}): Promise<{ waitingWhenBehindGranted: number; headCpu: number }> {
  const { holder, head, behind, root } = scenario;
  const held = await holder.pool.acquire(cpu(holder.cpu, holder.cpu), owner);
  const giveUp = new AbortController();
  const heading = head.acquire(cpu(1, 4), owner, giveUp.signal);
  heading.catch(() => undefined);
  await filed(root, 1);
  const granted = await behind.acquire(cpu(1, 4), owner);
  const waitingWhenBehindGranted = leaseStore(nodePorts().fs, root).tickets().length;
  setTimeout(() => giveUp.abort(), 1_000);
  const headLease = await heading.catch(() => undefined);
  for (const lease of [held, granted, headLease]) lease?.release();
  return { waitingWhenBehindGranted, headCpu: headLease?.cpu ?? 0 };
}

function processAhead(ports: Ports, offsetMilliseconds: number, heartbeatMilliseconds: number): Ports {
  const clock = {
    ...ports.clock,
    now: () => (ports.clock.now() + offsetMilliseconds) as ReturnType<Ports['clock']['now']>,
    repeat: (_: number, task: () => void) => ports.clock.repeat(heartbeatMilliseconds, task),
  };
  return { ...ports, clock };
}

const heldCpu = (root: AbsolutePath): number =>
  leaseStore(nodePorts().fs, root)
    .leases()
    .reduce((sum, record) => sum + (record.holding.kind === 'cpu' ? record.holding.cpu : 0), 0);

function deadPid(): number {
  return spawnSync(process.execPath, ['-e', '']).pid;
}

const cpu = (minimum: number, maximum: number) => ({ kind: 'cpu', minimum, maximum }) as const;
const pause = (milliseconds: number) => new Promise<void>((done) => setTimeout(done, milliseconds));

describe('success cases', () => {
  describe('slotPool over a real directory', () => {
    it('makes a second pool on the same directory wait for the first and take the slots it releases', async () => {
      // ARRANGE
      const { ports } = diskPorts();
      const first = slotPool(ports, 4);
      const second = slotPool(ports, 4);
      const held = await first.acquire(cpu(1, 4), owner);
      setTimeout(() => held.release(), 300);
      // ACT
      const waited = await second.acquire(cpu(2, 4), owner);
      // ASSERT
      expect(held.cpu).toBe(4);
      expect(waited.cpu).toBe(4);
    });

    it('never lets concurrent requests hold more than the capacity at once', async () => {
      // ARRANGE
      const { ports } = diskPorts();
      const pool = slotPool(ports, 4);
      const capacity = 4;
      let inUse = 0;
      let peak = 0;
      const hold = async (): Promise<void> => {
        const lease = await pool.acquire(cpu(2, 2), owner);
        inUse += lease.cpu;
        peak = Math.max(peak, inUse);
        await pause(10);
        inUse -= lease.cpu;
        lease.release();
      };
      // ACT
      await Promise.all(Array.from({ length: 8 }, hold));
      // ASSERT
      expect(peak).toBeLessThanOrEqual(capacity);
      expect(peak).toBeGreaterThan(0);
    });
  });
});

describe('failure cases', () => {
  describe('slotPool over a real directory', () => {
    it('reclaims a lease whose process has exited', async () => {
      // ARRANGE
      const { ports, root } = diskPorts();
      const now = ports.clock.now();
      const stale = {
        id: 'gone-1' as LeaseId,
        pid: deadPid(),
        owner,
        holding: { kind: 'cpu', cpu: 4 },
        grantedAt: now,
        heartbeatAt: now,
      } as const;
      leaseStore(ports.fs, root).putLease(stale);
      // ACT
      const lease = await slotPool(ports, 4).acquire(cpu(1, 4), owner);
      // ASSERT
      expect(lease.cpu).toBe(4);
    });
  });
});

describe('edge cases', () => {
  describe('slotPool over a real directory', () => {
    it('breaks a mutex that a crashed process left behind', async () => {
      // ARRANGE
      const { ports, root } = diskPorts();
      const mutex = join(root, 'mutex');
      mkdirSync(mutex, { recursive: true });
      const acquiredAt = ports.clock.now();
      writeFileSync(join(mutex, 'owner.json'), JSON.stringify({ pid: deadPid(), acquiredAt }));
      // ACT
      const lease = await slotPool(ports, 4).acquire(cpu(1, 2), owner);
      // ASSERT
      expect(lease.cpu).toBe(2);
    });

    it('never grants a ticket behind a waiting head, though the head process reads less idle cpu', async () => {
      // ARRANGE
      const { ports, root } = diskPorts();
      const scenario = {
        holder: { pool: slotPool(processSeeing(ports, 1), 15), cpu: 8 },
        head: slotPool(processSeeing(ports, 0.05), 15),
        behind: slotPool(processSeeing(ports, 0.5), 15),
        root,
      };
      // ACT
      const actual = await headNeverPassed(scenario);
      // ASSERT
      expect(actual.waitingWhenBehindGranted).toBe(0);
      expect(actual.headCpu).toBeGreaterThan(0);
    });

    it('never grants a ticket behind a waiting head, though the head process has a smaller capacity', async () => {
      // ARRANGE
      const { ports, root } = diskPorts();
      const scenario = {
        holder: { pool: slotPool(processSeeing(ports, 1), 15), cpu: 6 },
        head: slotPool(processSeeing(ports, 1), 4),
        behind: slotPool(processSeeing(ports, 1), 15),
        root,
      };
      // ACT
      const actual = await headNeverPassed(scenario);
      // ASSERT
      expect(actual.waitingWhenBehindGranted).toBe(0);
      expect(actual.headCpu).toBeGreaterThan(0);
    });

    it('re-queues a lease another process reclaimed after a stall instead of writing it back over capacity', async () => {
      // ARRANGE
      const { ports, root } = diskPorts();
      const stalled = await slotPool(processAhead(ports, 0, 100), 4).acquire(cpu(1, 4), owner);
      const successor = await slotPool(processAhead(ports, 61_000, 5_000), 4).acquire(cpu(1, 4), owner);
      // ACT
      await pause(400);
      const whileBothRun = {
        held: heldCpu(root),
        waiting: leaseStore(nodePorts().fs, root)
          .tickets()
          .map((ticket) => ticket.id),
      };
      successor.release();
      await pause(400);
      const afterSuccessor = leaseStore(nodePorts().fs, root)
        .leases()
        .map((record) => record.id);
      stalled.release();
      // ASSERT
      expect([stalled.cpu, successor.cpu]).toEqual([4, 4]);
      expect(whileBothRun).toEqual({ held: 4, waiting: [stalled.id] });
      expect(afterSuccessor).toEqual([stalled.id]);
      expect(heldCpu(root)).toBe(0);
    });

    it('sweeps what a crash left behind once it is old, and keeps what a live process may still use', async () => {
      // ARRANGE
      const { ports, root } = diskPorts();
      const leftovers = [
        'mutex.staging.1-1-1',
        'break.taken.1-1-2',
        'leases/a.json.1.ab.tmp',
        'tickets/b.json.1.cd.tmp',
      ];
      const fresh = ['mutex.staging.2-2-1', 'leases/c.json.2.ef.tmp'];
      mkdirSync(join(root, 'leases'), { recursive: true });
      mkdirSync(join(root, 'tickets'), { recursive: true });
      for (const name of [...leftovers, ...fresh]) {
        if (name.endsWith('.tmp')) writeFileSync(join(root, name), '{');
        else mkdirSync(join(root, name));
      }
      const twoMinutesAgo = new Date(ports.clock.now() - 120_000);
      for (const name of leftovers) utimesSync(join(root, name), twoMinutesAgo, twoMinutesAgo);
      // ACT
      const lease = await slotPool(ports, 4).acquire(cpu(1, 2), owner);
      lease.release();
      // ASSERT
      expect(leftovers.filter((name) => existsSync(join(root, name)))).toEqual([]);
      expect(fresh.filter((name) => existsSync(join(root, name)))).toEqual(fresh);
    });

    it('leaves no lease, ticket or mutex behind once every lease is released', async () => {
      // ARRANGE
      const { ports, root } = diskPorts();
      const pool = slotPool(ports, 4);
      // ACT
      const lease = await pool.acquire(cpu(1, 2), owner);
      lease.release();
      // ASSERT
      const store = leaseStore(ports.fs, root);
      expect([store.leases(), store.tickets()]).toEqual([[], []]);
      expect(ports.fs.kindOf(join(root, 'mutex') as AbsolutePath, false)).toBeUndefined();
    });
  });
});
