import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { nodePorts } from '@hancrafted/host';
import type { AbsolutePath } from '@hancrafted/kernel';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type { PlanName } from '../plan/plan.types.ts';
import { gitRunner } from '../testing/git-repository.impure.ts';
import { detectBaseBranch, gitCommonDir, readChanges } from './git-facts.impure.ts';

const ports = nodePorts();
const run = gitRunner(ports);
let dir: AbsolutePath;

const git = (...args: string[]): Promise<string> => run(dir, ...args);

async function commit(file: string, message: string): Promise<void> {
  mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
  writeFileSync(path.join(dir, file), `${message}\n`);
  await git('add', file);
  await git('commit', '--quiet', '-m', message);
}

const changesFor = (name: PlanName, baseBranch = 'main') => readChanges(ports, { name, cwd: dir, baseBranch });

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
      expect(actual).toEqual({ kind: 'staged', paths: ['staged.md'] });
    });

    it('all, quick and nightly: no change set', async () => {
      // ARRANGE
      // ACT
      const actual = await Promise.all((['all', 'quick', 'nightly'] as const).map((name) => changesFor(name)));
      // ASSERT
      expect(actual).toEqual([{ kind: 'none' }, { kind: 'none' }, { kind: 'none' }]);
    });
  });
});

describe('edge cases', () => {
  describe('readChanges', () => {
    it('commit: run from a folder below the root, the staged paths inside it, relative to it', async () => {
      // ARRANGE
      mkdirSync(path.join(dir, 'app/src'), { recursive: true });
      writeFileSync(path.join(dir, 'app/src/inside.ts'), 'x\n');
      writeFileSync(path.join(dir, 'outside.ts'), 'x\n');
      await git('add', '-A');
      // ACT
      const actual = await readChanges(ports, {
        name: 'commit',
        cwd: path.join(dir, 'app') as AbsolutePath,
        baseBranch: 'main',
      });
      // ASSERT
      expect(actual).toEqual({ kind: 'staged', paths: ['src/inside.ts'] });
    });

    it('push: the paths changed since the merge-base with the default branch', async () => {
      // ARRANGE
      const base = await git('rev-parse', 'HEAD');
      await git('checkout', '--quiet', '-b', 'feature');
      await commit('src/a.ts', 'second');
      await commit('docs/b.md', 'third');
      // ACT
      const changes = await changesFor('push');
      // ASSERT
      expect(changes).toEqual({
        kind: 'sinceBase',
        mergeBase: base,
        paths: ['docs/b.md', 'src/a.ts'],
        pushedRefs: [],
      });
    });

    it('static, unit and build: the paths changed since the merge-base with the default branch', async () => {
      // ARRANGE
      const mergeBase = await git('rev-parse', 'HEAD');
      await git('checkout', '--quiet', '-b', 'feature');
      await commit('docs/b.md', 'second');
      const expected = { kind: 'sinceBase', mergeBase, paths: ['docs/b.md'], pushedRefs: [] };
      // ACT
      const actual = await Promise.all((['static', 'unit', 'build'] as const).map((name) => changesFor(name)));
      // ASSERT
      expect(actual).toEqual([expected, expected, expected]);
    });

    it('unit and commit: a source file moved to a docs path counts under both names, so it is never docs-only', async () => {
      // ARRANGE
      await commit('src/a.ts', 'second');
      await git('checkout', '--quiet', '-b', 'feature');
      mkdirSync(path.join(dir, 'docs'));
      await git('mv', 'src/a.ts', 'docs/a.md');
      const moved = ['docs/a.md', 'src/a.ts'];
      // ACT
      const staged = await changesFor('commit');
      await git('commit', '--quiet', '-m', 'move');
      const sinceBase = await changesFor('unit');
      // ASSERT
      expect(staged).toMatchObject({ paths: moved });
      expect(sinceBase).toMatchObject({ paths: moved });
    });

    it('static on the default branch itself: no changed paths, so the full run', async () => {
      // ARRANGE
      const mergeBase = await git('rev-parse', 'HEAD');
      // ACT
      const changes = await changesFor('static');
      // ASSERT
      expect(changes).toEqual({ kind: 'sinceBase', mergeBase, paths: [], pushedRefs: [] });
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
      await expect(actual).rejects.toThrow(/git diff --cached --name-only --no-renames --relative failed/);
    });
  });
});
