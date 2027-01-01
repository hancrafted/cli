import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { sourceTreeRoot } from '@hancrafted/host';
import { describe, expect, it } from 'vitest';
import type { Part, PartKey } from './part.types.ts';
import type { Entry } from './reconcile.types.ts';
import type { FolderState } from './skill-folder.types.ts';
import { lockedSkills, lockVersionProblem, skillInstall } from './skill-install.pure.ts';
import type { InstalledSkill } from './skill-install.types.ts';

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

const sameHash = (name: string): Entry => ({
  part: skillPart(name, { ref: 'new', computedHash: 'same' }),
  decision: { do: 'replace' },
  current: JSON.stringify({ ref: 'old', computedHash: 'same' }),
  recorded: undefined,
});

const keptRemoval = (name: string): Entry => ({
  part: skillPart(name, { computedHash: 'shipped' }),
  decision: { do: 'leave' },
  current: undefined,
  recorded: undefined,
});

const retired = (name: string): Entry => ({
  part: skillPart(name, undefined),
  decision: { do: 'delete' },
  current: JSON.stringify({ computedHash: 'old' }),
  recorded: undefined,
});

const installed = (state: FolderState, more: Partial<InstalledSkill> = {}): InstalledSkill => ({
  state,
  written: state,
  synced: false,
  agentEdited: false,
  ...more,
});

const LOCK = JSON.stringify({
  version: 2,
  skills: {
    mine: { sourceType: 'github', computedHash: 'm' },
    vendored: { sourceType: 'node_modules', computedHash: 'v' },
  },
});

describe('success cases', () => {
  describe('lockedSkills', () => {
    it('reads the hash of every lock entry, and the shipped hash of an entry the lock lacks', () => {
      // ARRANGE
      const parts = [skillPart('ask-matt', { computedHash: 'shipped' })];
      // ACT
      const locked = lockedSkills(LOCK, parts);
      // ASSERT
      expect([...locked]).toEqual([
        ['ask-matt', { hash: 'shipped', synced: false }],
        ['mine', { hash: 'm', synced: false }],
        ['vendored', { hash: 'v', synced: true }],
      ]);
    });
  });

  describe('lockVersionProblem', () => {
    it('finds none in the lock that the binary ships', () => {
      // ARRANGE
      const shipped = readFileSync(join(sourceTreeRoot(), 'packages/init/assets/skills-lock.json'), 'utf8');
      // ACT
      const problem = lockVersionProblem(shipped);
      // ASSERT
      expect(problem).toBeUndefined();
    });
  });

  describe('skillInstall', () => {
    it('reaches no folder when no install is due', () => {
      // ARRANGE
      const states = new Map([['mine', installed('modified', { agentEdited: true })]]);
      // ACT
      const plan = skillInstall([], states, { kind: 'off' });
      // ASSERT
      expect(plan).toEqual({ install: false, restored: [], pruned: [], conflicts: [] });
    });

    it('takes a folder named by --force=<folder>', () => {
      // ARRANGE
      const states = new Map([
        ['ask-matt', installed('tracked', { agentEdited: true })],
        ['mine', installed('modified')],
      ]);
      const force = { kind: 'named', paths: ['.agents/skills/mine', '.claude/skills/ask-matt'] } as const;
      // ACT
      const plan = skillInstall([replaced('ask-matt')], states, force);
      // ASSERT
      expect(plan.conflicts).toEqual([]);
    });

    it('leaves a real folder at .claude/skills alone for a skill the install does not restore', () => {
      // ARRANGE
      const states = new Map([
        ['ask-matt', installed('tracked')],
        ['mine', installed('tracked', { agentEdited: true })],
      ]);
      // ACT
      const plan = skillInstall([replaced('ask-matt')], states, { kind: 'off' });
      // ASSERT
      expect(plan.conflicts).toEqual([]);
    });

    it('leaves a real .claude/skills folder alone when a replaced entry pins the same hash', () => {
      // ARRANGE
      const states = new Map([['ask-matt', installed('tracked', { agentEdited: true })]]);
      // ACT
      const plan = skillInstall([sameHash('ask-matt')], states, { kind: 'off' });
      // ASSERT
      expect(plan).toEqual({ install: true, restored: [], pruned: [], conflicts: [] });
    });

    it('restores no folder whose hash matches the lock update writes, though every entry is repinned', () => {
      // ARRANGE
      const states = new Map([
        ['ask-matt', installed('tracked', { agentEdited: true })],
        ['cleanup', installed('missing')],
      ]);
      // ACT
      const plan = skillInstall([replaced('ask-matt'), replaced('cleanup')], states, { kind: 'off' });
      // ASSERT
      expect(plan).toEqual({ install: true, restored: ['cleanup'], pruned: [], conflicts: [] });
    });

    it('removes no folder that a lock key differing only in case still installs', () => {
      // ARRANGE
      const states = new Map([
        ['cleanup', installed('tracked')],
        ['Cleanup', installed('tracked')],
        ['gone', installed('tracked')],
      ]);
      // ACT
      const plan = skillInstall([retired('cleanup'), retired('gone')], states, { kind: 'off' });
      // ASSERT
      expect(plan.pruned).toEqual(['gone']);
    });

    it('runs no install for a shipped skill whose removal from the lock is kept', () => {
      // ARRANGE
      const states = new Map([['cleanup', installed('missing')]]);
      // ACT
      const plan = skillInstall([keptRemoval('cleanup')], states, { kind: 'off' });
      // ASSERT
      expect(plan).toEqual({ install: false, restored: [], pruned: [], conflicts: [] });
    });
  });
});

