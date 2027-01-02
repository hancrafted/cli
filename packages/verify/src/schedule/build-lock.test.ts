import { join } from 'node:path';

import { memoryPorts, type MemorySeed } from '@hancrafted/host/testing';
import type { AbsolutePath, Fs, Io, Lease, LeaseId, SlotPool } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';

import type { Plan, Step } from '../plan/plan.types.ts';
import { buildLockFolder } from './build-lock.impure.ts';
import { runPlan } from './run-plan.impure.ts';

const root = '/project' as AbsolutePath;
const OWN_PID = 1_000;
const HOLDER_PID = 4_242;
const OTHER_PID = 2_000;
const HOLDER_START = 'Mon Dec 14 09:00:00 2026';
const HOLDER = JSON.stringify({ pid: HOLDER_PID, startUtc: HOLDER_START, label: 'verify:all', steps: ['build-bin'] });
const WAITING = `○ verify:build: waiting for pid ${HOLDER_PID} (verify:all build-bin) to finish writing build outputs in /project\n`;
const TAKEOVER = `⚠ verify:build: pid ${HOLDER_PID} (verify:all build-bin) held the build lock of /project and is gone; taking it over\n`;
const LOCK_WAIT_LIMIT_MILLISECONDS = 60_000;
const unavailable = (code: string) => `⚠ verify:build: build lock unavailable (${code}); running without it\n`;
const unclean = (code: string) => `⚠ verify:build: could not clear old build lock folders (${code})\n`;
const unreleased = (code: string) => `⚠ verify:build: could not release the build lock (${code})\n`;
const ok = { code: 0, stdout: '', stderr: '', milliseconds: 0 };

const pool: SlotPool = {
  acquire: async () =>
    ({ id: 'lease' as LeaseId, cpu: 1, timeoutScale: 1, environment: {}, release: () => undefined }) satisfies Lease,
  snapshot: () => ({ bounded: false, capacity: 1, holders: [], waiting: [] }),
};

const writesBinary: NonNullable<MemorySeed['respond']> = (request, files) => {
  if (request.command === 'bin') files.write('/project/dist/app', 'binary');
  return ok;
};

const bin: Step = { name: 'bin', command: 'bin', args: [], lane: 'code', outputs: ['dist/app'] };
const lint: Step = { name: 'lint', command: 'lint', args: [], lane: 'code' };

const plan = (...phases: Step[][]): Plan => ({
  name: 'build',
  label: 'verify:build',
  preflight: false,
  audience: 'ci',
  priority: 'other',
  phases,
});

interface SetupOptions {
  readonly wrapFs?: (fs: Fs) => Fs;
  readonly waitLimitMilliseconds?: number;
}

const systemError = (code: string): Error => Object.assign(new Error(`${code}: lock folder`), { code });

function setup(seed: MemorySeed = {}, options: SetupOptions = {}) {
  const ports = memoryPorts({
    cores: 4,
    pid: OWN_PID,
    files: { '/project/package.json': '{"scripts":{}}' },
    directories: ['/other'],
    respond: writesBinary,
    ...seed,
  });
  ports.clock.repeat(options.waitLimitMilliseconds ?? LOCK_WAIT_LIMIT_MILLISECONDS, () => {
    throw new Error('waited a whole virtual minute for the build lock');
  });
  const printed: string[] = [];
  const io: Io = { out: (text) => printed.push(text), err: (text) => printed.push(text), readStdin: async () => '' };
  const context = {
    pool,
    ports: { ...ports, fs: options.wrapFs?.(ports.fs) ?? ports.fs },
    root,
    checkout: root,
    owner: { repo: root, worktree: root },
    testBudgetMilliseconds: 3_000,
  };
  const run = (phases: Plan) => runPlan(phases, context, io);
  const runAsAnotherProcess = (phases: Plan) =>
    runPlan(phases, { ...context, ports: { ...context.ports, proc: { ...ports.proc, pid: OTHER_PID } } }, io);
  const holderFile = (where: AbsolutePath, generation = 1) =>
    join(buildLockFolder(ports, where), String(generation), 'holder.json') as AbsolutePath;
  const seedHolder = (where: AbsolutePath = root, generation = 1) => {
    ports.fs.makeDirectory(join(buildLockFolder(ports, where), String(generation)) as AbsolutePath, false);
    ports.fs.write(holderFile(where, generation), HOLDER);
  };
  const releaseAfter = (milliseconds: number, generation = 1) => {
    const stop = ports.clock.repeat(milliseconds, () => {
      const file = holderFile(root, generation);
      ports.fs.rename(file, join(file, '..', 'released') as AbsolutePath);
      stop();
    });
  };
  return { ports, printed, run, runAsAnotherProcess, seedHolder, holderFile, releaseAfter };
}

