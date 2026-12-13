import type { AbsolutePath, LeaseId, LeaseOwner, PoolSnapshot } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';
import { describeSnapshot } from './describe-snapshot.pure.ts';

const owner = (label: string): LeaseOwner => ({
  repo: '/repo' as AbsolutePath,
  worktree: '/repo/wt' as AbsolutePath,
  label,
});

describe('success cases', () => {
  describe('describeSnapshot', () => {
    it('shows the cpu held against the capacity, each holder and each waiter', () => {
      // ARRANGE
      const snapshot: PoolSnapshot = {
        bounded: true,
        capacity: 7,
        holders: [
          { id: 'a' as LeaseId, owner: owner('verify:test'), cpu: 5 },
          { id: 'b' as LeaseId, owner: owner('eval'), cpu: 0, resource: 'port:4318' },
        ],
        waiting: [
          { owner: owner('verify:lint'), request: { kind: 'cpu', minimum: 1, maximum: 4 } },
          { owner: owner('verify:slow'), request: { kind: 'cpu', minimum: 2, maximum: 2 } },
        ],
      };
      // ACT
      const actual = describeSnapshot(snapshot);
      // ASSERT
      expect(actual).toEqual([
        'slot pool: 5 of 7 cpu slots held',
        'holding:',
        '  5 cpu  verify:test  /repo/wt',
        '  port:4318  eval  /repo/wt',
        'waiting:',
        '  1-4 cpu  verify:lint  /repo/wt',
        '  2 cpu  verify:slow  /repo/wt',
      ]);
    });
  });
});

describe('failure cases', () => {
  describe('describeSnapshot', () => {
    it('says the pool is off, not empty, when the pool is unbounded', () => {
      // ARRANGE
      const snapshot: PoolSnapshot = { bounded: false, capacity: 16, holders: [], waiting: [] };
      // ACT
      const actual = describeSnapshot(snapshot);
      // ASSERT
      expect(actual).toEqual(['slot pool: off, every request gets its maximum at once']);
    });
  });
});

describe('edge cases', () => {
  describe('describeSnapshot', () => {
    it('says nothing holds and nobody waits for an idle bounded pool', () => {
      // ARRANGE
      const snapshot: PoolSnapshot = { bounded: true, capacity: 7, holders: [], waiting: [] };
      // ACT
      const actual = describeSnapshot(snapshot);
      // ASSERT
      expect(actual).toEqual(['slot pool: 0 of 7 cpu slots held', 'holding: nothing', 'waiting: nobody']);
    });
  });
});
