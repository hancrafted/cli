import { describe, expect, it } from 'vitest';
import type { Action } from '../plan/plan.types.ts';
import { planConflicts } from './conflicts.pure.ts';
import type { Existing } from './conflicts.types.ts';

const NPM_TEST = 'echo "Error: no test specified" && exit 1';

function conflictsIn(files: Readonly<Record<string, Existing>>, actions: Action[]): string[] {
  return planConflicts(actions, (path) => files[path] ?? { kind: 'missing' }, '9.9.9');
}

const text = (value: unknown): Existing => ({
  kind: 'text',
  text: typeof value === 'string' ? value : JSON.stringify(value),
});

const npmInit = text({ name: 'app', version: '1.0.0', scripts: { test: NPM_TEST }, type: 'commonjs' });

const typeModule: Action = { kind: 'mergeJson', path: 'package.json', patch: { type: 'module' } };

const replacingCommonjs: Action = { ...typeModule, replacing: { type: 'commonjs' } };

const testScript: Action = { kind: 'mergePackageJson', patch: { scripts: { test: 'vitest run' } } };

describe('success cases', () => {
  describe('planConflicts', () => {
    it('finds nothing when no planned path exists', () => {
      // ARRANGE
      const actions: Action[] = [
        { kind: 'writeFile', path: 'knip.json', contents: '{}', overwrite: true },
        { kind: 'symlink', path: '.claude/rules/a.md', target: '../../a.md' },
        { kind: 'remove', path: 'old.md' },
        { kind: 'runCommand', command: 'node', args: [], writes: ['docs/x.md'] },
        typeModule,
        testScript,
      ];
      // ACT
      const actual = conflictsIn({}, actions);
      // ASSERT
      expect(actual).toEqual([]);
    });

    it('finds nothing for a file with the same contents, a seeded file, or a link that is already ours', () => {
      // ARRANGE
      const files = {
        'knip.json': text('{}'),
        '.nvmrc': text('22\n'),
        '.claude/rules/a.md': { kind: 'link', ours: true },
      };
      const actions: Action[] = [
        { kind: 'writeFile', path: 'knip.json', contents: '{}', overwrite: true },
        { kind: 'writeFile', path: '.nvmrc', contents: '24\n', overwrite: false },
        { kind: 'symlink', path: '.claude/rules/a.md', target: '../../a.md' },
      ];
      // ACT
      const actual = conflictsIn(files as Record<string, Existing>, actions);
      // ASSERT
      expect(actual).toEqual([]);
    });

    it('replaces the npm placeholders the plan names and the failing test script', () => {
      // ARRANGE
      const files = { 'package.json': npmInit };
      // ACT
      const actual = conflictsIn(files, [replacingCommonjs, testScript]);
      // ASSERT
      expect(actual).toEqual([]);
    });
  });
});

describe('failure cases', () => {
  describe('planConflicts', () => {
    it('names a tool config that exists with other contents (writeFile)', () => {
      // ARRANGE
      const action: Action = { kind: 'writeFile', path: 'knip.json', contents: '{}', overwrite: true };
      // ACT
      const actual = conflictsIn({ 'knip.json': text('{"ignore":[]}') }, [action]);
      // ASSERT
      expect(actual).toEqual(['knip.json exists']);
    });

    it.each([
      ['a regular file', text('# notes')],
      ['a link elsewhere', { kind: 'link', ours: false }],
    ] as const)('names %s at a link path (symlink)', (_, existing) => {
      // ARRANGE
      const action: Action = { kind: 'symlink', path: '.claude/rules/a.md', target: '../../a.md' };
      // ACT
      const actual = conflictsIn({ '.claude/rules/a.md': existing }, [action]);
      // ASSERT
      expect(actual).toEqual(['.claude/rules/a.md exists']);
    });

    it('names a path the plan would delete (remove)', () => {
      // ARRANGE
      const action: Action = { kind: 'remove', path: '.archgate/adrs/OLD.md' };
      // ACT
      const actual = conflictsIn({ '.archgate/adrs/OLD.md': text('# mine') }, [action]);
      // ASSERT
      expect(actual).toEqual(['.archgate/adrs/OLD.md exists and would be deleted']);
    });

    it('names a script the project defines differently (mergePackageJson)', () => {
      // ARRANGE
      const files = { 'package.json': text({ scripts: { test: 'jest' } }) };
      // ACT
      const actual = conflictsIn(files, [testScript]);
      // ASSERT
      expect(actual).toEqual(['package.json: script "test" is "jest", init would set "vitest run"']);
    });

    it('names a JSON value the project sets differently, nested keys included (mergeJson)', () => {
      // ARRANGE
      const files = { '.claude/settings.json': text({ model: 'opus', permissions: { defaultMode: 'plan' } }) };
      const action: Action = {
        kind: 'mergeJson',
        path: '.claude/settings.json',
        patch: { model: 'sonnet', permissions: { defaultMode: 'acceptEdits' } },
      };
      // ACT
      const actual = conflictsIn(files, [action]);
      // ASSERT
      expect(actual).toEqual([
        '.claude/settings.json: model is "opus", init would set "sonnet"',
        '.claude/settings.json: permissions.defaultMode is "plan", init would set "acceptEdits"',
      ]);
    });

    it('names a tool config path that holds something other than text', () => {
      // ARRANGE
      const action: Action = { kind: 'writeFile', path: 'knip.json', contents: '{}', overwrite: true };
      // ACT
      const actual = conflictsIn({ 'knip.json': { kind: 'other' } }, [action]);
      // ASSERT
      expect(actual).toEqual(['knip.json exists']);
    });

    it('names a file a command would rewrite (runCommand)', () => {
      // ARRANGE
      const action: Action = { kind: 'runCommand', command: 'node', args: ['setup'], writes: ['docs/x.md'] };
      // ACT
      const actual = conflictsIn({ 'docs/x.md': text('mine') }, [action]);
      // ASSERT
      expect(actual).toEqual(['docs/x.md exists and `node` would rewrite it']);
    });
  });
});

describe('edge cases', () => {
  describe('planConflicts', () => {
    it('keeps type commonjs a conflict when the plan does not name it a placeholder', () => {
      // ARRANGE
      const files = { 'package.json': npmInit };
      // ACT
      const actual = conflictsIn(files, [typeModule]);
      // ASSERT
      expect(actual).toEqual(['package.json: type is "commonjs", init would set "module"']);
    });

    it('keeps a value the plan meant to replace a conflict when the file now holds another', () => {
      // ARRANGE
      const files = { 'package.json': text({ type: 'commonjs ' }) };
      // ACT
      const actual = conflictsIn(files, [replacingCommonjs]);
      // ASSERT
      expect(actual).toEqual(['package.json: type is "commonjs ", init would set "module"']);
    });

    it('keeps a test script that differs from the npm placeholder a conflict', () => {
      // ARRANGE
      const files = { 'package.json': text({ scripts: { test: `${NPM_TEST} ` } }) };
      // ACT
      const actual = conflictsIn(files, [testScript]);
      // ASSERT
      expect(actual).toHaveLength(1);
    });
  });
});
