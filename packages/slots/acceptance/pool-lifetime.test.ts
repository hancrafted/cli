import { memoryPorts } from '@hancrafted/host/testing';
import type { AbsolutePath, Clock, LeaseOwner, SlotPool, SlotRequest } from '@hancrafted/kernel';
import { slotPool } from '@hancrafted/slots';
import { describe, expect, it } from 'vitest';

const LONGEST_WAIT_MILLISECONDS = 600_000;
const WHOLE_POOL: SlotRequest = { kind: 'cpu', minimum: 4, maximum: 4 };

const ownerOf = (label: string): LeaseOwner => {
  const folder = `/${label}` as AbsolutePath;
  return { repo: folder, worktree: folder, label };
};

interface Behaviour {
  readonly sendsHeartbeats?: () => boolean;
  readonly whenTimePasses?: (now: number) => void;
}

function machineWithFourSlots() {
  const ports = memoryPorts({ cores: 8, isAlive: () => true });
  const poolOfProcess = (pid: number, { sendsHeartbeats = () => true, whenTimePasses }: Behaviour = {}): SlotPool => {
    const clock = {
      ...ports.clock,
      repeat: (milliseconds: number, task: () => void) =>
        ports.clock.repeat(milliseconds, () => {
          if (sendsHeartbeats()) task();
        }),
      async sleep(milliseconds: number) {
        if (ports.clock.now() > LONGEST_WAIT_MILLISECONDS) throw new Error('waited without end');
        await ports.clock.sleep(milliseconds);
        whenTimePasses?.(ports.clock.now());
      },
    };
    return slotPool({ ...ports, clock, proc: { ...ports.proc, pid } }, { capacity: 4, pushReserve: 0 });
  };
  return { clock: ports.clock, poolOfProcess };
}

async function letPass(clock: Clock, seconds: number): Promise<void> {
  for (let second = 0; second < seconds; second += 1) {
    await clock.sleep(1_000);
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
}

const holders = (pool: SlotPool): string[] => pool.snapshot().holders.map(({ owner }) => owner.label);

describe('success cases', () => {
  describe('a process that releases its slots and runs on', () => {
    it('hands them to a waiting process at once', async () => {
      // ARRANGE
      const { clock, poolOfProcess } = machineWithFourSlots();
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
      const { poolOfProcess } = machineWithFourSlots();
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
      const { clock, poolOfProcess } = machineWithFourSlots();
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
      const { poolOfProcess } = machineWithFourSlots();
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
      const { clock, poolOfProcess } = machineWithFourSlots();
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
