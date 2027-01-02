import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { nodePorts } from '@hancrafted/host';
import { placeAt } from '@hancrafted/host/testing';
import type { AbsolutePath, Io, Outcome } from '@hancrafted/kernel';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';

import { createVerifyCommand } from '../index.ts';
import { gitRunner, pushLine } from '../testing/git-repository.impure.ts';
import { grantingPool } from '../testing/granting-pool.impure.ts';
import { CONFIG_FILE, settingsReader, settingsText } from '../testing/project-settings.testing.ts';

const real = nodePorts();
const state = realpathSync(mkdtempSync(path.join(tmpdir(), 'harness-stamp-state-'))) as AbsolutePath;
const ports = {
  ...real,
  proc: { ...real.proc, which: () => undefined },
  machine: { ...real.machine, stateDirectory: state },
};
let root: string;
let main: AbsolutePath;

const pool = grantingPool();
const git = gitRunner(ports);

function seedCheckout(directory: string): void {
  mkdirSync(path.join(directory, 'node_modules'), { recursive: true });
  writeFileSync(path.join(directory, 'package.json'), '{}\n');
  writeFileSync(path.join(directory, CONFIG_FILE), '{}\n');
}

async function verifyPush(cwd: string, argv: string[], stdin = ''): Promise<{ code: Outcome; out: string }> {
  const printed: string[] = [];
  const io: Io = { out: (text) => printed.push(text), err: (text) => printed.push(text), readStdin: async () => stdin };
  const readSettings = settingsReader(ports.fs, () => cwd as AbsolutePath);
  const command = createVerifyCommand({ ...ports, slots: pool }, { readSettings });
  const code = await command.run(argv, io, placeAt(cwd as AbsolutePath));
  return { code, out: printed.join('') };
}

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
      const hook = await verifyPush(main, ['push', '--from-hook'], pushLine(commit));
      // ASSERT
      expect(manual.code).toBe('succeeded');
      expect(manual.out).toContain(`pass stamp written for ${commit.slice(0, 12)}`);
      expect(hook).toEqual({
        code: 'succeeded',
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
      const fromMain = await verifyPush(main, ['push', '--from-hook'], pushLine(commit));
      const fromLinked = await verifyPush(linked, ['push', '--from-hook'], pushLine(commit));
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
      const hook = await verifyPush(main, ['push', '--from-hook'], pushLine(second));
      // ASSERT
      expect(hook.out).toContain('✔ preflight');
      expect(hook.out).not.toContain('skipped, ');
    });

    it('skips the stamped commit though the working tree config changed since, as the hook verifies the commit', async () => {
      // ARRANGE
      const commit = await git(main, 'rev-parse', 'HEAD');
      await verifyPush(main, ['push']);
      writeFileSync(path.join(main, CONFIG_FILE), settingsText({ baseBranch: 'trunk' }));
      // ACT
      const hook = await verifyPush(main, ['push', '--from-hook'], pushLine(commit));
      // ASSERT
      expect(hook.code).toBe('succeeded');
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
      const hook = await verifyPush(main, ['push', '--from-hook'], pushLine(commit));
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

    it('writes no stamp when an ignored lockfile that the commit does not hold shaped the run', async () => {
      // ARRANGE
      writeFileSync(path.join(main, '.gitignore'), 'package-lock.json\n');
      await git(main, 'add', '.gitignore');
      await git(main, 'commit', '--quiet', '-m', 'ignore the lockfile');
      writeFileSync(path.join(main, 'package-lock.json'), '{"lockfileVersion":3}\n');
      const commit = await git(main, 'rev-parse', 'HEAD');
      // ACT
      const manual = await verifyPush(main, ['push']);
      const hook = await verifyPush(main, ['push', '--from-hook'], pushLine(commit));
      // ASSERT
      expect(manual.code).toBe('succeeded');
      expect(manual.out).toContain('no pass stamp written: package-lock.json differs between');
      expect(hook.out).not.toContain('skipped, ');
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
