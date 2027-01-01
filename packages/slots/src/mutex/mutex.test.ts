import { memoryPorts } from '@hancrafted/host/testing';
import type { AbsolutePath, EpochMilliseconds, Ports } from '@hancrafted/kernel';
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

type Write = Ports['fs']['write'];

function writingWith(ports: Ports, hook: (path: AbsolutePath) => void): Ports {
  const write: Write = (path, text, mode) => {
    hook(path);
    ports.fs.write(path, text, mode);
  };
  return { ...ports, fs: { ...ports.fs, write } };
}

type Remove = Ports['fs']['remove'];

function removingWith(ports: Ports, hook: (path: AbsolutePath) => void): Ports {
  const remove: Remove = (path) => {
    hook(path);
    ports.fs.remove(path);
  };
  return { ...ports, fs: { ...ports.fs, remove } };
}

const isTrash = (path: AbsolutePath): boolean => path.startsWith(`${folder}/trash.`);

function released(ports: Ports, generation: number): void {
  heldBy(ports, generation, { pid: OTHER_PID });
  releaseGeneration(ports, generation);
}

const stagingOf = (path: AbsolutePath): AbsolutePath | undefined =>
  /\/staging\.[^/]+\/owner\.json$/.test(path) ? (path.slice(0, -'/owner.json'.length) as AbsolutePath) : undefined;

