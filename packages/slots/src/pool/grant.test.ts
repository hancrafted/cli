import type { EpochMilliseconds, LeaseId, LeaseOwner, SlotPriority, SlotRequest } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';
import { decide, heldAs } from './grant.pure.ts';
import type { Holding, LeaseRecord, TicketRecord } from '../store/records.types.ts';
import type { Conditions, Standing } from './pool.types.ts';

const owner: LeaseOwner = { repo: '/repo' as never, worktree: '/repo' as never, label: 'test' };
const at = (milliseconds: number) => milliseconds as EpochMilliseconds;
const conditions = (overrides: Partial<Conditions> = {}): Conditions => ({
  capacity: 8,
  cores: 8,
  idle: 1,
  ...overrides,
});

const cpu = (minimum: number, maximum: number, priority?: SlotPriority): SlotRequest =>
  priority === undefined ? { kind: 'cpu', minimum, maximum } : { kind: 'cpu', minimum, maximum, priority };
const port = (number: number): SlotRequest => ({ kind: 'exclusive', resource: `port:${number}` });

function ticket(id: string, request: SlotRequest, createdAt = 0): TicketRecord {
  return { id: id as LeaseId, pid: 1, owner, request, createdAt: at(createdAt), heartbeatAt: at(0) };
}

function lease(id: string, holding: Holding): LeaseRecord {
  return { id: id as LeaseId, pid: 2, owner, holding, grantedAt: at(0), heartbeatAt: at(0) };
}

const holding = (cpus: number): LeaseRecord => lease(`held-${cpus}`, { kind: 'cpu', cpu: cpus });

function verdict(standing: Standing, target: string, given = conditions()): Holding | 'wait' {
  return decide(standing, given).find((grant) => grant.ticket.id === target)?.holding ?? 'wait';
}

describe('success cases', () => {
  describe('decide', () => {
    it('grants the maximum when the pool has room', () => {
      // ARRANGE
      const queue = [ticket('a', cpu(2, 5))];
      // ACT
      const actual = verdict({ leases: [], queue }, 'a');
      // ASSERT
      expect(actual).toEqual({ kind: 'cpu', cpu: 5 });
    });

    it('grants the free slots when fewer than the maximum are free', () => {
      // ARRANGE
      const queue = [ticket('a', cpu(2, 8))];
      // ACT
      const actual = verdict({ leases: [holding(2)], queue }, 'a', conditions({ capacity: 5 }));
      // ASSERT
      expect(actual).toEqual({ kind: 'cpu', cpu: 3 });
    });

    it('grants no more than the cores the machine has idle, so outside load counts', () => {
      // ARRANGE
      const queue = [ticket('a', cpu(1, 8))];
      const busy = conditions({ idle: 0.5 });
      // ACT
      const actual = verdict({ leases: [holding(1)], queue }, 'a', busy);
      // ASSERT
      expect(actual).toEqual({ kind: 'cpu', cpu: 4 });
    });

    it('serves a push ticket before an earlier commit ticket, and a commit ticket before an earlier other ticket', () => {
      // ARRANGE
      const queue = [
        ticket('other', cpu(5, 8, 'other'), 1),
        ticket('commit', cpu(5, 8, 'commit'), 2),
        ticket('push', cpu(5, 8, 'push'), 3),
      ];
      // ACT
      const actual = ['push', 'commit', 'other'].map((id) => verdict({ leases: [], queue }, id));
      const withoutPush = ['commit', 'other'].map((id) => verdict({ leases: [], queue: queue.slice(0, 2) }, id));
      // ASSERT
      expect(actual).toEqual([{ kind: 'cpu', cpu: 8 }, 'wait', 'wait']);
      expect(withoutPush).toEqual([{ kind: 'cpu', cpu: 7 }, 'wait']);
    });

    it('keeps first in, first out inside one class', () => {
      // ARRANGE
      const queue = [ticket('later', cpu(5, 8, 'push'), 2), ticket('earlier', cpu(5, 8, 'push'), 1)];
      // ACT
      const actual = [verdict({ leases: [], queue }, 'earlier'), verdict({ leases: [], queue }, 'later')];
      // ASSERT
      expect(actual).toEqual([{ kind: 'cpu', cpu: 8 }, 'wait']);
    });

    it('treats a request with no priority as other', () => {
      // ARRANGE
      const queue = [
        ticket('plain', cpu(5, 8), 1),
        ticket('commit', cpu(5, 8, 'commit'), 2),
        ticket('other', cpu(5, 8, 'other'), 3),
      ];
      // ACT
      const actual = ['commit', 'plain', 'other'].map((id) => verdict({ leases: [], queue }, id));
      // ASSERT
      expect(actual).toEqual([{ kind: 'cpu', cpu: 7 }, 'wait', 'wait']);
    });

    it('grants an exclusive resource nobody holds', () => {
      // ARRANGE
      const queue = [ticket('a', port(4318))];
      // ACT
      const actual = verdict({ leases: [holding(8)], queue }, 'a');
      // ASSERT
      expect(actual).toEqual({ kind: 'exclusive', resource: 'port:4318' });
    });
  });
});

