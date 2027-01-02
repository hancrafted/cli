import { memoryPorts, type MemorySeed } from '@hancrafted/host/testing';
import type { AbsolutePath, Io, LeaseId, LeaseOwner, SlotPool, SlotRequest } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';

import { grantingPool } from '../testing/granting-pool.impure.ts';
import { CONFIG_FILE, settingsReader } from '../testing/project-settings.testing.ts';
import { runMutation } from './mutation.impure.ts';

const cwd = '/project' as AbsolutePath;
const FALLOW = '/project/node_modules/.bin/fallow';

const pool = grantingPool();

function setup(seed: MemorySeed = {}, fallowCode = 0, slots: SlotPool = pool) {
  const respond: MemorySeed['respond'] = (request) => {
    const git = request.command === 'git';
    const common = request.args.includes('--git-common-dir');
    const code = git ? (common ? 0 : 1) : fallowCode;
    return { code, stdout: common ? '/project/.git\n' : '', stderr: '', milliseconds: 0 };
  };
  const ports = memoryPorts({
    files: { [FALLOW]: '#!/bin/sh', [`/project/${CONFIG_FILE}`]: '{}' },
    respond,
    ...seed,
  });
  const out: string[] = [];
  const err: string[] = [];
  const io: Io = { out: (text) => out.push(text), err: (text) => err.push(text), readStdin: async () => '' };
  const run = (gate: boolean) =>
    runMutation(gate, { ports, pool: slots, cwd, io, readSettings: settingsReader(ports.fs, () => cwd) });
  return { ports, out, err, run };
}

describe('success cases', () => {
  describe('runMutation', () => {
    it('asks for its slots with the test step sizes it is given', async () => {
      // ARRANGE
      const asked: SlotRequest[] = [];
      const recording: SlotPool = {
        ...pool,
        acquire: (request, owner) => {
          asked.push(request);
          return pool.acquire(request, owner);
        },
      };
      const { ports } = setup({ cores: 16 });
      const io: Io = { out: () => undefined, err: () => undefined, readStdin: async () => '' };
      const stepSizes = { maxToolSlots: 2, minTestSlots: 3, maxTestSlots: 4 };
      // ACT
      await runMutation(true, {
        ports,
        pool: recording,
        cwd,
        io,
        stepSizes: () => stepSizes,
        readSettings: settingsReader(ports.fs, () => cwd),
      });
      // ASSERT
      expect(asked).toEqual([{ kind: 'cpu', minimum: 3, maximum: 4, priority: 'other' }]);
    });

    it('says with both numbers that the pool lowered its minimum', async () => {
      // ARRANGE
      const lowering: SlotPool = {
        ...pool,
        acquire: async (...wanted) => ({
          ...(await pool.acquire(...wanted)),
          loweredMinimum: { asked: 3, available: 2 },
        }),
      };
      const { out, run } = setup({}, 0, lowering);
      // ACT
      await run(true);
      // ASSERT
      expect(out).toContain(
        '! mutation asks for at least 3 slots and runs with 2, because the pool has no more for it\n',
      );
    });

    it('runs the fallow in node_modules/.bin with its cache under the git common directory, streaming its output', async () => {
      // ARRANGE
      const { ports, run } = setup();
      // ACT
      const code = await run(true);
      // ASSERT
      const fallow = ports.ran().find((request) => request.command === FALLOW);
      expect(code).toBe('succeeded');
      expect(fallow?.args.slice(0, 2)).toEqual(['mutation', '--all']);
      expect(fallow?.output).toBe('inherit');
      expect(fallow?.environment.FALLOW_CACHE_DIR).toBe('/project/.git/harness-cache/fallow');
      expect(ports.fs.kindOf('/project/.git/harness-cache/fallow' as AbsolutePath, false)).toBe('directory');
    });

    it('hands fallow the environment its lease says children inherit', async () => {
      // ARRANGE
      const inheriting: SlotPool = {
        ...pool,
        acquire: async () => ({
          id: 'l' as LeaseId,
          cpu: 2,
          timeoutScale: 1,
          environment: { HANCRAFTED_LEASE: 'l:2' },
          release: () => undefined,
        }),
      };
      const { ports, run } = setup({}, 0, inheriting);
      // ACT
      await run(true);
      // ASSERT
      const fallow = ports.ran().find((request) => request.command === FALLOW);
      expect(fallow?.environment.HANCRAFTED_LEASE).toBe('l:2');
    });

    it('asks the pool for a test-sized lease at other priority, owned by the git common directory', async () => {
      // ARRANGE
      const asked: { request: SlotRequest; owner: LeaseOwner }[] = [];
      const recording: SlotPool = {
        ...pool,
        acquire: async (request, owner) => {
          asked.push({ request, owner });
          return pool.acquire(request, owner);
        },
      };
      const { run } = setup({ cores: 8 }, 0, recording);
      // ACT
      await run(true);
      // ASSERT
      expect(asked).toEqual([
        {
          request: { kind: 'cpu', minimum: 2, maximum: 7, priority: 'other' },
          owner: { repo: '/project/.git', worktree: cwd, label: 'mutation' },
        },
      ]);
    });

    it('limits the advisory run to the changes since the merge-base with the default branch', async () => {
      // ARRANGE
      const respond: MemorySeed['respond'] = (request) => {
        const git = request.command === 'git';
        const stdout = request.args.includes('--git-common-dir') ? '/project/.git\n' : '';
        return {
          code: 0,
          stdout: git && request.args[0] === 'merge-base' ? 'abc1234\n' : stdout,
          stderr: '',
          milliseconds: 0,
        };
      };
      const { ports, run } = setup({ respond });
      // ACT
      await run(false);
      // ASSERT
      const fallow = ports.ran().find((request) => request.command === FALLOW);
      expect(fallow?.args.slice(0, 3)).toEqual(['mutation', '--base', 'abc1234']);
    });

    it('never blocks in advisory mode, whatever fallow answers', async () => {
      // ARRANGE
      const { out, run } = setup({}, 2);
      // ACT
      const code = await run(false);
      // ASSERT
      expect(code).toBe('succeeded');
      expect(out.at(-1)).toContain('mutation (advisory): fallow failed with exit code 2');
    });
  });
});

