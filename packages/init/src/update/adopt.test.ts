import { memoryPorts } from '@hancrafted/host/testing';
import { describe, expect, it } from 'vitest';

import { adoptReport, fitOf } from './adopt.pure.ts';
import type { Decision } from './decide.types.ts';
import { digester } from './digest.pure.ts';
import { partKey, relPath } from './locator.pure.ts';
import type { Locator, Part, Policy } from './part.types.ts';
import type { Entry } from './reconcile.types.ts';
import type { FolderConflict } from './skill-install.types.ts';

const digest = digester(memoryPorts().hash);

const SHIPPED = 'shipped\n';

const fileLocator = (path: string): Locator => ({ kind: 'file', path: relPath(path) });

const partAt = (locator: Locator, policy: Policy, shipped: Part['shipped'] = { text: SHIPPED }): Part => ({
  key: partKey(locator),
  locator,
  policy,
  shipped,
});

const entryOf = (part: Part, current: string | undefined, decision: Decision = { do: 'leave' }): Entry => ({
  part,
  decision,
  current,
  recorded: undefined,
});

const NO_FOLDERS: readonly FolderConflict[] = [];

const CONFLICT: Decision = { do: 'conflict', why: 'unknown' };

const CREATE: Decision = { do: 'create' };

const skillLocator = (name: string): Locator => ({ kind: 'skill', name });

describe('success cases', () => {
  describe('fitOf', () => {
    it.each<{ name: string; policy: Policy; current: string | undefined; fit: string }>([
      { name: 'a tool file equal to the shipped text', policy: 'tool', current: SHIPPED, fit: 'match' },
      { name: 'a seed equal to the shipped text', policy: 'seed', current: SHIPPED, fit: 'match' },
      { name: 'a tool file with other text', policy: 'tool', current: 'by hand\n', fit: 'differs' },
      { name: 'a seed with other text', policy: 'seed', current: 'by hand\n', fit: 'differs' },
      { name: 'a tool file that is absent', policy: 'tool', current: undefined, fit: 'missing' },
      { name: 'a seed that is absent', policy: 'seed', current: undefined, fit: 'missing' },
    ])('reads $name as $fit', ({ policy, current, fit }) => {
      // ARRANGE
      const part = partAt(fileLocator('a.txt'), policy);
      // ACT
      const read = fitOf(part, current, digest);
      // ASSERT
      expect(read).toBe(fit);
    });
  });

  describe('adoptReport', () => {
    it('names every part, says what the recording run does with each, shows each diff and counts each kind', () => {
      // ARRANGE
      const entries = [
        entryOf(partAt(fileLocator('same.txt'), 'tool'), SHIPPED, { do: 'none' }),
        entryOf(partAt(fileLocator('other.txt'), 'tool'), 'by hand\n', CONFLICT),
        entryOf(partAt(fileLocator('mine.txt'), 'seed'), 'by hand\n'),
        entryOf(partAt(fileLocator('gone.txt'), 'seed'), undefined, CREATE),
        entryOf(partAt(fileLocator('lost.txt'), 'tool'), undefined, CREATE),
      ];
      // ACT
      const report = adoptReport({ entries, folders: NO_FOLDERS, textOf: () => 'by hand\n' }, digest);
      // ASSERT
      expect(report.lines).toEqual([
        'match file:same.txt',
        'differs file:other.txt; answer with --keep=other.txt or --force=other.txt',
        '    --- current',
        '    +++ shipped',
        '    -by hand',
        '    +shipped',
        'differs file:mine.txt; a seed, left as yours and not recorded',
        '    --- current',
        '    +++ shipped',
        '    -by hand',
        '    +shipped',
        'missing file:gone.txt; created',
        'missing file:lost.txt; created, unless --keep=lost.txt holds its file',
      ]);
      expect([report.match, report.differs, report.missing, report.answer]).toEqual([1, 2, 2, 1]);
    });

    it('counts no part to answer when every differing part is a seed', () => {
      // ARRANGE
      const entries = [
        entryOf(partAt(fileLocator('mine.txt'), 'seed'), 'by hand\n'),
        entryOf(partAt(fileLocator('lost.txt'), 'tool'), undefined, CREATE),
      ];
      // ACT
      const report = adoptReport({ entries, folders: NO_FOLDERS, textOf: () => 'by hand\n' }, digest);
      // ASSERT
      expect(report.answer).toBe(0);
    });
  });
});