describe('failure cases', () => {
  describe('decide', () => {
    it('waits when the free slots fall below the minimum, never granting a smaller lease', () => {
      // ARRANGE
      const queue = [ticket('a', cpu(3, 8))];
      // ACT
      const actual = verdict({ leases: [holding(6)], queue }, 'a');
      // ASSERT
      expect(actual).toBe('wait');
    });

    it('waits when the idle cores fall below the minimum while another lease is held', () => {
      // ARRANGE
      const queue = [ticket('a', cpu(2, 8))];
      const saturated = conditions({ idle: 0.1 });
      // ACT
      const actual = verdict({ leases: [holding(1)], queue }, 'a', saturated);
      // ASSERT
      expect(actual).toBe('wait');
    });

    it('waits for an exclusive resource another lease holds', () => {
      // ARRANGE
      const queue = [ticket('a', port(4318))];
      const held = lease('holder', { kind: 'exclusive', resource: 'port:4318' });
      // ACT
      const actual = verdict({ leases: [held], queue }, 'a');
      // ASSERT
      expect(actual).toBe('wait');
    });

    it('does not backfill a lower class past a blocked higher class, whichever arrived first', () => {
      // ARRANGE
      const queue = [ticket('small', cpu(1, 2, 'other'), 1), ticket('push', cpu(4, 8, 'push'), 2)];
      // ACT
      const actual = verdict({ leases: [holding(5)], queue }, 'small');
      // ASSERT
      expect(actual).toBe('wait');
    });

    it('never pre-empts a running lease of a lower class for a push ticket', () => {
      // ARRANGE
      const queue = [ticket('push', cpu(2, 8, 'push'), 1)];
      const running = lease('running-other', { kind: 'cpu', cpu: 8 });
      // ACT
      const actual = verdict({ leases: [running], queue }, 'push');
      // ASSERT
      expect(actual).toBe('wait');
    });

    it('grants every ticket it can start in one decision, in service order, and stops at the first cpu ticket that waits', () => {
      // ARRANGE
      const queue = [
        ticket('a', cpu(2, 3), 1),
        ticket('b', cpu(2, 3), 2),
        ticket('c', cpu(4, 4), 3),
        ticket('d', cpu(1, 1), 4),
      ];
      // ACT
      const actual = decide({ leases: [], queue }, conditions());
      // ASSERT
      expect(actual.map((grant) => [grant.ticket.id, grant.holding])).toEqual([
        ['a', { kind: 'cpu', cpu: 3 }],
        ['b', { kind: 'cpu', cpu: 3 }],
      ]);
    });
  });
});

