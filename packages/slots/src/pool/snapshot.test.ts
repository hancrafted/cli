import type { EpochMilliseconds, LeaseId, LeaseOwner } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';
import type { LeaseRecord, TicketRecord } from '../store/records.types.ts';
import { snapshotOf } from './snapshot.pure.ts';

const owner: LeaseOwner = { repo: '/repo' as never, worktree: '/repo' as never, label: 'x' };
const at = (milliseconds: number) => milliseconds as EpochMilliseconds;

const lease = (id: string, grantedAt: number, holding: LeaseRecord['holding']): LeaseRecord => ({
  id: id as LeaseId,
  pid: 1,
  owner,
  holding,
  grantedAt: at(grantedAt),
  heartbeatAt: at(0),
});

const ticket = (id: string, createdAt: number): TicketRecord => ({
  id: id as LeaseId,
  pid: 1,
  owner: { ...owner, label: id },
  request: { kind: 'cpu', minimum: 1, maximum: 2 },
  createdAt: at(createdAt),
  heartbeatAt: at(0),
});

describe('success cases', () => {
  describe('snapshotOf', () => {
    it('lists the holders oldest first with their cpu, and an exclusive holder with its resource', () => {
      // ARRANGE
      const leases = [
        lease('later', 20, { kind: 'exclusive', resource: 'port:4318' }),
        lease('earlier', 10, { kind: 'cpu', cpu: 3 }),
      ];
      // ACT
      const actual = snapshotOf({ leases, queue: [] }, 8);
      // ASSERT
      expect(actual.holders).toEqual([
        { id: 'earlier', owner, cpu: 3 },
        { id: 'later', owner, cpu: 0, resource: 'port:4318' },
      ]);
    });

    it('lists the waiters in arrival order with what each asked for', () => {
      // ARRANGE
      const queue = [ticket('second', 2), ticket('first', 1)];
      // ACT
      const actual = snapshotOf({ leases: [], queue }, 8);
      // ASSERT
      expect(actual.waiting.map((waiter) => waiter.owner.label)).toEqual(['first', 'second']);
      expect(actual.waiting[0]?.request).toEqual({ kind: 'cpu', minimum: 1, maximum: 2 });
    });
  });
});

describe('failure cases', () => {
  describe('snapshotOf', () => {
    it('lists the waiters in the order they will be served, a push waiter ahead of an earlier other waiter', () => {
      // ARRANGE
      const other = ticket('other', 1);
      const push: TicketRecord = {
        ...ticket('push', 2),
        request: { kind: 'cpu', minimum: 1, maximum: 2, priority: 'push' },
      };
      // ACT
      const actual = snapshotOf({ leases: [], queue: [other, push] }, 8);
      // ASSERT
      expect(actual.waiting.map((waiter) => waiter.owner.label)).toEqual(['push', 'other']);
    });

    it('reports an empty pool as no holders and no waiters', () => {
      // ARRANGE
      const standing = { leases: [], queue: [] };
      // ACT
      const actual = snapshotOf(standing, 8);
      // ASSERT
      expect(actual).toEqual({ bounded: true, capacity: 8, holders: [], waiting: [] });
    });
  });
});

describe('edge cases', () => {
  describe('snapshotOf', () => {
    it('breaks a tie in grant time by id and does not reorder the standing it is given', () => {
      // ARRANGE
      const leases = [lease('b', 1, { kind: 'cpu', cpu: 1 }), lease('a', 1, { kind: 'cpu', cpu: 1 })];
      // ACT
      const actual = snapshotOf({ leases, queue: [] }, 2);
      // ASSERT
      expect(actual.holders.map((holder) => holder.id)).toEqual(['a', 'b']);
      expect(leases.map((held) => held.id)).toEqual(['b', 'a']);
    });
  });
});
