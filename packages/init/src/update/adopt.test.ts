import { memoryPorts } from '@hancrafted/host/testing';
import { describe, expect, it } from 'vitest';
import { adoptReport, fitOf } from './adopt.pure.ts';
import { digester } from './digest.pure.ts';
import { partKey, relPath } from './locator.pure.ts';
import type { Locator, Part, Policy } from './part.types.ts';
import type { Entry } from './reconcile.types.ts';

const digest = digester(memoryPorts().hash);

const SHIPPED = 'shipped\n';

const fileLocator = (path: string): Locator => ({ kind: 'file', path: relPath(path) });

const partAt = (locator: Locator, policy: Policy, shipped: Part['shipped'] = { text: SHIPPED }): Part => ({
  key: partKey(locator),
  locator,
  policy,
  shipped,
});

const entryOf = (part: Part, current: string | undefined): Entry => ({
  part,
  decision: { do: 'leave' },
  current,
  recorded: undefined,
});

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
    it('names every part, shows the diff of a differing one, and counts each kind', () => {
      // ARRANGE
      const entries = [
        entryOf(partAt(fileLocator('same.txt'), 'tool'), SHIPPED),
        entryOf(partAt(fileLocator('other.txt'), 'tool'), 'by hand\n'),
        entryOf(partAt(fileLocator('gone.txt'), 'seed'), undefined),
      ];
      // ACT
      const report = adoptReport(entries, () => 'by hand\n', digest);
      // ASSERT
      expect(report.lines).toEqual([
        'match file:same.txt',
        'differs file:other.txt',
        '    --- current',
        '    +++ shipped',
        '    -by hand',
        '    +shipped',
        'missing file:gone.txt',
      ]);
      expect([report.match, report.differs, report.missing]).toEqual([1, 1, 1]);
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
      const report = adoptReport(entries, () => 'x\n', digest);
      // ASSERT
      expect(report).toEqual({ lines: [], match: 0, differs: 0, missing: 0 });
    });
  });
});