describe('failure cases', () => {
  describe('runMutation', () => {
    it('fails the gate when the score is below the threshold', async () => {
      // ARRANGE
      const { out, run } = setup({}, 1);
      // ACT
      const code = await run(true);
      // ASSERT
      expect(code).toBe('answeredNo');
      expect(out.at(-1)).toContain('the score is below 60%');
    });

    it('says fallow is missing instead of spawning the running binary: advisory passes, gate fails', async () => {
      // ARRANGE
      const { ports, err, run } = setup({ files: { [`/project/${CONFIG_FILE}`]: '{}' } });
      // ACT
      const codes = [await run(false), await run(true)];
      // ASSERT
      expect(codes).toEqual(['succeeded', 'environmentFailed']);
      expect(err[0]).toBe('✖ mutation (advisory): not run: fallow is not installed: run npm install\n');
      expect(ports.ran().some((request) => request.command !== 'git')).toBe(false);
    });

    it('ends the gate as environmentFailed for an error that it does not expect', async () => {
      // ARRANGE
      const broken: SlotPool = { ...pool, acquire: () => Promise.reject(new Error('ENOSPC: no space left')) };
      const { err, run } = setup({}, 0, broken);
      // ACT
      const outcome = await run(true);
      // ASSERT
      expect(outcome).toBe('environmentFailed');
      expect(err).toEqual(['✖ mutation gate: ENOSPC: no space left\n']);
    });
  });
});

describe('edge cases', () => {
  describe('runMutation', () => {
    it('ends the gate as invalidCall for a broken config', async () => {
      // ARRANGE
      const { run } = setup({ files: { [FALLOW]: '#!/bin/sh', [`/project/${CONFIG_FILE}`]: '{' } });
      // ACT
      const outcome = await run(true);
      // ASSERT
      expect(outcome).toBe('invalidCall');
    });

    it('skips the cache folder under CI', async () => {
      // ARRANGE
      const { ports, run } = setup({ variables: { CI: '1' } });
      // ACT
      await run(true);
      // ASSERT
      const fallow = ports.ran().find((request) => request.command === FALLOW);
      expect(fallow?.environment.FALLOW_CACHE_DIR).toBeUndefined();
    });

    it('passes the runner config to fallow only when the repository has one', async () => {
      // ARRANGE
      const files = { [FALLOW]: '#!/bin/sh', '/project/vitest.mutation.config.ts': '' };
      const { ports, run } = setup({ files });
      // ACT
      await run(true);
      // ASSERT
      const fallow = ports.ran().find((request) => request.command === FALLOW);
      expect(fallow?.args).toContain('--runner-config');
    });
  });
});
