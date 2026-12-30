import type { SlotRequest } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';
import { holders, letPass, memoryMachine, ownerOf } from './support/memory-machine.ts';

const WHOLE_POOL: SlotRequest = { kind: 'cpu', minimum: 4, maximum: 4 };

describe('success cases', () => {
  describe('a process that releases its slots and runs on', () => {
    it('hands them to a waiting process at once', async () => {
      // ARRANGE
      const { clock, poolOfProcess } = memoryMachine();
      const lease = await poolOfProcess(1).acquire(WHOLE_POOL, ownerOf('first'));
      const waiting = poolOfProcess(2, {
        whenTimePasses: (now) => {
          if (now > 5_000) lease.release();
        },
      });

      // ACT
      const next = await waiting.acquire(WHOLE_POOL, ownerOf('next'));

      // ASSERT
      expect(next.cpu).toBe(4);
      expect(holders(waiting)).toEqual(['next']);
      expect(clock.now()).toBeGreaterThan(5_000);
      expect(clock.now()).toBeLessThan(10_000);
    });
  });

  describe('a process that holds slots and sends heartbeats', () => {
    it('keeps its slots for five minutes while another process waits', async () => {
      // ARRANGE
      const { poolOfProcess } = memoryMachine();
      const giveUp = new AbortController();
      const waiting = poolOfProcess(2, {
        whenTimePasses: (now) => {
          if (now > 300_000) giveUp.abort();
        },
      });
      await poolOfProcess(1).acquire(WHOLE_POOL, ownerOf('holder'));

      // ACT
      const outcome = await Promise.allSettled([waiting.acquire(WHOLE_POOL, ownerOf('waiter'), giveUp.signal)]);

      // ASSERT
      expect(outcome[0].status).toBe('rejected');
      expect(holders(waiting)).toEqual(['holder']);
    });
  });
});

describe('failure cases', () => {
  describe('a process that holds slots and sends no heartbeat', () => {
    it('loses them to a waiting process after one minute', async () => {
      // ARRANGE
      const { clock, poolOfProcess } = memoryMachine();
      await poolOfProcess(1, { sendsHeartbeats: () => false }).acquire(WHOLE_POOL, ownerOf('silent'));
      const waiting = poolOfProcess(2);

      // ACT
      const lease = await waiting.acquire(WHOLE_POOL, ownerOf('waiter'));

      // ASSERT
      expect(lease.cpu).toBe(4);
      expect(holders(waiting)).toEqual(['waiter']);
      expect(clock.now()).toBeGreaterThan(60_000);
      expect(clock.now()).toBeLessThan(70_000);
    });
  });

  describe('a process that gives up waiting', () => {
    it('leaves nothing behind in the queue', async () => {
      // ARRANGE
      const { poolOfProcess } = memoryMachine();
      const giveUp = new AbortController();
      const waiting = poolOfProcess(2, { whenTimePasses: () => giveUp.abort() });
      await poolOfProcess(1).acquire(WHOLE_POOL, ownerOf('holder'));

      // ACT
      const outcome = await Promise.allSettled([waiting.acquire(WHOLE_POOL, ownerOf('waiter'), giveUp.signal)]);

      // ASSERT
      expect(outcome[0].status).toBe('rejected');
      expect(waiting.snapshot().waiting).toEqual([]);
    });
  });
});

describe('edge cases', () => {
  describe('a process that lost its slots while it was stopped', () => {
    it('queues for them again and takes nothing from the process that holds them now', async () => {
      // ARRANGE
      const { clock, poolOfProcess } = memoryMachine();
      let stopped = true;
      const stoppedPool = poolOfProcess(1, { sendsHeartbeats: () => !stopped });
      const next = poolOfProcess(2);
      await stoppedPool.acquire(WHOLE_POOL, ownerOf('stopped'));
      await next.acquire(WHOLE_POOL, ownerOf('next'));

      // ACT
      stopped = false;
      await letPass(clock, 20);

      // ASSERT
      expect(holders(next)).toEqual(['next']);
      expect(next.snapshot().waiting.map(({ owner }) => owner.label)).toEqual(['stopped']);
    });
  });
});
