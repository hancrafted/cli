import { memoryPorts } from '@hancrafted/host/testing';
import type { AbsolutePath } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';

import { at, cpu, leaseRecord, ticketRecord } from '../fixtures/records.pure.ts';
import { leaseStore } from './lease-store.impure.ts';
import type { LeaseRecord, TicketRecord } from './records.types.ts';

const root = '/state/slots' as AbsolutePath;
const lease = (id: string): LeaseRecord => leaseRecord({ id, holding: { kind: 'cpu', cpu: 2 } });

const ticket = (id: string): TicketRecord => ticketRecord({ id, request: cpu(1, 2) });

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
