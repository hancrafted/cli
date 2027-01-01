import { describe, expect, it } from 'vitest';

import { NOBODY } from '../testing/git-repository.impure.ts';
import {
  dependencyDrift,
  groupByCommit,
  encodeOwner,
  ownerGone,
  parseOwner,
  pushLines,
  sendsObject,
  treeBlobs,
  workspacePath,
} from './snapshot.pure.ts';

const A = 'a'.repeat(40);
const B = 'b'.repeat(40);

describe('success cases', () => {
  describe('pushLines', () => {
    it('reads the local object and the remote ref of each pre-push line', () => {
      // ARRANGE
      const stdin = `refs/heads/a ${A} refs/heads/main ${NOBODY}\n\nrefs/tags/v1 ${B} refs/tags/v1 ${NOBODY}\n`;
      // ACT
      const actual = pushLines(stdin);
      // ASSERT
      expect(actual).toEqual([
        { local: A, remoteRef: 'refs/heads/main' },
        { local: B, remoteRef: 'refs/tags/v1' },
      ]);
    });
  });

  describe('groupByCommit', () => {
    it('groups the refs of each distinct commit, in push order', () => {
      // ARRANGE
      const peeled = [
        { commit: A, ref: 'refs/heads/a' },
        { commit: B, ref: 'refs/heads/b' },
        { commit: A, ref: 'refs/tags/v1' },
      ];
      // ACT
      const actual = groupByCommit(peeled);
      // ASSERT
      expect(actual).toEqual([
        { commit: A, refs: ['refs/heads/a', 'refs/tags/v1'] },
        { commit: B, refs: ['refs/heads/b'] },
      ]);
    });
  });

  describe('dependencyDrift', () => {
    it('names the lockfiles whose blobs differ', () => {
      // ARRANGE
      const snapshot = { 'package.json': 'p1', 'package-lock.json': 'l1' };
      const checkout = { 'package.json': 'p2', 'package-lock.json': 'l2' };
      // ACT
      const actual = dependencyDrift(snapshot, checkout);
      // ASSERT
      expect(actual).toEqual(['package-lock.json']);
    });
  });

  describe('treeBlobs', () => {
    it('reads the blob of each path git ls-tree lists', () => {
      // ARRANGE
      const listed = `100644 blob ${A}\tpackage.json\n100644 blob ${B}\tpackage-lock.json`;
      // ACT
      const actual = treeBlobs(listed);
      // ASSERT
      expect(actual).toEqual({ 'package.json': A, 'package-lock.json': B });
    });
  });

  describe('worktree owners', () => {
    it('keeps a worktree whose owner runs with the start time it recorded', () => {
      // ARRANGE
      const recorded = parseOwner(
        '{"pid":42,"start":"Sun Dec 13 15:00:00 2026","startUtc":"Sun Dec 13 14:00:00 2026"}',
      );
      // ACT
      const actual = ownerGone(recorded, { alive: true, startUtc: 'Sun Dec 13 14:00:00 2026' });
      // ASSERT
      expect(actual).toBe(false);
    });

    it('reads the local and the UTC start of an owner record', () => {
      // ARRANGE
      const text = '{"pid":42,"start":"Sun Dec 13 15:00:00 2026","startUtc":"Sun Dec 13 14:00:00 2026"}';
      // ACT
      const actual = parseOwner(text);
      // ASSERT
      expect(actual).toEqual({ pid: 42, start: 'Sun Dec 13 15:00:00 2026', startUtc: 'Sun Dec 13 14:00:00 2026' });
    });

    it('records the local start beside the UTC one, so an older verify on the machine keeps the worktree', () => {
      // ARRANGE
      const owner = { pid: 42, start: 'Sun Dec 13 15:00:00 2026', startUtc: 'Sun Dec 13 14:00:00 2026' };
      // ACT
      const written = JSON.parse(encodeOwner(owner)) as unknown;
      // ASSERT
      expect(written).toEqual(owner);
    });
  });
});

