import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { nodePorts } from '@hancrafted/host';
import { placeAt } from '@hancrafted/host/testing';
import type { AbsolutePath, Io, Outcome } from '@hancrafted/kernel';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { createVerifyCommand } from '../index.ts';
import { gitRunner } from '../testing/git-repository.impure.ts';
import { grantingPool } from '../testing/granting-pool.impure.ts';
import { CONFIG_FILE, settingsReader, settingsText } from '../testing/project-settings.testing.ts';

let root: string;
let main: AbsolutePath;
let state: AbsolutePath;

const testPorts = () => {
  const real = nodePorts();
  return {
    ...real,
    proc: { ...real.proc, which: () => undefined },
    machine: { ...real.machine, stateDirectory: state },
  };
};
const git = (...args: string[]): Promise<string> => gitRunner(testPorts())(main, ...args);
const write = (file: string, text: string): void => writeFileSync(path.join(main, file), text);

async function verifyCommit(argv: string[]): Promise<{ code: Outcome; out: string }> {
  const printed: string[] = [];
  const io: Io = { out: (text) => printed.push(text), err: (text) => printed.push(text), readStdin: async () => '' };
  const readSettings = settingsReader(testPorts().fs, () => main);
  const command = createVerifyCommand({ ...testPorts(), slots: grantingPool() }, { readSettings });
  const code = await command.run(argv, io, placeAt(main));
  return { code, out: printed.join('') };
}

beforeEach(async () => {
  root = realpathSync(mkdtempSync(path.join(tmpdir(), 'harness-commit-')));
  main = path.join(root, 'main') as AbsolutePath;
  state = path.join(root, 'state') as AbsolutePath;
  mkdirSync(path.join(main, 'node_modules'), { recursive: true });
  await git('init', '--quiet', '--initial-branch=main');
  write('package.json', '{}\n');
  write(CONFIG_FILE, '{}\n');
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

describe('success cases', () => {
  describe('verify commit from the pre-commit hook', () => {
    it('runs the lint-staged step in the checkout with no preflight, then one preflight in the worktree of the staged tree', async () => {
      // ARRANGE
      await git('add', '.');
      await git('commit', '--quiet', '-m', 'first');
      write('notes.txt', 'staged\n');
      await git('add', 'notes.txt');
      // ACT
      const hook = await verifyCommit(['commit', '--from-hook']);
      // ASSERT
      expect(hook.code).toBe('succeeded');
      expect(hook.out).toContain('✔ verify:commit before the snapshot: PASS');
      expect(hook.out).toContain('runs in a temporary worktree of the staged tree');
      expect(hook.out.split('✔ preflight').length - 1).toBe(1);
    });

    it.each([
      ['quick', 'notes.txt'],
      ['push', 'docs/guide.md'],
      ['all', 'docs/guide.md'],
    ] as const)('runs the plan %s on the staged tree when verify.gitHooks names it', async (plan, file) => {
      // ARRANGE
      const gitHooks = { 'pre-commit': plan, 'pre-push': 'push' as const };
      write(CONFIG_FILE, settingsText({ gitHooks, documentFiles: ['docs/**'] }));
      await git('add', '.');
      await git('commit', '--quiet', '-m', 'first');
      mkdirSync(path.join(main, 'docs'));
      write(file, 'staged\n');
      await git('add', file);
      // ACT
      const hook = await verifyCommit(['commit', '--from-hook']);
      // ASSERT
      expect(hook.code).toBe('succeeded');
      expect(hook.out).toContain(`▶ verify:${plan}: runs in a temporary worktree of the staged tree`);
      expect(hook.out.includes('docs-only change')).toBe(plan === 'push');
    });

    it('verifies nothing when verify.gitHooks of the staged tree gives pre-commit no plan', async () => {
      // ARRANGE
      write(CONFIG_FILE, settingsText({ gitHooks: { 'pre-commit': false, 'pre-push': 'push' } }));
      await git('add', '.');
      // ACT
      const hook = await verifyCommit(['commit', '--from-hook']);
      // ASSERT
      const out = '✔ verify:commit: nothing to verify, verify.gitHooks gives pre-commit no plan\n';
      expect(hook).toEqual({ code: 'succeeded', out });
    });
  });
});

describe('failure cases', () => {
  describe('verify commit from the pre-commit hook', () => {
    it('refuses the commit, naming the file, when the staged lockfile differs from the checkout one', async () => {
      // ARRANGE
      write('package-lock.json', '{"v":1}\n');
      await git('add', '.');
      await git('commit', '--quiet', '-m', 'first');
      write('package-lock.json', '{"v":2}\n');
      await git('add', 'package-lock.json');
      write('package-lock.json', '{"v":1}\n');
      // ACT
      const hook = await verifyCommit(['commit', '--from-hook']);
      // ASSERT
      expect(hook.code).toBe('answeredNo');
      expect(hook.out).toContain('the staged package-lock.json differs from the one in this checkout');
      expect(hook.out).not.toContain('✔ preflight');
    });
  });
});

describe('edge cases', () => {
  describe('verify commit from the pre-commit hook', () => {
    it('finds the install lock of the checkout in the worktree, so an npm project passes preflight there', async () => {
      // ARRANGE
      const packages = { 'node_modules/dep': { version: '1.0.0' } };
      write('package-lock.json', `${JSON.stringify({ packages: { '': { name: 'fx' }, ...packages } })}\n`);
      write('node_modules/.package-lock.json', `${JSON.stringify({ packages })}\n`);
      write('.gitignore', 'node_modules/\n');
      await git('add', '.');
      // ACT
      const hook = await verifyCommit(['commit', '--from-hook']);
      // ASSERT
      expect(hook.out).not.toContain('node-modules-stale');
      expect(hook.code).toBe('succeeded');
    });

    it('verifies the first commit of a repository that has no HEAD yet', async () => {
      // ARRANGE
      await git('add', '.');
      // ACT
      const hook = await verifyCommit(['commit', '--from-hook']);
      // ASSERT
      expect(hook.code).toBe('succeeded');
      expect(hook.out).toContain('runs in a temporary worktree of the staged tree');
    });
  });
});
