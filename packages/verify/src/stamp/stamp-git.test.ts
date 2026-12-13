import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { nodePorts } from '@hancrafted/host';
import type { AbsolutePath, Io, Lease, LeaseId, SlotPool } from '@hancrafted/kernel';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createVerifyCommand } from '../index.ts';

const real = nodePorts();
const state = realpathSync(mkdtempSync(path.join(tmpdir(), 'harness-stamp-state-'))) as AbsolutePath;
const ports = {
  ...real,
  proc: { ...real.proc, which: () => undefined },
  machine: { ...real.machine, stateDirectory: state },
};
const IDENTITY = ['-c', 'user.name=harness-test', '-c', 'user.email=harness-test@example.com'];
const NOBODY = '0'.repeat(40);
let root: string;
let main: AbsolutePath;

const pool: SlotPool = {
  acquire: async () =>
    ({ id: 'l' as LeaseId, cpu: 1, timeoutScale: 1, environment: {}, release: () => undefined }) satisfies Lease,
  snapshot: () => ({ bounded: false, capacity: 1, holders: [], waiting: [] }),
};

async function git(cwd: string, ...args: string[]): Promise<string> {
  const environment = ports.machine.baseEnvironment();
  const request = { command: 'git', args: [...IDENTITY, ...args], cwd: cwd as AbsolutePath, environment } as const;
  return (await ports.proc.run({ ...request, output: 'capture' })).stdout.trim();
}

function seedCheckout(directory: string): void {
  mkdirSync(path.join(directory, 'node_modules'), { recursive: true });
  writeFileSync(path.join(directory, 'package.json'), '{}\n');
  writeFileSync(path.join(directory, 'harness.config.json'), '{}\n');
}

async function verifyPush(cwd: string, argv: string[], stdin = ''): Promise<{ code: number; out: string }> {
  const printed: string[] = [];
  const io: Io = { out: (text) => printed.push(text), err: (text) => printed.push(text), readStdin: async () => stdin };
  const code = await createVerifyCommand({ ...ports, slots: pool }).run(argv, io, cwd as AbsolutePath);
  return { code, out: printed.join('') };
}

const hookInput = (commit: string): string => `refs/heads/main ${commit} refs/heads/main ${NOBODY}\n`;

beforeEach(async () => {
  root = realpathSync(mkdtempSync(path.join(tmpdir(), 'harness-stamp-')));
  main = path.join(root, 'main') as AbsolutePath;
  mkdirSync(main);
  await git(main, 'init', '--quiet', '--initial-branch=main');
  seedCheckout(main);
  await git(main, 'add', '.');
  await git(main, 'commit', '--quiet', '-m', 'first');
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

afterAll(() => {
  rmSync(state, { recursive: true, force: true });
});

describe('success cases', () => {
  describe('verify push in a real repository', () => {
    it('stamps the commit it passed, and the hook then skips the plan for that commit', async () => {
      // ARRANGE
      const commit = await git(main, 'rev-parse', 'HEAD');
      const manual = await verifyPush(main, ['push']);
      // ACT
      const hook = await verifyPush(main, ['push', '--from-hook'], hookInput(commit));
      // ASSERT
      expect(manual.code).toBe(0);
      expect(manual.out).toContain(`pass stamp written for ${commit.slice(0, 12)}`);
      expect(hook).toEqual({
        code: 0,
        out: `✔ verify:push: skipped, ${commit.slice(0, 12)} already passed with this config and lockfile\n`,
      });
    });

    it('keeps the stamp of a linked worktree apart from the stamp of the main checkout', async () => {
      // ARRANGE
      const linked = path.join(root, 'linked');
      await git(main, 'worktree', 'add', '--quiet', '-b', 'other', linked);
      mkdirSync(path.join(linked, 'node_modules'));
      const commit = await git(main, 'rev-parse', 'HEAD');
      // ACT
      await verifyPush(linked, ['push']);
      const fromMain = await verifyPush(main, ['push', '--from-hook'], hookInput(commit));
      const fromLinked = await verifyPush(linked, ['push', '--from-hook'], hookInput(commit));
      // ASSERT
      expect(fromLinked.out).toContain(`verify:push: skipped, ${commit.slice(0, 12)}`);
      expect(fromMain.out).not.toContain('verify:push: skipped');
    });
  });
});

describe('failure cases', () => {
  describe('verify push in a real repository', () => {
    it('runs the plan in the hook once a new commit exists, even with the same config', async () => {
      // ARRANGE
      await verifyPush(main, ['push']);
      writeFileSync(path.join(main, 'notes.txt'), 'more\n');
      await git(main, 'add', '.');
      await git(main, 'commit', '--quiet', '-m', 'second');
      const second = await git(main, 'rev-parse', 'HEAD');
      // ACT
      const hook = await verifyPush(main, ['push', '--from-hook'], hookInput(second));
      // ASSERT
      expect(hook.out).toContain('✔ preflight');
      expect(hook.out).not.toContain('skipped, ');
    });

    it('skips the stamped commit though the working tree config changed since, as the hook verifies the commit', async () => {
      // ARRANGE
      const commit = await git(main, 'rev-parse', 'HEAD');
      await verifyPush(main, ['push']);
      writeFileSync(path.join(main, 'harness.config.json'), '{"baseBranch":"trunk"}\n');
      // ACT
      const hook = await verifyPush(main, ['push', '--from-hook'], hookInput(commit));
      // ASSERT
      expect(hook.code).toBe(0);
      expect(hook.out).toContain(`skipped, ${commit.slice(0, 12)}`);
    });
  });
});

describe('edge cases', () => {
  describe('verify push in a real repository', () => {
    it('writes no stamp for a run with an untracked file in the tree', async () => {
      // ARRANGE
      writeFileSync(path.join(main, 'scratch.txt'), 'untracked\n');
      const commit = await git(main, 'rev-parse', 'HEAD');
      // ACT
      const manual = await verifyPush(main, ['push']);
      const hook = await verifyPush(main, ['push', '--from-hook'], hookInput(commit));
      // ASSERT
      expect(manual.out).toContain('no pass stamp written: the working tree has uncommitted changes');
      expect(hook.out).not.toContain('skipped, ');
    });

    it.each([
      ['skip-worktree', '--skip-worktree'],
      ['assume-unchanged', '--assume-unchanged'],
    ])('writes no stamp for an edit that the %s bit hides from git status', async (_bit, flag) => {
      // ARRANGE
      await git(main, 'update-index', flag, 'package.json');
      writeFileSync(path.join(main, 'package.json'), '{"edited":true}\n');
      // ACT
      const manual = await verifyPush(main, ['push']);
      // ASSERT
      expect(manual.out).toContain('no pass stamp written: the working tree has uncommitted changes');
    });

    it('writes no stamp for an untracked file that status.showUntrackedFiles=no hides from git status', async () => {
      // ARRANGE
      await git(main, 'config', 'status.showUntrackedFiles', 'no');
      writeFileSync(path.join(main, 'scratch.txt'), 'untracked\n');
      // ACT
      const manual = await verifyPush(main, ['push']);
      // ASSERT
      expect(manual.out).toContain('no pass stamp written: the working tree has uncommitted changes');
    });
  });
});
