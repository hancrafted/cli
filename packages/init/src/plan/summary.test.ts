import { describe, expect, it } from 'vitest';

import type { Action } from './plan.types.ts';
import { summarize } from './summary.pure.ts';

describe('success cases', () => {
  describe('summarize', () => {
    it('gives every action one line that names its path or command', () => {
      // ARRANGE
      const actions: Action[] = [
        { kind: 'writeFile', path: 'a.json', contents: '', overwrite: true },
        { kind: 'mergePackageJson', patch: { scripts: { lint: 'x', test: 'y' } } },
        { kind: 'mergeJson', path: 's.json', patch: { agent: 'a', plugins: {} } },
        { kind: 'appendLines', path: '.gitignore', lines: ['a/', 'a/', 'b/'] },
        { kind: 'managedBlock', path: 'AGENTS.md', body: '', comment: 'html' },
        { kind: 'installDeps', dev: ['vitest', 'vite'] },
        { kind: 'runCommand', command: 'npx', args: ['husky'] },
        { kind: 'normalizeLineEndings', dir: '.agents' },
        { kind: 'symlink', path: 'l.md', target: '../t.md' },
        { kind: 'remove', path: 'old.md' },
        { kind: 'ensureLabels', labels: [{ name: 'bug', color: 'fff', description: 'd' }] },
        { kind: 'notice', message: 'mind this' },
      ];
      // ACT
      const lines = summarize(actions);
      // ASSERT
      expect(lines).toEqual([
        'write  a.json',
        'merge  package.json scripts: lint, test',
        'merge  s.json keys: agent, plugins',
        'append .gitignore += a/, b/',
        'block  AGENTS.md (harness:begin..harness:end)',
        'install vitest, vite',
        'run    npx husky',
        'eol    .agents (CRLF to LF)',
        'symlink l.md -> ../t.md',
        'delete old.md',
        'labels ensure bug (gh)',
        'warning: mind this',
      ]);
    });
  });
});

describe('failure cases', () => {
  describe('summarize', () => {
    it('lists nothing for a plan with no action', () => {
      // ARRANGE
      const actions: Action[] = [];
      // ACT
      const lines = summarize(actions);
      // ASSERT
      expect(lines).toEqual([]);
    });
  });
});

describe('edge cases', () => {
  describe('summarize', () => {
    it('says a seeded file is written only when it is absent', () => {
      // ARRANGE
      const actions: Action[] = [{ kind: 'writeFile', path: '.nvmrc', contents: '24\n', overwrite: false }];
      // ACT
      const lines = summarize(actions);
      // ASSERT
      expect(lines).toEqual(['write  .nvmrc (unless it exists)']);
    });

    it('names each block, so two blocks in one file read as two lines that differ', () => {
      // ARRANGE
      const actions: Action[] = [
        { kind: 'managedBlock', path: '.husky/pre-commit', body: 'a', comment: 'hash', name: 'drive' },
        { kind: 'managedBlock', path: '.husky/pre-commit', body: 'b', comment: 'hash', name: 'checks' },
      ];
      // ACT
      const lines = summarize(actions);
      // ASSERT
      expect(lines).toEqual([
        'block  .husky/pre-commit (harness:begin drive..harness:end drive)',
        'block  .husky/pre-commit (harness:begin checks..harness:end checks)',
      ]);
    });

    it('shows the value a merge replaces and a key it removes', () => {
      // ARRANGE
      const actions: Action[] = [
        { kind: 'mergeJson', path: 'p.json', patch: { type: 'module' }, replacing: { type: 'commonjs', main: 'i.js' } },
      ];
      // ACT
      const lines = summarize(actions);
      // ASSERT
      expect(lines).toEqual(['merge  p.json keys: type "commonjs" -> "module", main "i.js" -> removed']);
    });
  });
});
