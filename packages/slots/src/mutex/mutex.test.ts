import { memoryPorts } from '@hancrafted/host/testing';
import type { AbsolutePath, EpochMilliseconds, Ports } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';
import { withMutex } from './mutex.impure.ts';
const encode = (owner: { pid: number; acquiredAt: number; token: string }) => JSON.stringify(owner);

const root = '/state/slots' as AbsolutePath;
const directory = `${root}/mutex` as AbsolutePath;
const ownerFile = `${directory}/owner.json` as AbsolutePath;
const breakLock = `${root}/break` as AbsolutePath;
const OWN_PID = 10;
const OTHER_PID = 20;
const THIRD_PID = 30;
const DEAD_PID = 99;
const FUSE_SLEEPS = 1_000;

function counted(ports: Ports, onSleep: (count: number) => void = () => undefined) {
  let sleeps = 0;
  const clock: Ports['clock'] = {
    ...ports.clock,
    sleep: async (milliseconds) => {
      sleeps += 1;
      if (sleeps > FUSE_SLEEPS) throw new Error('the mutex waited without end');
      await ports.clock.sleep(milliseconds);
      onSleep(sleeps);
    },
  };
  return { ports: { ...ports, clock }, sleeps: () => sleeps };
}

interface Holder {
  readonly pid: number;
  readonly acquiredAgo?: number;
  readonly token?: string;
}

function heldBy(ports: Ports, { pid, acquiredAgo = 0, token = `held-by-${pid}` }: Holder): void {
  ports.fs.makeDirectory(directory, false);
  const acquiredAt = (ports.clock.now() - acquiredAgo) as EpochMilliseconds;
  ports.fs.write(ownerFile, encode({ pid, acquiredAt, token }));
}

function ownerOnDisk(ports: Ports): { pid?: number; token?: string } | undefined {
  const read = ports.fs.read(ownerFile);
  return read.kind === 'text' ? JSON.parse(read.text) : undefined;
}

function strandedUnder(ports: Ports): string[] {
  return (ports.fs.list(root) ?? []).map((entry) => entry.name).filter((name) => name !== 'mutex');
}

type Rename = Ports['fs']['rename'];

function withRename(
  ports: Ports,
  hook: (real: Rename, from: AbsolutePath, to: AbsolutePath) => ReturnType<Rename>,
): Ports {
  const real: Rename = (from, to) => ports.fs.rename(from, to);
  return { ...ports, fs: { ...ports.fs, rename: (from, to) => hook(real, from, to) } };
}

describe('success cases', () => {
  describe('withMutex', () => {
    it('runs the body inside the mutex and removes the mutex afterwards', async () => {
      // ARRANGE
      const base = memoryPorts({ pid: OWN_PID });
      let heldInside: string | undefined;
      // ACT
      const result = await withMutex(base, root, () => {
        heldInside = base.fs.kindOf(directory, false);
        return 'done';
      });
      // ASSERT
      expect(result).toBe('done');
      expect(heldInside).toBe('directory');
      expect(base.fs.kindOf(directory, false)).toBeUndefined();
    });

    it('writes its pid, the time and a unique token into the mutex while it holds it', async () => {
      // ARRANGE
      const base = memoryPorts({ pid: OWN_PID, startedAt: 5_000 });
      let owner: { pid?: number; acquiredAt?: number; token?: string } | undefined;
      // ACT
      await withMutex(base, root, () => {
        owner = ownerOnDisk(base);
      });
      // ASSERT
      expect(owner).toEqual({ pid: OWN_PID, acquiredAt: 5_000, token: expect.stringMatching(/^10-5000-\d+$/) });
    });

    it('hands every entry a token no other entry has, even from one pid at one instant', async () => {
      // ARRANGE
      const base = memoryPorts({ pid: OWN_PID });
      const tokens: (string | undefined)[] = [];
      // ACT
      await withMutex(base, root, () => tokens.push(ownerOnDisk(base)?.token));
      await withMutex(base, root, () => tokens.push(ownerOnDisk(base)?.token));
      // ASSERT
      expect(new Set(tokens).size).toBe(2);
    });

    it('waits while a live owner holds the mutex and enters once it is released', async () => {
      // ARRANGE
      const base = memoryPorts({ pid: OWN_PID, isAlive: () => true });
      heldBy(base, { pid: OTHER_PID });
      const world = counted(base, (count) => {
        if (count === 3) base.fs.remove(directory);
      });
      // ACT
      await withMutex(world.ports, root, () => undefined);
      // ASSERT
      expect(world.sleeps()).toBe(3);
    });
  });
});

