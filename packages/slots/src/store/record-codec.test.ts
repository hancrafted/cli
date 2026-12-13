import type { EpochMilliseconds, LeaseId, LeaseOwner } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';
import type { LeaseRecord, MutexOwner, TicketRecord } from '../pool/pool.types.ts';
import { decodeLease, decodeMutexOwner, decodeTicket, encode } from './record-codec.pure.ts';

const owner: LeaseOwner = {
  repo: '/repo' as never,
  worktree: '/repo/wt' as never,
  label: 'verify:test',
  session: 's1',
};
const at = (milliseconds: number) => milliseconds as EpochMilliseconds;

const lease: LeaseRecord = {
  id: '12-34-1-1' as LeaseId,
  pid: 12,
  owner,
  holding: { kind: 'cpu', cpu: 4 },
  grantedAt: at(10),
  heartbeatAt: at(20),
};

const ticket: TicketRecord = {
  id: '12-34-1-2' as LeaseId,
  pid: 12,
  owner: { repo: '/repo' as never, worktree: '/repo' as never, label: 'eval' },
  request: { kind: 'exclusive', resource: 'port:4318' },
  createdAt: at(5),
  heartbeatAt: at(6),
};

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

  describe('decodeMutexOwner', () => {
    it('reads back the pid, the time and the token', () => {
      // ARRANGE
      const mutex: MutexOwner = { pid: 9, acquiredAt: at(77), token: '9-77-1' };
      // ACT
      const actual = decodeMutexOwner(encode(mutex));
      // ASSERT
      expect(actual).toEqual(mutex);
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

  describe('decodeMutexOwner', () => {
    it('reads an owner file written before tokens existed as an owner without a token', () => {
      // ARRANGE
      const text = JSON.stringify({ pid: 9, acquiredAt: 77 });
      // ACT
      const actual = decodeMutexOwner(text);
      // ASSERT
      expect(actual).toEqual({ pid: 9, acquiredAt: at(77), token: undefined });
    });

    it('answers nothing for an empty owner file left by a crash', () => {
      // ARRANGE
      const text = '';
      // ACT
      const actual = decodeMutexOwner(text);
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
