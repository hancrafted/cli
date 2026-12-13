import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { nodePorts } from '@hancrafted/host';
import type { AbsolutePath, LeaseId, LeaseOwner, Ports } from '@hancrafted/kernel';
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