const alive = (pid: number) => pid === OWN_PID || pid === HOLDER_PID;
const started = { [HOLDER_PID]: HOLDER_START };

describe('success cases', () => {
  describe('build lock', () => {
    it('waits while another live run writes build outputs in the same folder, says who, then runs', async () => {
      // ARRANGE
      const releaseAfter = 1_500;
      const { ports, printed, run, seedHolder, holderFile } = setup({ isAlive: alive, starts: started });
      seedHolder();
      const startedAt = ports.clock.now();
      const stop = ports.clock.repeat(releaseAfter, () => {
        ports.fs.rename(holderFile(root), join(holderFile(root), '..', 'released') as AbsolutePath);
        stop();
      });
      // ACT
      const passed = await run(plan([bin]));
      // ASSERT
      expect(passed).toBe(true);
      expect(printed.filter((line) => line === WAITING)).toHaveLength(1);
      expect(ports.clock.now() - startedAt).toBeGreaterThanOrEqual(releaseAfter);
      expect(printed.join('')).not.toContain('taking it over');
      expect(ports.ran().map((request) => request.command)).toEqual(['bin']);
    });

    it('runs a phase that writes no declared output while another run holds the build lock', async () => {
      // ARRANGE
      const { ports, printed, run, seedHolder } = setup({ isAlive: alive, starts: started });
      seedHolder();
      // ACT
      const passed = await run(plan([lint]));
      // ASSERT
      expect(passed).toBe(true);
      expect(printed).not.toContain(WAITING);
      expect(ports.ran().map((request) => request.command)).toEqual(['lint']);
    });

    it('releases the build lock when its phase ends, so the next run goes straight in', async () => {
      // ARRANGE
      const { printed, run, runAsAnotherProcess } = setup({ isAlive: alive });
      await run(plan([bin]));
      // ACT
      const passed = await runAsAnotherProcess(plan([bin]));
      // ASSERT
      expect(passed).toBe(true);
      expect(printed.join('')).not.toContain('waiting for pid');
    });

    it('says again who it waits for every five minutes while the holder keeps the build lock', async () => {
      // ARRANGE
      const elevenMinutesMilliseconds = 660_000;
      const { printed, run, seedHolder, releaseAfter } = setup(
        { isAlive: alive, starts: started },
        { waitLimitMilliseconds: 1_200_000 },
      );
      seedHolder();
      releaseAfter(elevenMinutesMilliseconds);
      // ACT
      const passed = await run(plan([bin]));
      // ASSERT
      expect(passed).toBe(true);
      expect(printed.filter((line) => line === WAITING)).toHaveLength(3);
    });
  });
});

describe('failure cases', () => {
  describe('build lock', () => {
    it('releases the build lock when a step of its phase fails', async () => {
      // ARRANGE
      let runs = 0;
      const respond: NonNullable<MemorySeed['respond']> = (request, files) => {
        runs += 1;
        return runs === 1 ? { ...ok, code: 1 } : writesBinary(request, files);
      };
      const { printed, run, runAsAnotherProcess } = setup({ respond, isAlive: alive });
      const failed = await run(plan([bin]));
      // ACT
      const passed = await runAsAnotherProcess(plan([bin]));
      // ASSERT
      expect(failed).toBe(false);
      expect(passed).toBe(true);
      expect(printed.join('')).not.toContain('waiting for pid');
    });

    it('runs the phase without the build lock when the lock folder cannot be made, and says so', async () => {
      // ARRANGE
      const wrapFs = (fs: Fs): Fs => ({
        ...fs,
        makeDirectory: (path, exclusive) => {
          if (path.includes('verify-locks')) throw systemError('EACCES');
          return fs.makeDirectory(path, exclusive);
        },
      });
      const { ports, printed, run } = setup({}, { wrapFs });
      // ACT
      const passed = await run(plan([bin]));
      // ASSERT
      expect(passed).toBe(true);
      expect(printed).toContain(unavailable('EACCES'));
      expect(ports.ran().map((request) => request.command)).toEqual(['bin']);
    });

    it('keeps the build lock and passes when old generation folders cannot be removed, and says so', async () => {
      // ARRANGE
      const wrapFs = (fs: Fs): Fs => ({
        ...fs,
        remove: (path) => {
          if (path.includes('verify-locks')) throw systemError('EBUSY');
          fs.remove(path);
        },
      });
      const { ports, printed, run, seedHolder, holderFile } = setup({}, { wrapFs });
      seedHolder();
      ports.fs.rename(holderFile(root), join(holderFile(root), '..', 'released') as AbsolutePath);
      // ACT
      const passed = await run(plan([bin]));
      // ASSERT
      expect(passed).toBe(true);
      expect(printed).toContain(unclean('EBUSY'));
      expect(printed.join('')).not.toContain('unavailable');
    });

    it('passes, says so and does not wait for itself in a later phase when releasing the build lock fails', async () => {
      // ARRANGE
      let failures = 0;
      const wrapFs = (fs: Fs): Fs => ({
        ...fs,
        rename: (from, to) => {
          if (!to.endsWith('released') || failures > 0) return fs.rename(from, to);
          failures += 1;
          throw systemError('EPERM');
        },
      });
      const { ports, printed, run } = setup({}, { wrapFs });
      // ACT
      const passed = await run(plan([bin], [bin]));
      // ASSERT
      expect(passed).toBe(true);
      expect(printed).toContain(unreleased('EPERM'));
      expect(printed.join('')).not.toContain('waiting for pid');
      expect(ports.ran().map((request) => request.command)).toEqual(['bin', 'bin']);
    });
  });
});

