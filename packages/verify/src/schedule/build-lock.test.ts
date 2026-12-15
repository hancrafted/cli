import { join } from 'node:path';
import { memoryPorts, type MemorySeed } from '@hancrafted/host/testing';
import type { AbsolutePath, Io, Lease, LeaseId, SlotPool } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';
import type { Plan, Step } from '../plan/plan.types.ts';
import { buildLockFolder } from './build-lock.impure.ts';
import { runPlan } from './run-plan.impure.ts';

const root = '/project' as AbsolutePath;
const OWN_PID = 1_000;
const HOLDER_PID = 4_242;
const HOLDER_START = 'Mon Dec 14 09:00:00 2026';
const HOLDER = JSON.stringify({ pid: HOLDER_PID, startUtc: HOLDER_START, label: 'verify:all', steps: ['build-bin'] });
const WAITING = `○ verify:build: waiting for pid ${HOLDER_PID} (verify:all build-bin) to finish writing build outputs in /project\n`;
const TAKEOVER = `⚠ verify:build: pid ${HOLDER_PID} (verify:all build-bin) held the build lock of /project and is gone; taking it over\n`;
const LOCK_WAIT_LIMIT_MILLISECONDS = 60_000;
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
  phases,
});

function setup(seed: MemorySeed = {}) {
  const ports = memoryPorts({
    cores: 4,
    pid: OWN_PID,
    files: { '/project/package.json': '{"scripts":{}}' },
    directories: ['/other'],
    respond: writesBinary,
    ...seed,
  });
  ports.clock.repeat(LOCK_WAIT_LIMIT_MILLISECONDS, () => {
    throw new Error('waited a whole virtual minute for the build lock');
  });
  const printed: string[] = [];
  const io: Io = { out: (text) => printed.push(text), err: (text) => printed.push(text), readStdin: async () => '' };
  const context = {
    pool,
    ports,
    root,
    checkout: root,
    owner: { repo: root, worktree: root },
    testBudgetMilliseconds: 3_000,
  };
  const run = (phases: Plan) => runPlan(phases, context, io);
  const holderFile = (where: AbsolutePath) => join(buildLockFolder(ports, where), '1', 'holder.json') as AbsolutePath;
  const seedHolder = (where: AbsolutePath = root) => {
    ports.fs.makeDirectory(join(buildLockFolder(ports, where), '1') as AbsolutePath, false);
    ports.fs.write(holderFile(where), HOLDER);
  };
  return { ports, printed, run, seedHolder, holderFile };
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
      const { printed, run } = setup();
      await run(plan([bin]));
      // ACT
      const passed = await run(plan([bin]));
      // ASSERT
      expect(passed).toBe(true);
      expect(printed.join('')).not.toContain('waiting for pid');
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
      const { printed, run } = setup({ respond });
      const failed = await run(plan([bin]));
      // ACT
      const passed = await run(plan([bin]));
      // ASSERT
      expect(failed).toBe(false);
      expect(passed).toBe(true);
      expect(printed.join('')).not.toContain('waiting for pid');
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
  });
});
