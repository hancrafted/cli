import type { AbsolutePath, Lease, LeaseId, LeaseOwner, SlotPool, SlotRequest } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';
import { leasePool } from './lease-pool.impure.ts';

const owner: LeaseOwner = { repo: '/repo' as AbsolutePath, worktree: '/repo' as AbsolutePath, label: 'test' };

function recordingPool(name: string, cpu: number) {
  const requests: SlotRequest[] = [];
  const pool: SlotPool = {
    async acquire(request) {
      requests.push(request);
      const lease: Lease = {
        id: `${name}-${requests.length}` as LeaseId,
        cpu: request.kind === 'cpu' ? Math.min(request.maximum, cpu) : 0,
        timeoutScale: 1,
        environment: {},
        release: () => undefined,
      };
      return lease;
    },
    snapshot: () => ({ bounded: true, capacity: cpu, holders: [], waiting: [] }),
  };
  return { pool, requests };
}

describe('success cases', () => {
  describe('leasePool', () => {
    it('hands a child of a granted cpu lease the id and cpu of that lease', async () => {
      // ARRANGE
      const machine = recordingPool('machine', 6);
      const pool = leasePool({ inherited: undefined, machine: machine.pool, unbounded: recordingPool('u', 9).pool });
      // ACT
      const lease = await pool.acquire({ kind: 'cpu', minimum: 2, maximum: 8 }, owner);
      // ASSERT
      expect(lease.environment).toEqual({ HANCRAFTED_LEASE: 'machine-1:6' });
    });

    it('serves a process that inherited a lease from the unbounded pool at once, within the parent cpu', async () => {
      // ARRANGE
      const machine = recordingPool('machine', 6);
      const unbounded = recordingPool('u', 99);
      const inherited = { id: 'parent-9' as LeaseId, cpu: 3 };
      const pool = leasePool({ inherited, machine: machine.pool, unbounded: unbounded.pool });
      // ACT
      const lease = await pool.acquire({ kind: 'cpu', minimum: 2, maximum: 8 }, owner);
      // ASSERT
      expect(machine.requests).toEqual([]);
      expect(unbounded.requests).toEqual([{ kind: 'cpu', minimum: 2, maximum: 3 }]);
      expect([lease.id, lease.cpu]).toEqual(['parent-9', 3]);
      expect(lease.environment).toEqual({ HANCRAFTED_LEASE: 'parent-9:3' });
    });
  });
});

describe('failure cases', () => {
  describe('leasePool', () => {
    it('exports no variable for a lease with no cpu, since a child cannot run inside zero cpu', async () => {
      // ARRANGE
      const machine = recordingPool('machine', 6);
      const pool = leasePool({ inherited: undefined, machine: machine.pool, unbounded: machine.pool });
      // ACT
      const lease = await pool.acquire({ kind: 'exclusive', resource: 'port:4318' }, owner);
      // ASSERT
      expect(lease.environment).toEqual({});
    });
  });
});

describe('edge cases', () => {
  describe('leasePool', () => {
    it('lowers the minimum of a nested request to the parent cpu so the grant stays consistent', async () => {
      // ARRANGE
      const unbounded = recordingPool('u', 99);
      const inherited = { id: 'parent' as LeaseId, cpu: 1 };
      const pool = leasePool({ inherited, machine: recordingPool('m', 5).pool, unbounded: unbounded.pool });
      // ACT
      await pool.acquire({ kind: 'cpu', minimum: 4, maximum: 8 }, owner);
      // ASSERT
      expect(unbounded.requests).toEqual([{ kind: 'cpu', minimum: 1, maximum: 1 }]);
    });

    it('keeps the priority of a nested request while it lowers the request to the parent cpu', async () => {
      // ARRANGE
      const unbounded = recordingPool('u', 99);
      const inherited = { id: 'parent' as LeaseId, cpu: 2 };
      const pool = leasePool({ inherited, machine: recordingPool('m', 5).pool, unbounded: unbounded.pool });
      // ACT
      await pool.acquire({ kind: 'cpu', minimum: 1, maximum: 8, priority: 'push' }, owner);
      // ASSERT
      expect(unbounded.requests).toEqual([{ kind: 'cpu', minimum: 1, maximum: 2, priority: 'push' }]);
    });

    it('serves a nested exclusive request at once with no cpu', async () => {
      // ARRANGE
      const unbounded = recordingPool('u', 99);
      const inherited = { id: 'parent' as LeaseId, cpu: 4 };
      const machine = recordingPool('m', 5);
      const pool = leasePool({ inherited, machine: machine.pool, unbounded: unbounded.pool });
      // ACT
      const lease = await pool.acquire({ kind: 'exclusive', resource: 'port:4318' }, owner);
      // ASSERT
      expect(machine.requests).toEqual([]);
      expect(lease.cpu).toBe(0);
    });

    it('reports the snapshot of the pool the process really uses', () => {
      // ARRANGE
      const machine = recordingPool('machine', 6);
      const pool = leasePool({ inherited: undefined, machine: machine.pool, unbounded: recordingPool('u', 9).pool });
      // ACT
      const actual = pool.snapshot().capacity;
      // ASSERT
      expect(actual).toBe(6);
    });
  });
});
