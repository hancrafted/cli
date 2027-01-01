import { describe, expect, it } from 'vitest';

import {
  allowlistProblems,
  judge,
  type Report,
  reportDifferences,
  type Tree,
  treeDifferences,
} from './parity-init-diff.ts';

const file = (text: string, mode = 0o644) => ({ kind: 'file' as const, text, mode });

const tree = (entries: Record<string, ReturnType<typeof file>>): Tree => new Map(Object.entries(entries));

const report = (overrides: Partial<Report> = {}): Report => ({
  harnessVersion: '0.2.0',
  packs: [],
  facts: { defaultBranch: 'main' },
  existing: [],
  files: [{ path: 'a.json', owner: 'tool' }],
  scripts: { verify: 'run' },
  devDependencies: ['oxlint'],
  commands: ['npx husky'],
  retiredAdrs: [],
  labels: [],
  notices: [],
  ...overrides,
});

describe('success cases', () => {
  describe('treeDifferences', () => {
    it('names an added, a removed, a changed and a re-moded file', () => {
      // ARRANGE
      const old = tree({ 'gone.txt': file('x'), 'same.txt': file('s'), 'text.txt': file('1'), hook: file('h') });
      const fresh = tree({
        'new.txt': file('y'),
        'same.txt': file('s'),
        'text.txt': file('2'),
        hook: file('h', 0o755),
      });
      // ACT
      const actual = treeDifferences(old, fresh);
      // ASSERT
      expect(actual).toEqual([
        'tree gone.txt: removed',
        'tree hook: mode',
        'tree new.txt: added',
        'tree text.txt: content',
      ]);
    });

    it('answers nothing for two equal trees', () => {
      // ARRANGE
      const both = tree({ 'a.txt': file('a') });
      // ACT
      const actual = treeDifferences(both, tree({ 'a.txt': file('a') }));
      // ASSERT
      expect(actual).toEqual([]);
    });
  });

  describe('reportDifferences', () => {
    it('names a changed script, an added and a removed dependency, a new fact and a new file', () => {
      // ARRANGE
      const fresh = report({
        scripts: { verify: 'other' },
        devDependencies: ['oxfmt'],
        facts: { defaultBranch: 'main', commentString: '#' },
        files: [
          { path: 'a.json', owner: 'tool' },
          { path: 'b.json', owner: 'seeded' },
        ],
      });
      // ACT
      const actual = reportDifferences(report(), fresh);
      // ASSERT
      expect(actual).toEqual([
        'report facts[commentString]: added',
        'report files[b.json]: added',
        'report scripts[verify]: changed',
        'report devDependencies: -oxlint',
        'report devDependencies: +oxfmt',
      ]);
    });

    it('reads the old owner names as kind and policy, and ignores the command a seed file carries', () => {
      // ARRANGE
      const old = report({ files: [{ path: 'a.json', owner: 'script' }] });
      const fresh = report({ files: [{ path: 'a.json', owner: { kind: 'file', policy: 'seed' }, command: 'x' }] });
      // ACT
      const actual = reportDifferences(old, fresh);
      // ASSERT
      expect(actual).toEqual([]);
    });

    it('keys a managed block by its path and name, so two blocks of one hook stay apart', () => {
      // ARRANGE
      const old = report({
        files: [
          { path: '.husky/pre-commit', block: 'drive' },
          { path: '.husky/pre-commit', block: 'checks' },
        ],
      });
      const fresh = report({ files: [{ path: '.husky/pre-commit', block: 'checks' }] });
      // ACT
      const actual = reportDifferences(old, fresh);
      // ASSERT
      expect(actual).toEqual(['report files[.husky/pre-commit#drive]: removed']);
    });
  });
});

describe('failure cases', () => {
  describe('judge', () => {
    it('reports a difference the allowlist does not name, and an entry no difference matches', () => {
      // ARRANGE
      const allowlist = [
        { difference: 'tree a: added', reason: 'intended' },
        { difference: 'tree stale: added', reason: 'old' },
      ];
      // ACT
      const actual = judge(['tree a: added', 'tree b: added'], allowlist);
      // ASSERT
      expect(actual.unallowed).toEqual(['tree b: added']);
      expect(actual.unused).toEqual([{ difference: 'tree stale: added', reason: 'old' }]);
      expect(actual.allowed).toEqual([{ difference: 'tree a: added', reason: 'intended' }]);
    });
  });

  describe('allowlistProblems', () => {
    it('names an entry without a reason and an entry listed twice', () => {
      // ARRANGE
      const allowlist = [
        { difference: 'tree a: added', reason: '  ' },
        { difference: 'tree b: added', reason: 'x' },
        { difference: 'tree b: added', reason: 'y' },
      ];
      // ACT
      const actual = allowlistProblems(allowlist);
      // ASSERT
      expect(actual).toEqual(['tree a: added: no reason', 'tree b: added: listed twice']);
    });
  });
});

describe('edge cases', () => {
  describe('treeDifferences', () => {
    it('reports a file that became a symlink as a kind change, not a content change', () => {
      // ARRANGE
      const old = tree({ link: file('text') });
      const fresh: Tree = new Map([['link', { kind: 'symlink', text: '../x', mode: 0 }]]);
      // ACT
      const actual = treeDifferences(old, fresh);
      // ASSERT
      expect(actual).toEqual(['tree link: kind']);
    });
  });

  describe('judge', () => {
    it('passes when nothing differs and nothing is allowed', () => {
      // ARRANGE
      // ACT
      const actual = judge([], []);
      // ASSERT
      expect(actual).toEqual({ unallowed: [], unused: [], allowed: [] });
    });
  });
});
