import {
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readlinkSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { nodePorts } from '@hancrafted/host';
import type { AbsolutePath, ProcessRequest } from '@hancrafted/kernel';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { summarize } from '../plan/summary.pure.ts';
import type { Action } from '../plan/plan.types.ts';
import { apply } from './apply.impure.ts';

let cwd: AbsolutePath;

let calls: ProcessRequest[];

let insideWorkTree: boolean;

beforeEach(() => {
  cwd = mkdtempSync(join(tmpdir(), 'harness-target-')) as AbsolutePath;
  calls = [];
  insideWorkTree = false;
});

afterEach(() => {
  rmSync(cwd, { recursive: true, force: true });
});

const ports = () => {
  const real = nodePorts();
  return {
    ...real,
    proc: {
      ...real.proc,
      run: async (request: ProcessRequest) => {
        calls.push(request);
        const inside = insideWorkTree && request.args[0] === 'rev-parse';
        return { code: 0, stdout: inside ? 'true\n' : '', stderr: '', milliseconds: 0 };
      },
    },
  };
};

const run = async (actions: Action[], dryRun = false): Promise<void> => {
  await apply(actions, ports(), { cwd, dryRun });
};

const gitInits = (): ProcessRequest[] => calls.filter((call) => call.command === 'git' && call.args[0] === 'init');

const abs = (relative: string): string => join(cwd, relative);

describe('success cases', () => {
  describe('apply — symlink', () => {
    const linkAction: Action = {
      kind: 'symlink',
      path: '.claude/rules/GEN-001.md',
      target: '../../.archgate/adrs/GEN-001.md',
    };

    const seedCanonical = (): void => {
      mkdirSync(abs('.archgate/adrs'), { recursive: true });
      writeFileSync(abs('.archgate/adrs/GEN-001.md'), '# canonical');
    };

    it('creates a REAL relative symlink, not a copied file', async () => {
      // ARRANGE
      seedCanonical();
      // ACT
      await run([linkAction]);
      // ASSERT
      const link = abs('.claude/rules/GEN-001.md');
      expect(lstatSync(link).isSymbolicLink()).toBe(true);
      expect(readlinkSync(link)).toBe('../../.archgate/adrs/GEN-001.md');
      expect(readFileSync(link, 'utf8')).toBe('# canonical');
    });

    it('keeps a regular file at the link path and stops, as adr sync does', async () => {
      // ARRANGE
      seedCanonical();
      mkdirSync(abs('.claude/rules'), { recursive: true });
      writeFileSync(abs('.claude/rules/GEN-001.md'), 'stale copied body');

      // ACT
      const attempt = run([linkAction]);

      // ASSERT
      await expect(attempt).rejects.toThrow(/GEN-001\.md is a file or folder, not a link/);
      expect(lstatSync(abs('.claude/rules/GEN-001.md')).isFile()).toBe(true);
    });
  });

  describe('apply — ensureGitRepo', () => {
    it('inits a git repo when the Target is not inside one (archgate needs a work tree)', async () => {
      // ARRANGE
      // ACT
      await run([]);
      // ASSERT
      const actual = gitInits();
      expect(actual).toHaveLength(1);
      expect(actual[0]?.cwd).toBe(cwd);
    });

    it('does not init under --dry-run — it only previews the intent', async () => {
      // ARRANGE
      // ACT
      await run([], true);
      // ASSERT
      const actual = gitInits();
      expect(actual).toEqual([]);
      expect(existsSync(abs('.git'))).toBe(false);
    });
  });

  describe('apply — dry-run touches nothing', () => {
    it('previews writeFile and symlink but writes neither', async () => {
      // ARRANGE
      const actions: Action[] = [
        { kind: 'writeFile', path: 'bundle/f.txt', contents: 'x', overwrite: true },
        { kind: 'symlink', path: '.claude/rules/GEN-001.md', target: '../../.archgate/adrs/GEN-001.md' },
      ];

      // ACT
      await run(actions, true);

      // ASSERT
      expect(existsSync(abs('bundle'))).toBe(false);
      expect(existsSync(abs('.claude/rules/GEN-001.md'))).toBe(false);

      const lines = summarize(actions);
      expect(lines.some((line) => line.includes('bundle'))).toBe(true);
      expect(lines.some((line) => line.includes('.claude/rules/GEN-001.md'))).toBe(true);
    });
  });
});

describe('failure cases', () => {
  describe('apply — symlink', () => {
    const linkAction: Action = {
      kind: 'symlink',
      path: '.claude/rules/GEN-001.md',
      target: '../../.archgate/adrs/GEN-001.md',
    };

    const seedCanonical = (): void => {
      mkdirSync(abs('.archgate/adrs'), { recursive: true });
      writeFileSync(abs('.archgate/adrs/GEN-001.md'), '# canonical');
    };

    it('fails loudly on a folder at the link path, never copying instead', async () => {
      // ARRANGE
      seedCanonical();
      mkdirSync(abs('.claude/rules/GEN-001.md'), { recursive: true });
      writeFileSync(abs('.claude/rules/GEN-001.md/inner.txt'), 'blocks the removal');
      // ACT
      const attempt = run([linkAction]);
      // ASSERT
      await expect(attempt).rejects.toThrow(/not a link/);
      expect(lstatSync(abs('.claude/rules/GEN-001.md')).isDirectory()).toBe(true);
    });

    it('aborts loudly when the link directory cannot be created, leaving no fallback file', async () => {
      // ARRANGE
      writeFileSync(abs('blocker'), 'i am a file');

      // ACT
      // ASSERT
      await expect(run([{ kind: 'symlink', path: 'blocker/GEN-001.md', target: '../x.md' }])).rejects.toThrow(
        /symlink .* failed/i,
      );

      expect(existsSync(abs('blocker/GEN-001.md'))).toBe(false);
      expect(readFileSync(abs('blocker'), 'utf8')).toBe('i am a file');
    });
  });
});

describe('edge cases', () => {
  describe('apply — symlink', () => {
    const linkAction: Action = {
      kind: 'symlink',
      path: '.claude/rules/GEN-001.md',
      target: '../../.archgate/adrs/GEN-001.md',
    };

    const seedCanonical = (): void => {
      mkdirSync(abs('.archgate/adrs'), { recursive: true });
      writeFileSync(abs('.archgate/adrs/GEN-001.md'), '# canonical');
    };

    it('is idempotent — a re-run replaces the link without EEXIST', async () => {
      // ARRANGE
      seedCanonical();

      // ACT
      await run([linkAction]);
      // ASSERT
      await expect(run([linkAction])).resolves.toBeUndefined();

      expect(lstatSync(abs('.claude/rules/GEN-001.md')).isSymbolicLink()).toBe(true);
    });
  });

  describe('apply — ensureGitRepo', () => {
    it('skips git init when the Target is already inside a work tree', async () => {
      // ARRANGE
      insideWorkTree = true;

      // ACT
      await run([]);

      // ASSERT
      expect(gitInits()).toEqual([]);
    });
  });
});
