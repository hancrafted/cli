import { memoryPorts } from '@hancrafted/host/testing';
import type { AbsolutePath, Ports } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';
import { after, watched } from '../fixtures/watched-clock.impure.ts';
import { withMutex } from './mutex.impure.ts';

const root = '/state/slots' as AbsolutePath;
const folder = `${root}/mutex`;
const OWN_PID = 10;
const OTHER_PID = 20;
const DEAD_PID = 99;

const fused = (seed: Parameters<typeof memoryPorts>[0]): Ports => watched(memoryPorts(seed), () => undefined);

const inFolder = (name: string | number) => `${folder}/${name}` as AbsolutePath;

interface Holder {
  readonly pid: number;
  readonly acquiredAgo?: number;
  readonly token?: string;
}

function heldBy(ports: Ports, generation: number, { pid, acquiredAgo = 0, token = `held-by-${pid}` }: Holder): void {
  ports.fs.makeDirectory(inFolder(generation), false);
  const owner = { pid, acquiredAt: ports.clock.now() - acquiredAgo, token };
  ports.fs.write(inFolder(`${generation}/owner.json`), JSON.stringify(owner));
}

const releaseGeneration = (ports: Ports, generation: number) =>
  ports.fs.rename(inFolder(`${generation}/owner.json`), inFolder(`${generation}/released`));

const names = (ports: Ports): string[] => (ports.fs.list(folder as AbsolutePath) ?? []).map(({ name }) => name);

const heldGenerations = (ports: Ports): string[] =>
  names(ports).filter((name) => ports.fs.kindOf(inFolder(`${name}/owner.json`), false) === 'file');

function ownerOfHeld(ports: Ports): { pid?: number; acquiredAt?: number; token?: string } | undefined {
  const [generation] = heldGenerations(ports);
  const read = ports.fs.read(inFolder(`${generation}/owner.json`));
  return read.kind === 'text' ? JSON.parse(read.text) : undefined;
}

type Rename = Ports['fs']['rename'];

function renamingWith(ports: Ports, hook: (from: AbsolutePath, to: AbsolutePath) => void): Ports {
  const rename: Rename = (from, to) => {
    hook(from, to);
    return ports.fs.rename(from, to);
  };
  return { ...ports, fs: { ...ports.fs, rename } };
}

describe('success cases', () => {
  describe('withMutex', () => {
    it('runs the body while it holds one generation and frees it afterwards', async () => {
      // ARRANGE
      const base = fused({ pid: OWN_PID });
      let heldInside: string[] = [];
      // ACT
      const result = await withMutex(base, root, () => {
        heldInside = heldGenerations(base);
        return 'done';
      });
      // ASSERT
      expect(result).toBe('done');
      expect(heldInside).toEqual(['1']);
      expect(heldGenerations(base)).toEqual([]);
    });

    it('writes its pid, the time and a unique token into the generation it holds', async () => {
      // ARRANGE
      const base = fused({ pid: OWN_PID, startedAt: 5_000 });
      let owner: ReturnType<typeof ownerOfHeld>;
      // ACT
      await withMutex(base, root, () => {
        owner = ownerOfHeld(base);
      });
      // ASSERT
      expect(owner).toEqual({ pid: OWN_PID, acquiredAt: 5_000, token: expect.stringMatching(/^10-5000-\d+$/) });
    });

    it('hands every entry a token no other entry has, even from one pid at one instant', async () => {
      // ARRANGE
      const base = fused({ pid: OWN_PID });
      const tokens: (string | undefined)[] = [];
      // ACT
      await withMutex(base, root, () => tokens.push(ownerOfHeld(base)?.token));
      await withMutex(base, root, () => tokens.push(ownerOfHeld(base)?.token));
      // ASSERT
      expect(new Set(tokens).size).toBe(2);
    });

    it('waits while a live owner holds the mutex and enters once it is released', async () => {
      // ARRANGE
      const base = fused({ pid: OWN_PID, isAlive: () => true });
      heldBy(base, 1, { pid: OTHER_PID });
      const startedAt = base.clock.now();
      const world = watched(
        base,
        after(base.clock, 100, () => releaseGeneration(base, 1)),
      );
      let waitedMilliseconds = 0;
      // ACT
      await withMutex(world, root, () => {
        waitedMilliseconds = base.clock.now() - startedAt;
      });
      // ASSERT
      expect(waitedMilliseconds).toBeGreaterThanOrEqual(100);
      expect(waitedMilliseconds).toBeLessThan(10_000);
    });

    it('takes the generation after the highest and removes every older one', async () => {
      // ARRANGE
      const base = fused({ pid: OWN_PID });
      for (const generation of [2, 3]) {
        heldBy(base, generation, { pid: OTHER_PID });
        releaseGeneration(base, generation);
      }
      let inside: string[] = [];
      // ACT
      await withMutex(base, root, () => {
        inside = names(base);
      });
      // ASSERT
      expect(inside).toEqual(['4']);
    });
  });
});

