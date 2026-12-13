import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { nodePorts } from '@hancrafted/host';
import type { AbsolutePath } from '@hancrafted/kernel';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { detectBaseBranch, gitCommonDir, readChanges } from './git-facts.impure.ts';

const ports = nodePorts();
const IDENTITY = ['-c', 'user.name=harness-test', '-c', 'user.email=harness-test@example.com'];
let dir: AbsolutePath;

async function git(...args: string[]): Promise<string> {
  const environment = ports.machine.baseEnvironment();
  const request = { command: 'git', args: [...IDENTITY, ...args], cwd: dir, environment, output: 'capture' } as const;
  return (await ports.proc.run(request)).stdout.trim();
}

async function commit(file: string, message: string): Promise<void> {
  mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
  writeFileSync(path.join(dir, file), `${message}\n`);
  await git('add', file);
  await git('commit', '--quiet', '-m', message);
}

const changesFor = (
  name: 'commit' | 'push' | 'static' | 'unit' | 'build' | 'verify',
  baseBranch = 'main',
  pushStdin = '',
) => readChanges(ports, { name, cwd: dir, baseBranch, pushStdin });

beforeEach(async () => {
  dir = mkdtempSync(path.join(tmpdir(), 'harness-git-')) as AbsolutePath;
  await git('init', '--quiet', '--initial-branch=main');
  await commit('README.md', 'first');
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

describe('success cases', () => {
  describe('readChanges', () => {
    it('commit: the staged paths only', async () => {
      // ARRANGE
      writeFileSync(path.join(dir, 'staged.md'), 'x\n');
      writeFileSync(path.join(dir, 'unstaged.ts'), 'x\n');
      await git('add', 'staged.md');
      // ACT
      const actual = await changesFor('commit');
      // ASSERT
      expect(actual).toEqual({ paths: ['staged.md'] });
    });

    it('verify and quick: no change set', async () => {
      // ARRANGE
      // ACT
      const actual = await changesFor('verify');
      // ASSERT
      expect(actual).toEqual({});
    });
  });
});

describe('edge cases', () => {
  describe('readChanges', () => {
    it('push: the paths changed since the merge-base with the default branch, and the pushed refs', async () => {
      // ARRANGE
      const base = await git('rev-parse', 'HEAD');
      await git('checkout', '--quiet', '-b', 'feature');
      await commit('src/a.ts', 'second');
      await commit('docs/b.md', 'third');
      // ACT
      const changes = await changesFor('push', 'main', 'refs/heads/feature abc refs/heads/feature 000\n');
      // ASSERT
      expect(changes).toEqual({
        mergeBase: base,
        paths: ['docs/b.md', 'src/a.ts'],
        pushedRefs: ['refs/heads/feature'],
      });
    });

    it('static, unit and build: the paths changed since the merge-base with the default branch', async () => {
      // ARRANGE
      const mergeBase = await git('rev-parse', 'HEAD');
      await git('checkout', '--quiet', '-b', 'feature');
      await commit('docs/b.md', 'second');
      const expected = { mergeBase, paths: ['docs/b.md'] };
      // ACT
      const actual = await Promise.all((['static', 'unit', 'build'] as const).map((name) => changesFor(name)));
      // ASSERT
      expect(actual).toEqual([expected, expected, expected]);
    });

    it('static on the default branch itself: no changed paths, so the full run', async () => {
      // ARRANGE
      const mergeBase = await git('rev-parse', 'HEAD');
      // ACT
      const changes = await changesFor('static');
      // ASSERT
      expect(changes).toEqual({ mergeBase, paths: [] });
    });
  });

  describe('git facts', () => {
    it('reads the common directory and the default branch', async () => {
      // ARRANGE
      // ACT
      const common = await gitCommonDir(ports, dir);
      // ASSERT
      expect(path.basename(common ?? '')).toBe('.git');
      expect(await detectBaseBranch(ports, dir)).toBe('main');
    });
  });
});

describe('failure cases', () => {
  describe('readChanges', () => {
    it('push: no merge-base when the default branch is unknown', async () => {
      // ARRANGE
      // ACT
      const changes = await changesFor('push', 'nope');
      // ASSERT
      expect(changes).toMatchObject({ mergeBase: null, paths: [] });
    });

    it('commit: reports git failing outside a repository instead of returning no paths', async () => {
      // ARRANGE
      rmSync(path.join(dir, '.git'), { recursive: true });
      // ACT
      const actual = changesFor('commit');
      // ASSERT
      await expect(actual).rejects.toThrow(/git diff --cached --name-only failed/);
    });
  });
});