function refused(code: string): Error {
  return Object.assign(new Error(`${code}: refused`), { code });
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

    it('frees a live holder only after waiting 10 seconds itself, however long ago the holder says it entered', async () => {
      // ARRANGE
      const base = fused({ pid: OWN_PID, startedAt: 50_000, isAlive: () => true });
      heldBy(base, 1, { pid: OTHER_PID, acquiredAgo: 40_000 });
      const startedAt = base.clock.now();
      // ACT
      const waitedMilliseconds = await withMutex(base, root, () => base.clock.now() - startedAt);
      // ASSERT
      expect(waitedMilliseconds).toBeGreaterThan(10_000);
      expect(waitedMilliseconds).toBeLessThan(10_100);
    });

    it('keeps waiting for a live holder when the wall clock steps forward past 10 seconds', async () => {
      // ARRANGE
      const base = fused({ pid: OWN_PID, isAlive: () => true });
      heldBy(base, 1, { pid: OTHER_PID });
      const startedAt = base.clock.now();
      let stepMilliseconds = 0;
      const now = () => (base.clock.now() + stepMilliseconds) as EpochMilliseconds;
      const stepped: Ports = { ...base, clock: { ...base.clock, now } };
      const world = watched(stepped, () => {
        stepMilliseconds = 60_000;
        after(base.clock, 100, () => releaseGeneration(base, 1))();
      });
      // ACT
      const waitedMilliseconds = await withMutex(world, root, () => base.clock.now() - startedAt);
      // ASSERT
      expect(waitedMilliseconds).toBeGreaterThanOrEqual(100);
    });

    it('starts its 10 seconds again when a newer live holder takes over the highest generation', async () => {
      // ARRANGE
      const base = fused({ pid: OWN_PID, isAlive: () => true });
      heldBy(base, 1, { pid: OTHER_PID });
      const startedAt = base.clock.now();
      const handOver = after(base.clock, 9_000, () => {
        releaseGeneration(base, 1);
        heldBy(base, 2, { pid: OTHER_PID + 1 });
      });
      const world = watched(base, handOver);
      // ACT
      const waitedMilliseconds = await withMutex(world, root, () => base.clock.now() - startedAt);
      // ASSERT
      expect(waitedMilliseconds).toBeGreaterThan(19_000);
    });

    it('loses its claim and tries again when its staging directory is swept before its owner file lands', async () => {
      // ARRANGE
      const base = fused({ pid: OWN_PID });
      let swept = 0;
      const world = writingWith(base, (path) => {
        const staging = stagingOf(path);
        if (staging === undefined || swept > 0) return;
        swept += 1;
        base.fs.remove(staging);
      });
      let heldInside: string[] = [];
      // ACT
      const result = await withMutex(world, root, () => {
        heldInside = heldGenerations(base);
        return 'done';
      });
      // ASSERT
      expect({ result, swept, heldInside }).toEqual({ result: 'done', swept: 1, heldInside: ['1'] });
    });

    it('rethrows a claim whose owner file the disk refuses for any reason but a missing directory', async () => {
      // ARRANGE
      const base = fused({ pid: OWN_PID });
      const world = writingWith(base, (path) => {
        if (stagingOf(path) !== undefined) throw refused('ENOSPC');
      });
      // ACT
      const outcome = withMutex(world, root, () => 'done');
      // ASSERT
      await expect(outcome).rejects.toThrow('ENOSPC');
    });

    it('enters although a late claimer still writes into a swept generation, and leaves the rest to a later entry', async () => {
      // ARRANGE
      const base = fused({ pid: OWN_PID });
      released(base, 1);
      const world = removingWith(base, (path) => {
        if (isTrash(path)) throw refused('ENOTEMPTY');
      });
      // ACT
      const result = await withMutex(world, root, () => 'done');
      const leftBehind = names(base).filter((name) => name.startsWith('trash.')).length;
      await base.clock.sleep(10_001);
      await withMutex(base, root, () => undefined);
      // ASSERT
      expect({ result, leftBehind }).toEqual({ result: 'done', leftBehind: 1 });
      expect(names(base)).toEqual(['3']);
    });

    it('rethrows when the disk refuses to remove a swept generation for any other reason, and frees the mutex', async () => {
      // ARRANGE
      const base = fused({ pid: OWN_PID });
      released(base, 1);
      const world = removingWith(base, (path) => {
        if (isTrash(path)) throw refused('EACCES');
      });
      // ACT
      const outcome = withMutex(world, root, () => 'done');
      // ASSERT
      await expect(outcome).rejects.toThrow('EACCES');
      expect(heldGenerations(base)).toEqual([]);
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

    it('enters although the disk refuses to hand back a generation that a newer holder is sweeping', async () => {
      // ARRANGE
      const base = fused({ pid: OWN_PID, isAlive: (pid) => pid !== DEAD_PID });
      heldBy(base, 1, { pid: DEAD_PID });
      let superseded = false;
      const world = renamingWith(base, (from, to) => {
        if (from === inFolder('2/owner.json')) throw refused('EINVAL');
        if (superseded || to !== inFolder(2)) return;
        superseded = true;
        released(base, 3);
      });
      // ACT
      const entered = await withMutex(world, root, () => names(base));
      // ASSERT
      expect(entered).toEqual(['4']);
    });

    it('keeps the result of the body although the disk refuses to release a generation a newer holder took over', async () => {
      // ARRANGE
      const base = fused({ pid: OWN_PID });
      const world = renamingWith(base, (from) => {
        if (from === inFolder('1/owner.json')) throw refused('EACCES');
      });
      // ACT
      const result = await withMutex(world, root, () => {
        heldBy(base, 2, { pid: OTHER_PID });
        return 'done';
      });
      // ASSERT
      expect(result).toBe('done');
    });

    it('rethrows when the disk refuses to release the newest generation, which others wait for', async () => {
      // ARRANGE
      const base = fused({ pid: OWN_PID });
      const world = renamingWith(base, (from) => {
        if (from === inFolder('1/owner.json')) throw refused('EINVAL');
      });
      // ACT
      const outcome = withMutex(world, root, () => 'done');
      // ASSERT
      await expect(outcome).rejects.toThrow('EINVAL');
    });

    it('tries again when the disk refuses its owner file because its staging directory is being swept', async () => {
      // ARRANGE
      const base = fused({ pid: OWN_PID });
      let swept = 0;
      const world = writingWith(base, (path) => {
        const staging = stagingOf(path);
        if (staging === undefined || swept > 0) return;
        swept += 1;
        base.fs.remove(staging);
        throw refused('EINVAL');
      });
      // ACT
      const result = await withMutex(world, root, () => 'done');
      // ASSERT
      expect({ result, swept }).toEqual({ result: 'done', swept: 1 });
    });

    it('enters although another sweeper takes an old generation away during the move to the trash', async () => {
      // ARRANGE
      const base = fused({ pid: OWN_PID });
      released(base, 1);
      const world = renamingWith(base, (from) => {
        if (from !== inFolder(1)) return;
        base.fs.remove(from);
        throw refused('EINVAL');
      });
      // ACT
      const result = await withMutex(world, root, () => 'done');
      // ASSERT
      expect(result).toBe('done');
    });

    it('rethrows when the disk refuses to move an old generation that is still there', async () => {
      // ARRANGE
      const base = fused({ pid: OWN_PID });
      released(base, 1);
      const world = renamingWith(base, (from) => {
        if (from === inFolder(1)) throw refused('EACCES');
      });
      // ACT
      const outcome = withMutex(world, root, () => 'done');
      // ASSERT
      await expect(outcome).rejects.toThrow('EACCES');
    });

    it('rethrows a failed release when the mutex folder cannot be listed, since nothing shows a newer holder', async () => {
      // ARRANGE
      const base = fused({ pid: OWN_PID });
      let unreadable = false;
      const list: Ports['fs']['list'] = (path) => (unreadable ? undefined : base.fs.list(path));
      const listing: Ports = { ...base, fs: { ...base.fs, list } };
      const world = renamingWith(listing, (from) => {
        if (from === inFolder('1/owner.json')) throw refused('EACCES');
      });
      // ACT
      const outcome = withMutex(world, root, () => {
        unreadable = true;
      });
      // ASSERT
      await expect(outcome).rejects.toThrow('EACCES');
    });

    it('rethrows a refused owner file when the staging directory is still listed but cannot be examined', async () => {
      // ARRANGE
      const base = fused({ pid: OWN_PID });
      const kindOf: Ports['fs']['kindOf'] = () => undefined;
      const world = writingWith({ ...base, fs: { ...base.fs, kindOf } }, (path) => {
        if (stagingOf(path) !== undefined) throw refused('EIO');
      });
      // ACT
      const outcome = withMutex(world, root, () => 'done');
      // ASSERT
      await expect(outcome).rejects.toThrow('EIO');
    });

    it('rethrows when the disk refuses the staging directory itself, instead of trying forever', async () => {
      // ARRANGE
      const base = fused({ pid: OWN_PID });
      const makeDirectory: Ports['fs']['makeDirectory'] = (path, exclusive) => {
        if (path.startsWith(inFolder('staging.'))) throw refused('EACCES');
        return base.fs.makeDirectory(path, exclusive);
      };
      const world: Ports = { ...base, fs: { ...base.fs, makeDirectory } };
      // ACT
      const outcome = withMutex(world, root, () => 'done');
      // ASSERT
      await expect(outcome).rejects.toThrow('EACCES');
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
    it('waits 10 seconds itself over a generation that never received an owner file, however old it is', async () => {
      // ARRANGE
      const base = fused({ pid: OWN_PID, isAlive: () => true });
      base.fs.makeDirectory(inFolder(1), false);
      await base.clock.sleep(60_000);
      const startedAt = base.clock.now();
      // ACT
      const waitedMilliseconds = await withMutex(base, root, () => base.clock.now() - startedAt);
      // ASSERT
      expect(waitedMilliseconds).toBeGreaterThan(10_000);
      expect(waitedMilliseconds).toBeLessThan(10_100);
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