describe('failure cases', () => {
  describe('withMutex', () => {
    it('enters at once over a holder whose pid is dead', async () => {
      // ARRANGE
      const base = fused({ pid: OWN_PID });
      heldBy(base, 1, { pid: DEAD_PID });
      const startedAt = base.clock.now();
      // ACT
      const enteredAt = await withMutex(base, root, () => base.clock.now());
      // ASSERT
      expect(enteredAt).toBe(startedAt);
    });

    it('enters at once over a live holder that has held the mutex for more than 10 seconds', async () => {
      // ARRANGE
      const base = fused({ pid: OWN_PID, startedAt: 50_000, isAlive: () => true });
      heldBy(base, 1, { pid: OTHER_PID, acquiredAgo: 10_001 });
      const startedAt = base.clock.now();
      // ACT
      const enteredAt = await withMutex(base, root, () => base.clock.now());
      // ASSERT
      expect(enteredAt).toBe(startedAt);
    });

    it('waits for a waiter that claimed the next generation first, though both judged the dead holder', async () => {
      // ARRANGE
      const base = fused({ pid: OWN_PID, isAlive: (pid) => pid !== DEAD_PID });
      heldBy(base, 1, { pid: DEAD_PID });
      const other = { ...base, proc: { ...base.proc, pid: OTHER_PID } };
      const events: string[] = [];
      let otherRun: Promise<void> | undefined;
      const racer = renamingWith(base, (_, to) => {
        if (otherRun !== undefined || to !== inFolder(2)) return;
        otherRun = withMutex(other, root, () => {
          events.push(`other held ${heldGenerations(base).join(',')}`);
        });
      });
      // ACT
      await withMutex(racer, root, () => {
        events.push(`racer held ${heldGenerations(base).join(',')}`);
      });
      await otherRun;
      // ASSERT
      expect(events).toEqual(['other held 2', 'racer held 3']);
    });

    it('gives up a generation it claimed after a newer one appeared, and waits for the newer holder', async () => {
      // ARRANGE
      const base = fused({ pid: OWN_PID, isAlive: (pid) => pid !== DEAD_PID });
      heldBy(base, 1, { pid: DEAD_PID });
      let superseded = false;
      const racer = renamingWith(base, (_, to) => {
        if (superseded || to !== inFolder(2)) return;
        superseded = true;
        heldBy(base, 3, { pid: OTHER_PID });
      });
      const startedAt = base.clock.now();
      const world = watched(
        racer,
        after(base.clock, 200, () => releaseGeneration(base, 3)),
      );
      let entered = { generations: [] as string[], waitedMilliseconds: 0 };
      // ACT
      await withMutex(world, root, () => {
        entered = { generations: heldGenerations(base), waitedMilliseconds: base.clock.now() - startedAt };
      });
      // ASSERT
      expect(entered.generations).toEqual(['4']);
      expect(entered.waitedMilliseconds).toBeGreaterThanOrEqual(200);
    });

    it('frees the mutex when the body throws, and rethrows', async () => {
      // ARRANGE
      const base = fused({ pid: OWN_PID });
      // ACT
      const outcome = withMutex(base, root, () => {
        throw new Error('boom');
      });
      // ASSERT
      await expect(outcome).rejects.toThrow('boom');
      expect(heldGenerations(base)).toEqual([]);
    });
  });
});

describe('edge cases', () => {
  describe('withMutex', () => {
    it('enters at once over a generation that never received an owner file once it is 10 seconds old', async () => {
      // ARRANGE
      const base = fused({ pid: OWN_PID, isAlive: () => true });
      base.fs.makeDirectory(inFolder(1), false);
      await base.clock.sleep(10_001);
      const startedAt = base.clock.now();
      // ACT
      const enteredAt = await withMutex(base, root, () => base.clock.now());
      // ASSERT
      expect(enteredAt).toBe(startedAt);
    });

    it('waits out the 10 second grace of a generation with no owner file before it enters', async () => {
      // ARRANGE
      const base = fused({ pid: OWN_PID, isAlive: () => true });
      base.fs.makeDirectory(inFolder(1), false);
      const startedAt = base.clock.now();
      // ACT
      const waitedMilliseconds = await withMutex(
        watched(base, () => undefined),
        root,
        () => base.clock.now() - startedAt,
      );
      // ASSERT
      expect(waitedMilliseconds).toBeGreaterThan(10_000);
    });

    it('frees only its own generation when a newer holder took over while the body ran', async () => {
      // ARRANGE
      const base = fused({ pid: OWN_PID, isAlive: () => true });
      // ACT
      await withMutex(base, root, () => heldBy(base, 2, { pid: OTHER_PID }));
      // ASSERT
      expect(heldGenerations(base)).toEqual(['2']);
    });

    it('is not blocked by the staging directory of a crashed claimer, and sweeps it once it is old', async () => {
      // ARRANGE
      const base = fused({ pid: OWN_PID });
      base.fs.makeDirectory(inFolder('staging.1-1-1'), false);
      await base.clock.sleep(10_001);
      const startedAt = base.clock.now();
      // ACT
      const enteredAt = await withMutex(base, root, () => base.clock.now());
      // ASSERT
      expect(enteredAt).toBe(startedAt);
      expect(names(base)).toEqual(['1']);
    });
  });
});
