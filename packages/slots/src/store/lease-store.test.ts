import { memoryPorts } from '@hancrafted/host/testing';
import type { AbsolutePath, EpochMilliseconds, LeaseId, LeaseOwner } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';
import type { LeaseRecord, TicketRecord } from '../pool/pool.types.ts';
import { leaseStore } from './lease-store.impure.ts';

const root = '/state/slots' as AbsolutePath;
const owner: LeaseOwner = { repo: '/repo' as never, worktree: '/repo' as never, label: 'x' };
const at = (milliseconds: number) => milliseconds as EpochMilliseconds;

const lease = (id: string): LeaseRecord => ({
  id: id as LeaseId,
  pid: 1,
  owner,
  holding: { kind: 'cpu', cpu: 2 },
  grantedAt: at(0),
  heartbeatAt: at(0),
});

const ticket = (id: string): TicketRecord => ({
  id: id as LeaseId,
  pid: 1,
  owner,
  request: { kind: 'cpu', minimum: 1, maximum: 2 },
  createdAt: at(0),
  heartbeatAt: at(0),
});

describe('success cases', () => {
  describe('leaseStore', () => {
    it('keeps one file per lease and one per ticket, and reads each kind back', () => {
      // ARRANGE
      const { fs } = memoryPorts();
      const store = leaseStore(fs, root);
      // ACT
      store.putLease(lease('a'));
      store.putLease(lease('b'));
      store.putTicket(ticket('c'));
      // ASSERT
      expect(fs.list(`${root}/leases` as AbsolutePath)?.map((entry) => entry.name)).toEqual(['a.json', 'b.json']);
      expect(fs.list(`${root}/tickets` as AbsolutePath)?.map((entry) => entry.name)).toEqual(['c.json']);
      expect(store.leases().map((record) => record.id)).toEqual(['a', 'b']);
      expect(store.tickets().map((record) => record.id)).toEqual(['c']);
    });

    it('replaces a record in place when it is put again', () => {
      // ARRANGE
      const { fs } = memoryPorts();
      const store = leaseStore(fs, root);
      store.putLease(lease('a'));
      // ACT
      store.putLease({ ...lease('a'), heartbeatAt: at(99) });
      // ASSERT
      expect(store.leases()).toEqual([{ ...lease('a'), heartbeatAt: at(99) }]);
    });
  });
});

describe('failure cases', () => {
  describe('leaseStore', () => {
    it('reads nothing before anything was written, and creates no folder for a read', () => {
      // ARRANGE
      const { fs } = memoryPorts();
      const store = leaseStore(fs, root);
      // ACT
      const actual = [store.leases(), store.tickets()];
      // ASSERT
      expect(actual).toEqual([[], []]);
      expect(fs.kindOf(root, true)).toBeUndefined();
    });

    it('skips a file it cannot decode and a file that is not a record', () => {
      // ARRANGE
      const { fs } = memoryPorts({
        files: {
          [`${root}/leases/broken.json`]: '{',
          [`${root}/leases/notes.txt`]: 'x',
          [`${root}/leases/a.json.123.tmp`]: '{}',
        },
      });
      const store = leaseStore(fs, root);
      store.putLease(lease('a'));
      // ACT
      const actual = store.leases();
      // ASSERT
      expect(actual.map((record) => record.id)).toEqual(['a']);
    });
  });
});

describe('edge cases', () => {
  describe('leaseStore', () => {
    it('removes a record, and removing one that is gone changes nothing', () => {
      // ARRANGE
      const { fs } = memoryPorts();
      const store = leaseStore(fs, root);
      store.putLease(lease('a'));
      store.putTicket(ticket('t'));
      // ACT
      store.removeLease('a');
      store.removeLease('a');
      store.removeTicket('t');
      // ASSERT
      expect([store.leases(), store.tickets()]).toEqual([[], []]);
    });
  });
});