describe('failure cases', () => {
  describe('fitOf', () => {
    it('reads a part whose current text could not be read as differs', () => {
      // ARRANGE
      const part = partAt(fileLocator('a.json'), 'tool');
      // ACT
      const read = fitOf(part, '(cannot be read: bad JSON)', digest);
      // ASSERT
      expect(read).toBe('differs');
    });
  });
});

describe('edge cases', () => {
  describe('fitOf', () => {
    it('reads a CRLF checkout of the shipped text as a match', () => {
      // ARRANGE
      const part = partAt(fileLocator('a.txt'), 'tool');
      // ACT
      const read = fitOf(part, 'shipped\r\n', digest);
      // ASSERT
      expect(read).toBe('match');
    });

    it('reads a union entry that is present as a match, whatever its text, and one that is absent as missing', () => {
      // ARRANGE
      const locator: Locator = { kind: 'line', path: relPath('.gitignore'), line: 'coverage/' };
      const part = partAt(locator, 'union', { text: 'coverage/' });
      const range = partAt(
        { kind: 'json', path: relPath('package.json'), pointer: '/devDependencies/husky' },
        'union',
        {
          text: '"latest"',
        },
      );
      // ACT
      const reads = [
        fitOf(part, 'coverage/', digest),
        fitOf(part, undefined, digest),
        fitOf(range, '"~9.1.7"', digest),
      ];
      // ASSERT
      expect(reads).toEqual(['match', 'missing', 'match']);
    });
  });

  describe('adoptReport', () => {
    it('leaves a retired part out, since the binary ships no text to compare', () => {
      // ARRANGE
      const entries = [entryOf(partAt(fileLocator('old.txt'), 'tool', { retired: true }), 'x\n')];
      // ACT
      const report = adoptReport({ entries, folders: NO_FOLDERS, textOf: () => 'x\n' }, digest);
      // ASSERT
      expect(report).toEqual({ lines: [], match: 0, differs: 0, missing: 0, answer: 0 });
    });

    it('says the folder conflict a write run refuses on the line of its skill', () => {
      // ARRANGE
      const entries = [entryOf(partAt(skillLocator('ask'), 'tool', { text: '{}' }), undefined, CREATE)];
      const folders: FolderConflict[] = [{ path: '.agents/skills/ask', replacedBy: 'pinned' }];
      // ACT
      const report = adoptReport({ entries, folders, textOf: () => undefined }, digest);
      // ASSERT
      expect(report.lines).toEqual([
        'missing skill:ask; conflict edited folder:.agents/skills/ask; answer with --force=.agents/skills/ask',
      ]);
      expect(report.answer).toBe(1);
    });

    it('lists a folder conflict no skill line names on a line of its own', () => {
      // ARRANGE
      const folders: FolderConflict[] = [{ path: '.claude/skills/ask', replacedBy: 'link' }];
      // ACT
      const report = adoptReport({ entries: [], folders, textOf: () => undefined }, digest);
      // ASSERT
      expect(report.lines).toEqual([
        'conflict edited folder:.claude/skills/ask; answer with --force=.claude/skills/ask',
      ]);
      expect(report.answer).toBe(1);
    });

    it('says a missing block goes into a file that is there, and not into a file that is absent', () => {
      // ARRANGE
      const blockAt = (path: string): Locator => ({ kind: 'block', path: relPath(path), name: '', comment: 'html' });
      const entries = [
        entryOf(partAt(blockAt('AGENTS.md'), 'tool'), undefined, CREATE),
        entryOf(partAt(blockAt('NEW.md'), 'tool'), undefined, CREATE),
      ];
      const texts: Record<string, string> = { 'AGENTS.md': '# mine\n' };
      // ACT
      const report = adoptReport({ entries, folders: NO_FOLDERS, textOf: (path) => texts[path] }, digest);
      // ASSERT
      expect(report.lines).toEqual([
        'missing block:AGENTS.md#; created, a block in AGENTS.md, unless --keep=AGENTS.md holds its file',
        'missing block:NEW.md#; created, unless --keep=NEW.md holds its file',
      ]);
    });

    it('tells a reshaped part to be kept, since no --force takes it', () => {
      // ARRANGE
      const reshaped: Decision = { do: 'conflict', why: 'reshaped' };
      const entries = [entryOf(partAt(fileLocator('a.json'), 'tool'), '[]\n', reshaped)];
      // ACT
      const report = adoptReport({ entries, folders: NO_FOLDERS, textOf: () => '[]\n' }, digest);
      // ASSERT
      expect(report.lines[0]).toBe(
        'differs file:a.json; answer with --keep=a.json, since no --force takes another shape',
      );
    });
  });
});