describe('failure cases', () => {
  describe('lockVersionProblem', () => {
    it.each([
      ['version 1', { version: 1, skills: {} }],
      ['a later version', { version: 3, skills: {} }],
      ['no version', { skills: {} }],
    ])('names the version it reads and the installer for a lock with %s', (_name, lock) => {
      // ARRANGE
      const named = /not version 2, .*experimental_install/;
      // ACT
      const problem = lockVersionProblem(JSON.stringify(lock));
      // ASSERT
      expect(problem).toMatch(named);
    });
  });

  describe('skillInstall', () => {
    it('restores a folder unedited by the current lock that the written lock no longer reads as tracked', () => {
      // ARRANGE
      const states = new Map([
        ['ask-matt', installed('missing')],
        ['cleanup', installed('tracked', { written: 'modified', agentEdited: true })],
      ]);
      // ACT
      const plan = skillInstall([replaced('ask-matt')], states, { kind: 'all' });
      // ASSERT
      expect(plan).toEqual({
        install: true,
        restored: ['ask-matt', 'cleanup'],
        pruned: [],
        conflicts: [{ path: '.claude/skills/cleanup', replacedBy: 'link' }],
      });
    });

    it('names every modified folder and every real .claude/skills folder the install reaches', () => {
      // ARRANGE
      const states = new Map([
        ['ask-matt', installed('tracked', { written: 'modified', agentEdited: true })],
        ['mine', installed('modified')],
        ['vendored', installed('modified', { synced: true })],
      ]);
      // ACT
      const plan = skillInstall([replaced('ask-matt')], states, { kind: 'all' });
      // ASSERT
      expect(plan).toEqual({
        install: true,
        restored: ['ask-matt', 'mine'],
        pruned: [],
        conflicts: [
          { path: '.agents/skills/mine', replacedBy: 'pinned' },
          { path: '.agents/skills/vendored', replacedBy: 'link' },
          { path: '.claude/skills/ask-matt', replacedBy: 'link' },
        ],
      });
    });
  });
});

describe('edge cases', () => {
  describe('lockVersionProblem', () => {
    it.each([
      ['no lock', undefined],
      ['a lock that is not JSON, which the seed conflict names', '{'],
    ])('leaves %s to the other checks', (_name, text) => {
      // ARRANGE
      // ACT
      const problem = lockVersionProblem(text);
      // ASSERT
      expect(problem).toBeUndefined();
    });
  });

  describe('lockedSkills', () => {
    it('reads a lock that is not JSON as holding no entry', () => {
      // ARRANGE
      // ACT
      const locked = lockedSkills('{', []);
      // ASSERT
      expect(locked.size).toBe(0);
    });
  });
});