describe('failure cases', () => {
  describe('withMutex', () => {
    it('breaks a mutex whose owner pid is dead without waiting', async () => {
      // ARRANGE
      const base = memoryPorts({ pid: OWN_PID });
      heldBy(base, { pid: OTHER_PID });
      const world = counted(base);
      // ACT
      await withMutex(world.ports, root, () => undefined);
      // ASSERT
      expect(world.sleeps()).toBe(0);
    });

    it('breaks a mutex a live owner has held for more than 10 seconds without waiting', async () => {
      // ARRANGE
      const base = memoryPorts({ pid: OWN_PID, startedAt: 50_000, isAlive: () => true });
      heldBy(base, { pid: OTHER_PID, acquiredAgo: 10_001 });
      const world = counted(base);
      // ACT
      await withMutex(world.ports, root, () => undefined);
      // ASSERT
      expect(world.sleeps()).toBe(0);
    });

    it('does not take a live mutex that another waiter broke and re-acquired after both judged the old one stale', async () => {
      // ARRANGE
      const base = memoryPorts({ pid: OWN_PID, isAlive: (pid) => pid !== DEAD_PID });
      heldBy(base, { pid: DEAD_PID, token: 'dead-token' });
      const holder = { ...base, proc: { ...base.proc, pid: OTHER_PID } };
      const events: string[] = [];
      let holderRun: Promise<void> | undefined;
      const racer = withRename(base, (rename, from, to) => {
        if (holderRun === undefined && from === directory) {
          holderRun = withMutex(holder, root, () => {
            events.push(`holder saw pid ${ownerOnDisk(base)?.pid}`);
          });
        }
        return rename(from, to);
      });
      // ACT
      await withMutex(racer, root, () => {
        events.push(`racer saw pid ${ownerOnDisk(base)?.pid}`);
      });
      await holderRun;
      // ASSERT
      expect(events.toSorted()).toEqual([`holder saw pid ${OTHER_PID}`, `racer saw pid ${OWN_PID}`]);
      expect(base.fs.kindOf(directory, false)).toBeUndefined();
      expect(strandedUnder(base)).toEqual([]);
    });

    it('lets no third process in beside a holder that replaced the stale mutex after a waiter judged it', async () => {
      // ARRANGE
      const base = memoryPorts({ pid: OWN_PID, isAlive: (pid) => pid !== DEAD_PID });
      heldBy(base, { pid: DEAD_PID, token: 'dead-token' });
      const third = { ...base, proc: { ...base.proc, pid: THIRD_PID } };
      const events: string[] = [];
      let thirdRun: Promise<void> | undefined;
      const racer = withRename(base, (rename, from, to) => {
        if (thirdRun !== undefined) return rename(from, to);
        base.fs.remove(directory);
        heldBy(base, { pid: OTHER_PID, token: 'live-token' });
        events.push('holder entered');
        const answer = rename(from, to);
        thirdRun = withMutex(third, root, () => {
          events.push('third entered');
        });
        return answer;
      });
      const world = counted(racer, (count) => {
        if (count !== 1) return;
        events.push('holder left');
        base.fs.remove(directory);
      });
      // ACT
      await withMutex(world.ports, root, () => {
        events.push('racer entered');
      });
      await thirdRun;
      // ASSERT
      expect(events.slice(0, 2)).toEqual(['holder entered', 'holder left']);
      expect(events.toSorted()).toEqual(['holder entered', 'holder left', 'racer entered', 'third entered']);
      expect(strandedUnder(base)).toEqual([]);
    });

    it('waits on a break lock that another breaker holds until it is 10 seconds old, even when that breaker is dead', async () => {
      // ARRANGE
      const base = memoryPorts({ pid: OWN_PID, isAlive: (pid) => pid !== DEAD_PID });
      heldBy(base, { pid: DEAD_PID, token: 'dead-token' });
      base.fs.makeDirectory(breakLock, false);
      base.fs.write(
        `${breakLock}/owner.json` as AbsolutePath,
        encode({ pid: DEAD_PID, acquiredAt: base.clock.now(), token: 'breaker' }),
      );
      const startedAt = base.clock.now();
      let enteredAt = startedAt;
      // ACT
      await withMutex(counted(base).ports, root, () => {
        enteredAt = base.clock.now();
      });
      // ASSERT
      expect(enteredAt - startedAt).toBeGreaterThan(10_000);
      expect(strandedUnder(base)).toEqual([]);
    });

    it('removes the mutex when the body throws, and rethrows', async () => {
      // ARRANGE
      const base = memoryPorts({ pid: OWN_PID });
      // ACT
      const outcome = withMutex(base, root, () => {
        throw new Error('boom');
      });
      // ASSERT
      await expect(outcome).rejects.toThrow('boom');
      expect(base.fs.kindOf(directory, false)).toBeUndefined();
    });
  });
});

describe('edge cases', () => {
  describe('withMutex', () => {
    it('breaks a mutex directory that never received an owner file once it is 10 seconds old', async () => {
      // ARRANGE
      const base = memoryPorts({ pid: OWN_PID, isAlive: () => true });
      base.fs.makeDirectory(root, false);
      base.fs.makeDirectory(directory, true);
      await base.clock.sleep(10_001);
      const world = counted(base);
      // ACT
      await withMutex(world.ports, root, () => undefined);
      // ASSERT
      expect(world.sleeps()).toBe(0);
    });

    it('waits on a mutex directory that is still inside its 10 second grace for an owner file', async () => {
      // ARRANGE
      const base = memoryPorts({ pid: OWN_PID, isAlive: () => true });
      base.fs.makeDirectory(root, false);
      base.fs.makeDirectory(directory, true);
      const world = counted(base, (count) => {
        if (count === 2) base.fs.remove(directory);
      });
      // ACT
      await withMutex(world.ports, root, () => undefined);
      // ASSERT
      expect(world.sleeps()).toBe(2);
    });

    it('leaves a mutex that another process took over while the body ran', async () => {
      // ARRANGE
      const base = memoryPorts({ pid: OWN_PID, isAlive: () => true });
      // ACT
      await withMutex(base, root, () => {
        base.fs.remove(directory);
        heldBy(base, { pid: OTHER_PID });
      });
      // ASSERT
      expect(base.fs.kindOf(directory, false)).toBe('directory');
    });
  });
});
