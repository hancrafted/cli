import { describe, expect, it } from 'vitest';
import {
  dependencyDrift,
  pushTargetOf,
  treeBlobs,
  workspacePath,
  worktreeName,
  worktreeOwner,
} from './push-target.pure.ts';

const HEAD = 'a'.repeat(40);
const OTHER = 'b'.repeat(40);
const NOBODY = '0'.repeat(40);
const line = (commit: string, ref: string): string => `${ref} ${commit} ${ref} ${NOBODY}\n`;

describe('success cases', () => {
  describe('pushTargetOf', () => {
    it('runs a push of the clean HEAD in the checkout', () => {
      // ARRANGE
      const stdin = line(HEAD, 'refs/heads/main') + line(HEAD, 'refs/heads/copy');
      // ACT
      const actual = pushTargetOf(stdin, { head: HEAD, clean: true });
      // ASSERT
      expect(actual).toEqual({
        kind: 'commits',
        commits: [{ commit: HEAD, refs: ['refs/heads/main', 'refs/heads/copy'], where: 'checkout' }],
      });
    });

    it('runs a commit that is not HEAD in a worktree, once per distinct commit', () => {
      // ARRANGE
      const stdin = line(HEAD, 'refs/heads/main') + line(OTHER, 'refs/heads/other');
      // ACT
      const actual = pushTargetOf(stdin, { head: HEAD, clean: true });
      // ASSERT
      expect(actual).toEqual({
        kind: 'commits',
        commits: [
          { commit: HEAD, refs: ['refs/heads/main'], where: 'checkout' },
          { commit: OTHER, refs: ['refs/heads/other'], where: 'worktree' },
        ],
      });
    });
  });

  describe('dependencyDrift', () => {
    it('names the lockfiles whose blobs differ', () => {
      // ARRANGE
      const committed = { 'package.json': 'p1', 'package-lock.json': 'l1' };
      const working = { 'package.json': 'p2', 'package-lock.json': 'l2' };
      // ACT
      const actual = [dependencyDrift(committed, committed), dependencyDrift(committed, working)];
      // ASSERT
      expect(actual).toEqual([[], ['package-lock.json']]);
    });
  });

  describe('treeBlobs', () => {
    it('reads the blob of each path git ls-tree lists', () => {
      // ARRANGE
      const lsTree = '100644 blob p1\tpackage.json\n100644 blob l1\tpackage-lock.json';
      // ACT
      const actual = treeBlobs(lsTree);
      // ASSERT
      expect(actual).toEqual({ 'package.json': 'p1', 'package-lock.json': 'l1' });
    });
  });
});

describe('failure cases', () => {
  describe('pushTargetOf', () => {
    it('runs a push of HEAD in a worktree when the tree holds uncommitted work', () => {
      // ARRANGE
      const stdin = line(HEAD, 'refs/heads/main');
      // ACT
      const actual = pushTargetOf(stdin, { head: HEAD, clean: false });
      // ASSERT
      expect(actual).toEqual({
        kind: 'commits',
        commits: [{ commit: HEAD, refs: ['refs/heads/main'], where: 'worktree' }],
      });
    });

    it('runs every pushed commit in a worktree when HEAD could not be read', () => {
      // ARRANGE
      const stdin = line(HEAD, 'refs/heads/main');
      // ACT
      const actual = pushTargetOf(stdin, { head: undefined, clean: true });
      // ASSERT
      expect(actual).toMatchObject({ commits: [{ where: 'worktree' }] });
    });
  });

  describe('dependencyDrift', () => {
    it('counts a lockfile only one side has as drift', () => {
      // ARRANGE
      const committed = { 'package.json': 'p1' };
      const working = { 'package.json': 'p1', 'package-lock.json': 'l1' };
      // ACT
      const actual = dependencyDrift(committed, working);
      // ASSERT
      expect(actual).toEqual(['package-lock.json']);
    });
  });
});

describe('edge cases', () => {
  describe('pushTargetOf', () => {
    it('falls back to the working tree for a stdin with no ref line', () => {
      // ARRANGE
      const stdins = ['', '\n', 'garbage\n'];
      // ACT
      const actual = stdins.map((stdin) => pushTargetOf(stdin, { head: HEAD, clean: true }));
      // ASSERT
      expect(actual).toEqual(stdins.map(() => ({ kind: 'working-tree' })));
    });

    it('verifies nothing for a push that only deletes refs', () => {
      // ARRANGE
      const stdin = `(delete) ${NOBODY} refs/heads/gone ${OTHER}\n`;
      // ACT
      const actual = pushTargetOf(stdin, { head: HEAD, clean: true });
      // ASSERT
      expect(actual).toEqual({ kind: 'deletions-only' });
    });
  });

  describe('dependencyDrift', () => {
    it('compares package.json when neither side has a lockfile', () => {
      // ARRANGE
      const committed = { 'package.json': 'p1' };
      // ACT
      const actual = [dependencyDrift(committed, { 'package.json': 'p1' }), dependencyDrift(committed, {})];
      // ASSERT
      expect(actual).toEqual([[], ['package.json']]);
    });
  });

  describe('worktree names and workspace paths', () => {
    it('reads back the owner pid of a worktree name and ignores any other name', () => {
      // ARRANGE
      const names = [worktreeName(4242, HEAD), 'notes', '12-xyz'];
      // ACT
      const actual = names.map((name) => worktreeOwner(name));
      // ASSERT
      expect(actual).toEqual([4242, undefined, undefined]);
    });

    it('maps a link inside the checkout to its path, and a link into node_modules or outside to none', () => {
      // ARRANGE
      const reals = ['/repo/packages/ws', '/repo/node_modules/.pnpm/dep', '/elsewhere/dep', '/repo'];
      // ACT
      const actual = reals.map((real) => workspacePath(real, '/repo'));
      // ASSERT
      expect(actual).toEqual(['packages/ws', undefined, undefined, undefined]);
    });
  });
});
