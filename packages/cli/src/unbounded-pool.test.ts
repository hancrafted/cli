import { memoryPorts } from '@hancrafted/host/testing';
import type { AbsolutePath, LeaseOwner } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';
import { unboundedPool } from './unbounded-pool.impure.ts';

const owner: LeaseOwner = { repo: '/repo' as AbsolutePath, worktree: '/repo' as AbsolutePath, label: 'test' };
const quarterIdle = [[{ idle: 0, busy: 0 }], [{ idle: 25, busy: 75 }]];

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
