import { describe, expect, it } from 'vitest';
import type { Part, PartKey } from './part.types.ts';
import type { Entry } from './reconcile.types.ts';
import { lockHashes, skillInstall } from './skill-install.pure.ts';
import type { FolderState } from './skill-folder.types.ts';

const skillPart = (name: string, entry: object | undefined): Part => ({
  key: `skill:${name}` as PartKey,
  locator: { kind: 'skill', name },
  policy: 'tool',
  shipped: entry === undefined ? { retired: true } : { text: JSON.stringify(entry) },
});

const replaced = (name: string): Entry => ({
  part: skillPart(name, { computedHash: 'new' }),
  decision: { do: 'replace' },
  current: undefined,
  recorded: undefined,
});

const LOCK = JSON.stringify({
  version: 2,
  skills: {
    mine: { sourceType: 'github', computedHash: 'm' },
    vendored: { sourceType: 'node_modules' },
  },
});

describe('success cases', () => {
  describe('lockHashes', () => {
    it('reads the hash of every entry the installer restores, and the shipped hash of an entry the lock lacks', () => {
      // ARRANGE
      const parts = [skillPart('ask-matt', { computedHash: 'shipped' })];
      // ACT
      const hashes = lockHashes(LOCK, parts);
      // ASSERT
      expect([...hashes]).toEqual([
        ['ask-matt', 'shipped'],
        ['mine', 'm'],
      ]);
    });
  });

  describe('skillInstall', () => {
    it('reaches no folder when no install is due', () => {
      // ARRANGE
      const states = new Map<string, FolderState>([['mine', 'modified']]);
      // ACT
      const plan = skillInstall([], states, { kind: 'off' });
      // ASSERT
      expect(plan).toEqual({ install: false, pruned: [], conflicts: [] });
    });

    it('takes a folder named by --force=<folder>', () => {
      // ARRANGE
      const states = new Map<string, FolderState>([
        ['ask-matt', 'tracked'],
        ['mine', 'modified'],
      ]);
      // ACT
      const plan = skillInstall([replaced('ask-matt')], states, { kind: 'named', paths: ['.agents/skills/mine'] });
      // ASSERT
      expect(plan.conflicts).toEqual([]);
    });
  });
});

describe('failure cases', () => {
  describe('skillInstall', () => {
    it('names every modified folder the install reaches', () => {
      // ARRANGE
      const states = new Map<string, FolderState>([
        ['ask-matt', 'tracked'],
        ['mine', 'modified'],
      ]);
      // ACT
      const plan = skillInstall([replaced('ask-matt')], states, { kind: 'all' });
      // ASSERT
      expect(plan).toEqual({ install: true, pruned: [], conflicts: ['.agents/skills/mine'] });
    });
  });
});

describe('edge cases', () => {
  describe('lockHashes', () => {
    it('reads a lock that is not JSON as holding no entry', () => {
      // ARRANGE
      // ACT
      const hashes = lockHashes('{', []);
      // ASSERT
      expect(hashes.size).toBe(0);
    });
  });
});