describe('edge cases', () => {
  describe('decide', () => {
    it('lets an earlier ticket take its share first, so a later one sees what is left', () => {
      // ARRANGE
      const queue = [ticket('first', cpu(1, 6), 1), ticket('second', cpu(3, 6), 2)];
      // ACT
      const actual = verdict({ leases: [], queue }, 'second');
      // ASSERT
      expect(actual).toBe('wait');
    });

    it('orders tickets by arrival, then by id', () => {
      // ARRANGE
      const queue = [ticket('b', cpu(5, 8), 1), ticket('a', cpu(5, 8), 1)];
      // ACT
      const actual = [verdict({ leases: [], queue }, 'a'), verdict({ leases: [], queue }, 'b')];
      // ASSERT
      expect(actual).toEqual([{ kind: 'cpu', cpu: 7 }, 'wait']);
    });

    it('does not backfill a later ticket that would take slots the blocked head needs', () => {
      // ARRANGE
      const queue = [ticket('head', cpu(4, 8), 1), ticket('small', cpu(1, 2), 2)];
      // ACT
      const actual = verdict({ leases: [holding(5)], queue }, 'small');
      // ASSERT
      expect(actual).toBe('wait');
    });

    it('does not backfill a later ticket of the same class past a head that idle load blocks, since every grant spends the idle cores the head waits for', () => {
      // ARRANGE
      const queue = [ticket('head', cpu(4, 8), 1), ticket('small', cpu(1, 2), 2)];
      const loaded = conditions({ idle: 0.25 });
      // ACT
      const actual = verdict({ leases: [holding(1)], queue }, 'small', loaded);
      // ASSERT
      expect(actual).toBe('wait');
    });

    it('admits a push that outside load alone would hold back, and keeps a lower class behind it', () => {
      // ARRANGE
      const queue = [ticket('push', cpu(2, 7, 'push'), 1), ticket('other', cpu(1, 4, 'other'), 2)];
      const loaded = conditions({ capacity: 7, cores: 8, idle: 0.2 });
      // ACT
      const whileHeld = ['push', 'other'].map((id) => verdict({ leases: [holding(1)], queue }, id, loaded));
      const onceEmpty = ['push', 'other'].map((id) => verdict({ leases: [], queue }, id, loaded));
      // ASSERT
      expect(whileHeld).toEqual([{ kind: 'cpu', cpu: 2 }, 'wait']);
      expect(onceEmpty).toEqual([{ kind: 'cpu', cpu: 2 }, 'wait']);
    });

    it('leaves the push reserve free: a lone other request on 15 slots gets 13 of them', () => {
      // ARRANGE
      const queue = [ticket('test', cpu(2, 15))];
      const sixteenCores = conditions({ capacity: 15, cores: 16 });
      // ACT
      const actual = verdict({ leases: [], queue }, 'test', sixteenCores);
      // ASSERT
      expect(actual).toEqual({ kind: 'cpu', cpu: 13 });
    });

    it('admits a push test step at once while another class holds every slot it may take, even under full outside load', () => {
      // ARRANGE
      const queue = [ticket('push', cpu(2, 15, 'push'), 1)];
      const saturated = conditions({ capacity: 15, cores: 16, idle: 0 });
      // ACT
      const actual = verdict({ leases: [holding(13)], queue }, 'push', saturated);
      // ASSERT
      expect(actual).toEqual({ kind: 'cpu', cpu: 2 });
    });

    it('keeps a commit or other ticket out of the push reserve', () => {
      // ARRANGE
      const queue = [ticket('commit', cpu(1, 4, 'commit'), 1)];
      const sixteenCores = conditions({ capacity: 15, cores: 16 });
      // ACT
      const actual = verdict({ leases: [holding(13)], queue }, 'commit', sixteenCores);
      // ASSERT
      expect(actual).toBe('wait');
    });

    it('keeps no reserve below six slots, so a small pool still runs one step on all of it', () => {
      // ARRANGE
      const queue = [ticket('test', cpu(2, 5))];
      const small = conditions({ capacity: 5, cores: 6 });
      // ACT
      const actual = verdict({ leases: [], queue }, 'test', small);
      // ASSERT
      expect(actual).toEqual({ kind: 'cpu', cpu: 5 });
    });

    it('backfills a cpu ticket past a head that waits for an exclusive resource', () => {
      // ARRANGE
      const held = lease('holder', { kind: 'exclusive', resource: 'port:4318' });
      const queue = [ticket('head', port(4318), 1), ticket('worker', cpu(2, 4), 2)];
      // ACT
      const actual = verdict({ leases: [held], queue }, 'worker');
      // ASSERT
      expect(actual).toEqual({ kind: 'cpu', cpu: 4 });
    });

    it('keeps a later ticket for the same resource behind an earlier one even when the resource is free', () => {
      // ARRANGE
      const queue = [ticket('first', port(4318), 1), ticket('second', port(4318), 2)];
      // ACT
      const actual = [verdict({ leases: [], queue }, 'first'), verdict({ leases: [], queue }, 'second')];
      // ASSERT
      expect(actual).toEqual([{ kind: 'exclusive', resource: 'port:4318' }, 'wait']);
    });

    it('grants a lone request its minimum when load alone would make it wait, since waiting cannot help', () => {
      // ARRANGE
      const queue = [ticket('a', cpu(2, 8))];
      const saturated = conditions({ idle: 0 });
      // ACT
      const actual = verdict({ leases: [], queue }, 'a', saturated);
      // ASSERT
      expect(actual).toEqual({ kind: 'cpu', cpu: 2 });
    });

    it('clamps a minimum above the capacity or the maximum so the request can ever start', () => {
      // ARRANGE
      const queue = [ticket('big', cpu(10, 12), 1)];
      const small = conditions({ capacity: 4 });
      // ACT
      const actual = verdict({ leases: [], queue }, 'big', small);
      // ASSERT
      expect(actual).toEqual({ kind: 'cpu', cpu: 4 });
    });
  });

  describe('decide on a re-queued ticket', () => {
    it('serves a re-queued push lease before an earlier commit ticket, since re-queueing keeps its class', () => {
      // ARRANGE
      const requeued = heldAs(cpu(2, 8, 'push'), { kind: 'cpu', cpu: 6 });
      const queue = [ticket('commit', cpu(2, 8, 'commit'), 1), ticket('requeued', requeued, 2)];
      // ACT
      const actual = ['requeued', 'commit'].map((id) => verdict({ leases: [], queue }, id));
      // ASSERT
      expect(actual).toEqual([{ kind: 'cpu', cpu: 6 }, 'wait']);
    });

    it('starts a re-queued push at its first minimum while another class holds all but the reserve, so a push waits only for earlier pushes', () => {
      // ARRANGE
      const requeued = heldAs(cpu(2, 15, 'push'), { kind: 'cpu', cpu: 13 });
      const queue = [ticket('requeued', requeued, 1)];
      const sixteenCores = conditions({ capacity: 15, cores: 16 });
      // ACT
      const actual = verdict({ leases: [holding(13)], queue }, 'requeued', sixteenCores);
      // ASSERT
      expect(actual).toEqual({ kind: 'cpu', cpu: 2 });
    });
  });
});
