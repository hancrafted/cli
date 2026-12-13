import { memoryPorts } from '@hancrafted/host/testing';
import type { AbsolutePath, LeaseOwner } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';
import { unboundedPool } from './unbounded-pool.impure.ts';

const owner: LeaseOwner = { repo: '/repo' as AbsolutePath, worktree: '/repo' as AbsolutePath, label: 'test' };
const quarterIdle = [[{ idle: 0, busy: 0 }], [{ idle: 25, busy: 75 }]];
const idleThenBusy = [[{ idle: 0, busy: 0 }], [{ idle: 100, busy: 0 }], [{ idle: 100, busy: 300 }]];
const idleThenBusyThenEasing = [
  [{ idle: 0, busy: 0 }],
  [{ idle: 100, busy: 0 }],
  [{ idle: 100, busy: 300 }],
  [{ idle: 160, busy: 340 }],
];
const SCALE_AT_NO_IDLE = 1 / 0.01 / 1.5;
const request = { kind: 'cpu', minimum: 1, maximum: 1 } as const;

describe('success cases', () => {
  describe('unboundedPool', () => {
    it('grants a cpu request its maximum at once', async () => {
      // ARRANGE
      const pool = unboundedPool(memoryPorts());
      // ACT
      const lease = await pool.acquire({ kind: 'cpu', minimum: 2, maximum: 7 }, owner);
      // ASSERT
      expect(lease.cpu).toBe(7);
    });

    it('stretches the timeout by the load it measured on the machine', async () => {
      // ARRANGE
      const pool = unboundedPool(memoryPorts({ cpuTimes: quarterIdle }));
      // ACT
      const lease = await pool.acquire({ kind: 'cpu', minimum: 1, maximum: 4 }, owner);
      // ASSERT
      expect(lease.timeoutScale).toBeCloseTo(1 / 0.25 / 1.5, 5);
    });
  });
});

describe('failure cases', () => {
  describe('unboundedPool', () => {
    it('measures the load again at a later acquire, so a run that began idle still sees the machine get busy', async () => {
      // ARRANGE
      const ports = memoryPorts({ cpuTimes: idleThenBusy });
      const pool = unboundedPool(ports);
      const first = await pool.acquire(request, owner);
      await ports.clock.sleep(1_500);
      // ACT
      const second = await pool.acquire(request, owner);
      // ASSERT
      expect([first.timeoutScale, second.timeoutScale]).toEqual([1, SCALE_AT_NO_IDLE]);
    });

    it('grants an exclusive resource at once with no cpu, since nothing contends for it', async () => {
      // ARRANGE
      const pool = unboundedPool(memoryPorts());
      // ACT
      const lease = await pool.acquire({ kind: 'exclusive', resource: 'port:4318' }, owner);
      // ASSERT
      expect(lease.cpu).toBe(0);
    });

    it('never measures under CI and keeps the idle timeout', async () => {
      // ARRANGE
      const ports = memoryPorts({ variables: { CI: '1' }, cpuTimes: quarterIdle });
      const pool = unboundedPool(ports);
      // ACT
      const lease = await pool.acquire({ kind: 'cpu', minimum: 1, maximum: 4 }, owner);
      // ASSERT
      expect(lease.timeoutScale).toBe(1);
      expect(ports.clock.now()).toBe(0);
    });

    it('measures the load under CI=false, which says this is not CI', async () => {
      // ARRANGE
      const ports = memoryPorts({ variables: { CI: 'false' }, cpuTimes: quarterIdle });
      const pool = unboundedPool(ports);
      // ACT
      const lease = await pool.acquire({ kind: 'cpu', minimum: 1, maximum: 4 }, owner);
      // ASSERT
      expect(lease.timeoutScale).toBeGreaterThan(1);
    });
  });
});

describe('edge cases', () => {
  describe('unboundedPool', () => {
    it('measures the load once and shares it between leases', async () => {
      // ARRANGE
      const ports = memoryPorts({ cpuTimes: quarterIdle });
      const pool = unboundedPool(ports);
      // ACT
      const leases = await Promise.all(
        [1, 2, 3].map(() => pool.acquire({ kind: 'cpu', minimum: 1, maximum: 2 }, owner)),
      );
      // ASSERT
      expect(new Set(leases.map((lease) => lease.timeoutScale)).size).toBe(1);
      expect(ports.clock.now()).toBe(200);
    });

    it('reuses a reading less than a second old instead of sampling again', async () => {
      // ARRANGE
      const ports = memoryPorts({ cpuTimes: idleThenBusy });
      const pool = unboundedPool(ports);
      await pool.acquire(request, owner);
      await ports.clock.sleep(500);
      // ACT
      const second = await pool.acquire(request, owner);
      // ASSERT
      expect(second.timeoutScale).toBe(1);
    });

    it('measures afresh when the last reading is older than five seconds, not an average over the gap', async () => {
      // ARRANGE
      const ports = memoryPorts({ cpuTimes: idleThenBusyThenEasing });
      const pool = unboundedPool(ports);
      await pool.acquire(request, owner);
      await ports.clock.sleep(60_000);
      // ACT
      const second = await pool.acquire(request, owner);
      // ASSERT
      expect(second.timeoutScale).toBeCloseTo(1 / 0.6 / 1.5, 5);
    });

    it('hands out a distinct id per lease and reports the machine cores as its capacity', async () => {
      // ARRANGE
      const pool = unboundedPool(memoryPorts({ cores: 6 }));
      // ACT
      const first = await pool.acquire({ kind: 'cpu', minimum: 1, maximum: 1 }, owner);
      const second = await pool.acquire({ kind: 'cpu', minimum: 1, maximum: 1 }, owner);
      // ASSERT
      expect(first.id).not.toBe(second.id);
      expect(pool.snapshot().capacity).toBe(6);
    });
  });
});
