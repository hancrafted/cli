import type { AbsolutePath, LeaseOwner } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';
import { at, leaseRecord, ticketRecord } from '../fixtures/records.pure.ts';
import type { LeaseRecord, TicketRecord } from './records.types.ts';
import { decodeLease, decodeTicket, encode } from './record-codec.pure.ts';

const owner: LeaseOwner = {
  repo: '/repo' as AbsolutePath,
  worktree: '/repo/wt' as AbsolutePath,
  label: 'verify:test',
  session: 's1',
};

const lease: LeaseRecord = leaseRecord({
  id: '12-34-1-1',
  pid: 12,
  owner,
  holding: { kind: 'cpu', cpu: 4 },
  grantedAt: at(10),
  heartbeatAt: at(20),
});

const ticket: TicketRecord = ticketRecord({
  id: '12-34-1-2',
  pid: 12,
  request: { kind: 'exclusive', resource: 'port:4318' },
  createdAt: at(5),
  heartbeatAt: at(6),
});

describe('success cases', () => {
  describe('decodeLease', () => {
    it('reads back what encode wrote, session included', () => {
      // ARRANGE
      const text = encode(lease);
      // ACT
      const actual = decodeLease(text);
      // ASSERT
      expect(actual).toEqual(lease);
    });
  });

  describe('decodeTicket', () => {
    it('reads back the priority of a cpu request', () => {
      // ARRANGE
      const pushTicket: TicketRecord = {
        ...ticket,
        request: { kind: 'cpu', minimum: 2, maximum: 7, priority: 'push' },
      };
      // ACT
      const actual = decodeTicket(encode(pushTicket));
      // ASSERT
      expect(actual).toEqual(pushTicket);
    });

    it('reads back an exclusive request and a cpu request', () => {
      // ARRANGE
      const cpuTicket: TicketRecord = { ...ticket, request: { kind: 'cpu', minimum: 2, maximum: 7 } };
      // ACT
      const actual = [decodeTicket(encode(ticket)), decodeTicket(encode(cpuTicket))];
      // ASSERT
      expect(actual).toEqual([ticket, cpuTicket]);
    });
  });
});

describe('failure cases', () => {
  describe('decodeLease', () => {
    it('answers nothing for text that is not json, a json array or a record missing a field', () => {
      // ARRANGE
      const texts = ['{', '[]', JSON.stringify({ ...lease, pid: undefined }), JSON.stringify({ ...lease, owner: 3 })];
      // ACT
      const actual = texts.map(decodeLease);
      // ASSERT
      expect(actual).toEqual([undefined, undefined, undefined, undefined]);
    });

    it('answers nothing for a negative cpu or a holding of an unknown kind', () => {
      // ARRANGE
      const negative = JSON.stringify({ ...lease, holding: { kind: 'cpu', cpu: -1 } });
      const unknown = JSON.stringify({ ...lease, holding: { kind: 'gpu', cpu: 1 } });
      // ACT
      const actual = [decodeLease(negative), decodeLease(unknown)];
      // ASSERT
      expect(actual).toEqual([undefined, undefined]);
    });

    it('answers nothing for a lease or a ticket without a heartbeat time', () => {
      // ARRANGE
      const leaseText = JSON.stringify({ ...lease, heartbeatAt: undefined });
      const ticketText = JSON.stringify({ ...ticket, heartbeatAt: undefined });
      // ACT
      const actual = [decodeLease(leaseText), decodeTicket(ticketText)];
      // ASSERT
      expect(actual).toEqual([undefined, undefined]);
    });
  });

  describe('decodeTicket', () => {
    it('drops a priority it does not know instead of refusing the ticket', () => {
      // ARRANGE
      const text = JSON.stringify({ ...ticket, request: { kind: 'cpu', minimum: 2, maximum: 7, priority: 'urgent' } });
      // ACT
      const actual = decodeTicket(text);
      // ASSERT
      expect(actual?.request).toEqual({ kind: 'cpu', minimum: 2, maximum: 7 });
    });

    it('answers nothing for an exclusive request that names no port or tool', () => {
      // ARRANGE
      const text = JSON.stringify({ ...ticket, request: { kind: 'exclusive', resource: 'file:x' } });
      // ACT
      const actual = decodeTicket(text);
      // ASSERT
      expect(actual).toBeUndefined();
    });
  });
});

describe('edge cases', () => {
  describe('decodeLease', () => {
    it('reads an owner without a session and ignores fields it does not know', () => {
      // ARRANGE
      const bare = { ...lease, owner: { ...owner, session: undefined }, future: true };
      // ACT
      const actual = decodeLease(JSON.stringify(bare));
      // ASSERT
      expect(actual?.owner).toEqual({ repo: '/repo', worktree: '/repo/wt', label: 'verify:test' });
    });
  });

  describe('decodeTicket', () => {
    it('keeps only the kind and resource of an exclusive request, whatever else the file holds', () => {
      // ARRANGE
      const text = JSON.stringify({ ...ticket, request: { kind: 'exclusive', resource: 'port:4318', extra: 1 } });
      // ACT
      const actual = decodeTicket(text);
      // ASSERT
      expect(actual?.request).toEqual({ kind: 'exclusive', resource: 'port:4318' });
    });

    it('reads a tool resource', () => {
      // ARRANGE
      const toolTicket: TicketRecord = { ...ticket, request: { kind: 'exclusive', resource: 'tool:promptfoo' } };
      // ACT
      const actual = decodeTicket(encode(toolTicket));
      // ASSERT
      expect(actual?.request).toEqual({ kind: 'exclusive', resource: 'tool:promptfoo' });
    });
  });
});
