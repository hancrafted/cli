import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { nodePorts } from '@hancrafted/host';
import type { AbsolutePath } from '@hancrafted/kernel';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Action } from '../plan/plan.types.ts';
import { apply } from './apply.impure.ts';

let cwd: AbsolutePath;

beforeEach(() => {
  cwd = mkdtempSync(join(tmpdir(), 'harness-merge-')) as AbsolutePath;
  mkdirSync(join(cwd, '.git'));
  writeFileSync(join(cwd, 'package.json'), '{"name":"x"}');
});

afterEach(() => {
  rmSync(cwd, { recursive: true, force: true });
});

const go = async (actions: Action[], dryRun = false): Promise<void> => {
  const real = nodePorts();
  const proc = { ...real.proc, run: async () => ({ code: 0, stdout: '', stderr: '', milliseconds: 0 }) };
  await apply(actions, { ...real, proc }, { cwd, dryRun });
};

const read = (path: string): string => readFileSync(join(cwd, path), 'utf8');

const seed = (path: string, text: string): void => {
  mkdirSync(join(cwd, path, '..'), { recursive: true });
  writeFileSync(join(cwd, path), text);
};

describe('success cases', () => {
  describe('mergeJson', () => {
    it('creates the file when absent', async () => {
      // ARRANGE
      // ACT
      await go([{ kind: 'mergeJson', path: '.claude/settings.json', patch: { agent: 'a' } }]);
      // ASSERT
      const actual = JSON.parse(read('.claude/settings.json'));
      expect(actual).toEqual({ agent: 'a' });
    });

    it('keeps existing keys, merges nested objects, unions arrays, patch wins scalars', async () => {
      // ARRANGE
      seed('s.json', JSON.stringify({ keep: 1, agent: 'old', permissions: { allow: ['a'], deny: ['d'] } }));
      // ACT
      await go([{ kind: 'mergeJson', path: 's.json', patch: { agent: 'new', permissions: { allow: ['a', 'b'] } } }]);
      // ASSERT
      expect(JSON.parse(read('s.json'))).toEqual({
        keep: 1,
        agent: 'new',
        permissions: { allow: ['a', 'b'], deny: ['d'] },
      });
    });

    it('merges engines into package.json without losing other fields', async () => {
      // ARRANGE
      // ACT
      await go([{ kind: 'mergeJson', path: 'package.json', patch: { engines: { node: '>=24' } } }]);
      // ASSERT
      const actual = JSON.parse(read('package.json'));
      expect(actual).toEqual({ name: 'x', engines: { node: '>=24' } });
    });
  });

  describe('managedBlock', () => {
    const block = (body: string, comment: 'html' | 'hash' = 'html'): Action => ({
      kind: 'managedBlock',
      path: 'AGENTS.md',
      body,
      comment,
    });

    it('creates the file with the block', async () => {
      // ARRANGE
      // ACT
      await go([block('rules')]);
      // ASSERT
      const actual = read('AGENTS.md');
      expect(actual).toBe('<!-- harness:begin -->\n\nrules\n\n<!-- harness:end -->\n');
    });

    it('appends after existing text when no markers exist', async () => {
      // ARRANGE
      seed('AGENTS.md', '# Mine\n');
      // ACT
      await go([block('rules')]);
      // ASSERT
      expect(read('AGENTS.md')).toBe('# Mine\n\n<!-- harness:begin -->\n\nrules\n\n<!-- harness:end -->\n');
    });

    it('replaces only the content between the markers, on every run', async () => {
      // ARRANGE
      seed('AGENTS.md', 'top\n<!-- harness:begin -->\nold\n<!-- harness:end -->\nbottom\n');
      await go([block('new')]);
      // ACT
      await go([block('new')]);
      // ASSERT
      expect(read('AGENTS.md')).toBe('top\n<!-- harness:begin -->\n\nnew\n\n<!-- harness:end -->\nbottom\n');
    });

    it('uses hash markers for hook and ini files', async () => {
      // ARRANGE
      // ACT
      await go([{ kind: 'managedBlock', path: '.husky/pre-push', body: 'npm run verify', comment: 'hash' }]);
      // ASSERT
      const actual = read('.husky/pre-push');
      expect(actual).toBe('# harness:begin\nnpm run verify\n# harness:end\n');
    });
  });

  describe('writeFile', () => {
    it('makes a hook executable and any other file a plain one', async () => {
      // ARRANGE
      const actions: Action[] = [
        { kind: 'writeFile', path: '.husky/commit-msg', contents: 'exit 0\n', overwrite: true },
        { kind: 'writeFile', path: 'notes.txt', contents: 'x', overwrite: true },
      ];
      // ACT
      await go(actions);
      // ASSERT
      expect(statSync(join(cwd, '.husky/commit-msg')).mode & 0o777).toBe(0o755);
      expect(statSync(join(cwd, 'notes.txt')).mode & 0o777).toBe(0o644);
    });

    it('keeps a seeded file that already exists and overwrites a tool-owned one', async () => {
      // ARRANGE
      seed('seeded.txt', 'mine');
      seed('owned.txt', 'stale');
      const actions: Action[] = [
        { kind: 'writeFile', path: 'seeded.txt', contents: 'ours', overwrite: false },
        { kind: 'writeFile', path: 'owned.txt', contents: 'fresh', overwrite: true },
      ];
      // ACT
      await go(actions);
      // ASSERT
      expect(read('seeded.txt')).toBe('mine');
      expect(read('owned.txt')).toBe('fresh');
    });
  });

  describe('appendLines', () => {
    it('appends only the lines a file lacks and ends with one newline', async () => {
      // ARRANGE
      seed('.gitignore', 'node_modules/');
      // ACT
      await go([{ kind: 'appendLines', path: '.gitignore', lines: ['node_modules/', '.env', '.env'] }]);
      // ASSERT
      expect(read('.gitignore')).toBe('node_modules/\n.env\n');
    });
  });
});

describe('failure cases', () => {
  describe('mergeJson', () => {
    it('refuses to merge into invalid JSON and leaves the file alone', async () => {
      // ARRANGE
      seed('s.json', '{ nope');
      // ACT
      // ASSERT
      await expect(go([{ kind: 'mergeJson', path: 's.json', patch: { a: 1 } }])).rejects.toThrow(/not valid JSON/);
      expect(read('s.json')).toBe('{ nope');
    });
  });

  describe('managedBlock', () => {
    it('throws on an unpaired marker without touching the file', async () => {
      // ARRANGE
      seed('AGENTS.md', '<!-- harness:begin -->\nhalf\n');
      // ACT
      // ASSERT
      await expect(go([{ kind: 'managedBlock', path: 'AGENTS.md', body: 'x', comment: 'html' }])).rejects.toThrow(
        /unpaired/,
      );
      expect(read('AGENTS.md')).toBe('<!-- harness:begin -->\nhalf\n');
    });
  });
});

describe('edge cases', () => {
  describe('merge Actions', () => {
    it('writes nothing on dry run', async () => {
      // ARRANGE
      // ACT
      await go(
        [
          { kind: 'mergeJson', path: 's.json', patch: { a: 1 } },
          { kind: 'managedBlock', path: 'AGENTS.md', body: 'x', comment: 'html' },
        ],
        true,
      );
      // ASSERT
      const actual = existsSync(join(cwd, 's.json'));
      expect(actual).toBe(false);
      expect(existsSync(join(cwd, 'AGENTS.md'))).toBe(false);
    });
  });
});
