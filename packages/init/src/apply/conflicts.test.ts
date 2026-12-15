import { describe, expect, it } from 'vitest';
import type { Action, JsonObject } from '../plan/plan.types.ts';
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

interface Misfit {
  name: string;
  existing: JsonObject;
  patch: JsonObject;
  line: string;
}

const MISFITS: Misfit[] = [
  {
    name: 'a string where the plan nests an object',
    existing: { engines: 'node >= 18' },
    patch: { engines: { node: '>=24' } },
    line: 'package.json: engines is "node >= 18", init would set {"node":">=24"}',
  },
  {
    name: 'a string where the plan unions a list',
    existing: { permissions: { allow: 'Bash(make *)' } },
    patch: { permissions: { allow: ['Bash(npm *)'] } },
    line: 'package.json: permissions.allow is "Bash(make *)", init would set ["Bash(npm *)"]',
  },
  {
    name: 'an object where the plan unions a list',
    existing: { permissions: { allow: { x: 1 } } },
    patch: { permissions: { allow: ['Bash(npm *)'] } },
    line: 'package.json: permissions.allow is {"x":1}, init would set ["Bash(npm *)"]',
  },
  {
    name: 'a string above the list the plan unions',
    existing: { permissions: 'ask' },
    patch: { permissions: { allow: ['Bash(npm *)'] } },
    line: 'package.json: permissions is "ask", init would set {"allow":["Bash(npm *)"]}',
  },
  {
    name: 'a list where the plan nests an object',
    existing: { engines: ['node'] },
    patch: { engines: { node: '>=24' } },
    line: 'package.json: engines is ["node"], init would set {"node":">=24"}',
  },
];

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

    it('finds nothing inside a seeded file that exists, since init keeps it whole', () => {
      // ARRANGE
      const files = { 'harness.config.json': text({ hancraftedVersion: '0.0.1', integrations: ['x'] }) };
      const action: Action = {
        kind: 'writeFile',
        path: 'harness.config.json',
        contents: '{"hancraftedVersion":"9.9.9","integrations":["y"]}',
        overwrite: false,
      };
      // ACT
      const actual = conflictsIn(files, [action]);
      // ASSERT
      expect(actual).toEqual([]);
    });

    it('finds nothing for keys whose types match the plan, nested or listed', () => {
      // ARRANGE
      const files = { 'package.json': text({ engines: { npm: '10' }, permissions: { allow: ['Bash(make *)'] } }) };
      const action: Action = {
        kind: 'mergeJson',
        path: 'package.json',
        patch: { engines: { node: '>=24' }, permissions: { allow: ['Bash(npm *)'] } },
      };
      // ACT
      const actual = conflictsIn(files, [action]);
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

    it.each(MISFITS)(
      'names $name at the shallowest key whose type differs (mergeJson)',
      ({ existing, patch, line }) => {
        // ARRANGE
        const action: Action = { kind: 'mergeJson', path: 'package.json', patch };
        // ACT
        const actual = conflictsIn({ 'package.json': text(existing) }, [action]);
        // ASSERT
        expect(actual).toEqual([line]);
      },
    );

    it('names a scripts value that is not an object (mergePackageJson)', () => {
      // ARRANGE
      const files = { 'package.json': text({ scripts: 'make' }) };
      // ACT
      const actual = conflictsIn(files, [testScript]);
      // ASSERT
      expect(actual).toEqual(['package.json: scripts is "make", init would set {"test":"vitest run"}']);
    });

    it.each([
      [undefined, 'harness:begin..harness:end'],
      ['checks', 'harness:begin checks..harness:end checks'],
    ])('names the block whose body differs (managedBlock named %s)', (name, label) => {
      // ARRANGE
      const marker = name === undefined ? '' : ` ${name}`;
      const npmrc = text(`# harness:begin${marker}\nsave-prefix=^\n# harness:end${marker}\n`);
      const action: Action = { kind: 'managedBlock', path: '.npmrc', body: 'save-prefix=~', comment: 'hash', name };
      // ACT
      const actual = conflictsIn({ '.npmrc': npmrc }, [action]);
      // ASSERT
      expect(actual).toEqual([`.npmrc: the ${label} block holds other text, init would replace it`]);
    });

    it('names a file a command would rewrite even when it holds the command line (runCommand)', () => {
      // ARRANGE
      const action: Action = { kind: 'runCommand', command: 'node', args: ['setup'], writes: ['docs/x.md'] };
      // ACT
      const actual = conflictsIn({ 'docs/x.md': text('node setup') }, [action]);
      // ASSERT
      expect(actual).toEqual(['docs/x.md exists and `node` would rewrite it']);
    });

    it('judges a value another action merges into a seeded file', () => {
      // ARRANGE
      const files = { 'harness.config.json': text({ baseBranch: 'trunk' }) };
      const actions: Action[] = [
        { kind: 'writeFile', path: 'harness.config.json', contents: '{}', overwrite: false },
        { kind: 'mergeJson', path: 'harness.config.json', patch: { baseBranch: 'main' } },
      ];
      // ACT
      const actual = conflictsIn(files, actions);
      // ASSERT
      expect(actual).toEqual(['harness.config.json: baseBranch is "trunk", init would set "main"']);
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