describe('failure cases', () => {
  describe('worktree owners', () => {
    it('counts a live owner as alive when its start time could not be read now or then', () => {
      // ARRANGE
      const probed = { pid: 42, start: undefined, startUtc: 'Sun Dec 13 14:00:00 2026' };
      const unprobed = { pid: 42, start: undefined, startUtc: undefined };
      const olderVerify = { pid: 42, start: 'Sun Dec 13 15:00:00 2026', startUtc: undefined };
      // ACT
      const actual = [
        ownerGone(probed, { alive: true, startUtc: undefined }),
        ownerGone(unprobed, { alive: true, startUtc: 'Sun Dec 13 14:00:00 2026' }),
        ownerGone(olderVerify, { alive: true, startUtc: 'Sun Dec 13 14:00:00 2026' }),
      ];
      // ASSERT
      expect(actual).toEqual([false, false, false]);
    });

    it('counts an owner as gone when its pid is dead, reused by a later process, or unrecorded', () => {
      // ARRANGE
      const recorded = { pid: 42, start: undefined, startUtc: 'Sun Dec 13 14:00:00 2026' };
      // ACT
      const actual = [
        ownerGone(recorded, { alive: false, startUtc: undefined }),
        ownerGone(recorded, { alive: true, startUtc: 'Sun Dec 13 15:00:00 2026' }),
        ownerGone(undefined, { alive: true, startUtc: recorded.startUtc }),
      ];
      // ASSERT
      expect(actual).toEqual([true, true, true]);
    });

    it('reads a malformed owner record as none', () => {
      // ARRANGE
      const records = ['not json', '{"pid":"42"}', '{"pid":0}', '{}'];
      // ACT
      const actual = records.map(parseOwner);
      // ASSERT
      expect(actual).toEqual([undefined, undefined, undefined, undefined]);
    });
  });

  describe('dependencyDrift', () => {
    it.each(['package-lock.json', 'npm-shrinkwrap.json', 'pnpm-lock.yaml', 'yarn.lock', 'bun.lock', 'bun.lockb'])(
      'compares %s',
      (lockfile) => {
        // ARRANGE
        const snapshot = { 'package.json': 'p1', [lockfile]: 'l1' };
        const checkout = { 'package.json': 'p1', [lockfile]: 'l2' };
        // ACT
        const actual = dependencyDrift(snapshot, checkout);
        // ASSERT
        expect(actual).toEqual([lockfile]);
      },
    );

    it('counts a lockfile only one side has as drift', () => {
      // ARRANGE
      const snapshot = { 'package.json': 'p1', 'pnpm-lock.yaml': 'y1' };
      const checkout = { 'package.json': 'p1' };
      // ACT
      const actual = dependencyDrift(snapshot, checkout);
      // ASSERT
      expect(actual).toEqual(['pnpm-lock.yaml']);
    });
  });
});

describe('edge cases', () => {
  describe('pushLines', () => {
    it('reads a deletion as a line that sends no object and skips a line that is not a ref line', () => {
      // ARRANGE
      const stdin = `(delete) ${NOBODY} refs/heads/gone ${A}\nrefs/heads/x\n`;
      // ACT
      const actual = pushLines(stdin).map(sendsObject);
      // ASSERT
      expect(actual).toEqual([false]);
    });
  });

  describe('dependencyDrift', () => {
    it('compares package.json when neither side has a lockfile', () => {
      // ARRANGE
      const snapshot = { 'package.json': 'p1' };
      const checkout = { 'package.json': 'p2' };
      // ACT
      const actual = dependencyDrift(snapshot, checkout);
      // ASSERT
      expect(actual).toEqual(['package.json']);
    });
  });

  describe('workspacePath', () => {
    it('maps a path inside the checkout to its relative path, and one under any node_modules or outside to none', () => {
      // ARRANGE
      const checkout = '/repo';
      const reals = ['/repo/packages/ws', '/repo/packages/ws/node_modules/x', '/repo/node_modules/dep', '/elsewhere'];
      // ACT
      const actual = reals.map((real) => workspacePath(real, checkout));
      // ASSERT
      expect(actual).toEqual(['packages/ws', undefined, undefined, undefined]);
    });
  });
});