describe('edge cases', () => {
  describe('build lock', () => {
    it('takes the build lock over from a holder whose process is gone', async () => {
      // ARRANGE
      const { ports, printed, run, seedHolder } = setup();
      seedHolder();
      // ACT
      const passed = await run(plan([bin]));
      // ASSERT
      expect(passed).toBe(true);
      expect(printed).toContain(TAKEOVER);
      expect(printed).not.toContain(WAITING);
      expect(ports.ran().map((request) => request.command)).toEqual(['bin']);
    });

    it('takes the build lock over when the holder pid now belongs to a process that started later', async () => {
      // ARRANGE
      const { printed, run, seedHolder } = setup({
        isAlive: alive,
        starts: { [HOLDER_PID]: 'Tue Dec 15 10:00:00 2026' },
      });
      seedHolder();
      // ACT
      const passed = await run(plan([bin]));
      // ASSERT
      expect(passed).toBe(true);
      expect(printed).toContain(TAKEOVER);
    });

    it('does not wait for a run that holds the build lock of another folder', async () => {
      // ARRANGE
      const { printed, run, seedHolder } = setup({ isAlive: alive, starts: started });
      seedHolder('/other' as AbsolutePath);
      // ACT
      const passed = await run(plan([bin]));
      // ASSERT
      expect(passed).toBe(true);
      expect(printed.join('')).not.toContain('waiting for pid');
    });

    it('waits for a run that claimed a later generation while its own claim stalled', async () => {
      // ARRANGE
      const releaseAfterMilliseconds = 1_500;
      let stalled = false;
      const setupResult = setup(
        { isAlive: alive, starts: started },
        {
          wrapFs: (fs: Fs): Fs => ({
            ...fs,
            write: (path, text, mode) => {
              if (!stalled && path.includes('staging.')) {
                stalled = true;
                setupResult.seedHolder(root, 3);
                setupResult.releaseAfter(releaseAfterMilliseconds, 3);
              }
              fs.write(path, text, mode);
            },
          }),
        },
      );
      const { ports, printed, run, seedHolder, holderFile } = setupResult;
      seedHolder();
      ports.fs.rename(holderFile(root), join(holderFile(root), '..', 'released') as AbsolutePath);
      const startedAt = ports.clock.now();
      // ACT
      const passed = await run(plan([bin]));
      // ASSERT
      expect(passed).toBe(true);
      expect(printed.filter((line) => line === WAITING)).toHaveLength(1);
      expect(ports.clock.now() - startedAt).toBeGreaterThanOrEqual(releaseAfterMilliseconds);
    });

    it('backs off between claims that lose instead of retrying at once', async () => {
      // ARRANGE
      const losingMilliseconds = 1_500;
      const spinLimitCount = 50;
      let claims = 0;
      const setupResult = setup(
        {},
        {
          wrapFs: (fs: Fs): Fs => ({
            ...fs,
            rename: (from, to) => {
              if (!from.includes('staging.')) return fs.rename(from, to);
              claims += 1;
              if (claims > spinLimitCount) throw new Error('retried a lost claim without waiting');
              return setupResult.ports.clock.now() - startedAt < losingMilliseconds ? 'exists' : fs.rename(from, to);
            },
          }),
        },
      );
      const startedAt = setupResult.ports.clock.now();
      // ACT
      const passed = await setupResult.run(plan([bin]));
      // ASSERT
      expect(passed).toBe(true);
      expect(claims).toBeLessThanOrEqual(5);
      expect(setupResult.printed.join('')).not.toContain('unavailable');
    });
  });
});
