import type { SlotRequest } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';
import { holders, memoryMachine, ownerOf } from './support/memory-machine.ts';
import { raceForTheWholePool } from './support/race.ts';

const LIMIT_AT_BACKGROUND_PRIORITY = { timeout: 900_000 };

const cpu = (minimum: number, maximum: number, priority: SlotRequest['priority'] = 'other'): SlotRequest => ({
  kind: 'cpu',
  minimum,
  maximum,
  priority,
});

describe('success cases', () => {
  describe('the slots that are kept free for a push', () => {
    it.each([
      ['push', 12],
      ['commit', 10],
      ['other', 10],
    ] as const)('leave a %s request %i of twelve slots', async (priority, slots) => {
      // ARRANGE
      const pool = memoryMachine({ cores: 16, capacity: 12, pushReserve: 2 }).poolOfProcess(1);

      // ACT
      const lease = await pool.acquire(cpu(1, 12, priority), ownerOf(priority));

      // ASSERT
      expect(lease.cpu).toBe(slots);
    });
  });

  describe('a machine with four of sixteen cores idle', () => {
    it('starts a request for four slots beside another holder', async () => {
      // ARRANGE
      const { poolOfProcess } = memoryMachine({ cores: 16, idlePercent: 25, capacity: 12 });
      await poolOfProcess(1).acquire(cpu(1, 1), ownerOf('holder'));

      // ACT
      const lease = await poolOfProcess(2).acquire(cpu(4, 4), ownerOf('fitting'));

      // ASSERT
      expect(lease.cpu).toBe(4);
    });
  });

  it('gives freed slots to the one that waits within a second', async () => {
    // ARRANGE
    const { clock, poolOfProcess } = memoryMachine();
    const held = await poolOfProcess(1).acquire(cpu(4, 4), ownerOf('holder'));
    const freedAt = 10_000;
    const waiting = poolOfProcess(2, {
      whenTimePasses: (now) => {
        if (now >= freedAt) held.release();
      },
    });

    // ACT
    await waiting.acquire(cpu(4, 4), ownerOf('waiter'));

    // ASSERT
    expect(clock.now()).toBeGreaterThanOrEqual(freedAt);
    expect(clock.now()).toBeLessThan(freedAt + 1_000);
  });

  it(
    'gives the whole pool to one of eight processes at a time while all of them ask at once',
    LIMIT_AT_BACKGROUND_PRIORITY,
    async () => {
      // ARRANGE
      const race = { processes: 8, grants: 4 };
      const everyGrantAlone = { codes: Array(8).fill(0), events: Array(32).fill('alone') };

      // ACT
      const outcome = await raceForTheWholePool(race);

      // ASSERT
      expect(outcome).toEqual(everyGrantAlone);
    },
  );
});

describe('failure cases', () => {
  describe('a process that dies while it holds slots', () => {
    it('loses them at once and not after a minute', async () => {
      // ARRANGE
      const { clock, poolOfProcess, kill } = memoryMachine();
      await poolOfProcess(1).acquire(cpu(4, 4), ownerOf('victim'));
      const waiting = poolOfProcess(2);
      kill(1);

      // ACT
      await waiting.acquire(cpu(4, 4), ownerOf('waiter'));

      // ASSERT
      expect(holders(waiting)).toEqual(['waiter']);
      expect(clock.now()).toBeLessThan(20_000);
    });
  });

  describe('a machine with four of sixteen cores idle', () => {
    it('keeps a request for six slots waiting although eleven slots are free', async () => {
      // ARRANGE
      const { poolOfProcess } = memoryMachine({ cores: 16, idlePercent: 25, capacity: 12 });
      await poolOfProcess(1).acquire(cpu(1, 1), ownerOf('holder'));
      const giveUp = new AbortController();
      const waiting = poolOfProcess(2, {
        whenTimePasses: (now) => {
          if (now > 20_000) giveUp.abort();
        },
      });

      // ACT
      const outcome = await Promise.allSettled([waiting.acquire(cpu(6, 6), ownerOf('large'), giveUp.signal)]);

      // ASSERT
      expect(outcome[0].status).toBe('rejected');
      expect(holders(waiting)).toEqual(['holder']);
    });
  });
});

describe('edge cases', () => {
  describe('two processes that wait for the same slots', () => {
    it('get them in the order of arrival when the later one has the lower process ID', async () => {
      // ARRANGE
      const { clock, poolOfProcess } = memoryMachine();
      const held = await poolOfProcess(1).acquire(cpu(4, 4), ownerOf('holder'));
      const served: string[] = [];
      const useOnce = async (pid: number, label: string): Promise<void> => {
        const lease = await poolOfProcess(pid).acquire(cpu(4, 4), ownerOf(label));
        served.push(label);
        lease.release();
      };
      const early = useOnce(9, 'early');
      await clock.sleep(1_000);
      const late = useOnce(5, 'late');
      await clock.sleep(1_000);

      // ACT
      held.release();
      await Promise.all([early, late]);

      // ASSERT
      expect(served).toEqual(['early', 'late']);
    });
  });
});
