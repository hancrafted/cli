import {
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readlinkSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { nodePorts } from '@hancrafted/host';
import type { AbsolutePath } from '@hancrafted/kernel';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type { Action } from '../plan/plan.types.ts';
import { apply } from './apply.impure.ts';

let cwd: AbsolutePath;

beforeEach(() => {
  cwd = mkdtempSync(join(tmpdir(), 'harness-existing-')) as AbsolutePath;
  mkdirSync(join(cwd, '.git'));
});

afterEach(() => {
  rmSync(cwd, { recursive: true, force: true });
});

const go = async (actions: Action[]): Promise<void> => {
  const real = nodePorts();
  const proc = { ...real.proc, run: async () => ({ code: 0, stdout: '', stderr: '', milliseconds: 0 }) };
  await apply(actions, {
    ports: { ...real, proc },
    cwd,
    defaultBranch: 'main',
    interrupted: () => false,
    log: () => undefined,
  });
};

const read = (path: string): string => readFileSync(join(cwd, path), 'utf8');

const seed = (path: string, text: string): void => {
  mkdirSync(join(cwd, path, '..'), { recursive: true });
  writeFileSync(join(cwd, path), text);
};

const BOM = '﻿';

describe('success cases', () => {
  describe('a project file in CRLF', () => {
    it('keeps CRLF when the managed block is added to the file', async () => {
      // ARRANGE
      seed('AGENTS.md', '# Guide\r\n\r\nmine\r\n');
      // ACT
      await go([{ kind: 'managedBlock', path: 'AGENTS.md', body: 'rules', comment: 'html' }]);
      // ASSERT
      expect(read('AGENTS.md')).toBe(
        '# Guide\r\n\r\nmine\r\n\r\n<!-- harness:begin -->\r\n\r\nrules\r\n\r\n<!-- harness:end -->\r\n',
      );
    });

    it('keeps CRLF when the managed block is replaced in the file', async () => {
      // ARRANGE
      seed('.npmrc', 'a=1\r\n\r\n# harness:begin\r\nsave-prefix=^\r\n# harness:end\r\nb=2\r\n');
      // ACT
      await go([{ kind: 'managedBlock', path: '.npmrc', body: 'save-prefix=~', comment: 'hash' }]);
      // ASSERT
      expect(read('.npmrc')).toBe('a=1\r\n\r\n# harness:begin\r\nsave-prefix=~\r\n# harness:end\r\nb=2\r\n');
    });

    it('keeps CRLF when lines are appended to the file', async () => {
      // ARRANGE
      seed('.gitignore', 'dist/\r\n');
      // ACT
      await go([{ kind: 'appendLines', path: '.gitignore', lines: ['.env'] }]);
      // ASSERT
      expect(read('.gitignore')).toBe('dist/\r\n.env\r\n');
    });

    it('keeps CRLF, the indent and the BOM when scripts are merged into package.json', async () => {
      // ARRANGE
      seed('package.json', `${BOM}{\r\n    "name": "x"\r\n}\r\n`);
      // ACT
      await go([{ kind: 'mergePackageJson', patch: { scripts: { test: 'vitest run' } } }]);
      // ASSERT
      expect(read('package.json')).toBe(
        `${BOM}{\r\n    "name": "x",\r\n    "scripts": {\r\n        "test": "vitest run"\r\n    }\r\n}\r\n`,
      );
    });

    it('keeps CRLF, the BOM and the indent when a JSON patch is merged into the file', async () => {
      // ARRANGE
      seed('.claude/settings.json', `${BOM}{\r\n    "a": 1\r\n}\r\n`);
      // ACT
      await go([{ kind: 'mergeJson', path: '.claude/settings.json', patch: { b: 2 } }]);
      // ASSERT
      expect(read('.claude/settings.json')).toBe(`${BOM}{\r\n    "a": 1,\r\n    "b": 2\r\n}\r\n`);
    });
  });
});

describe('failure cases', () => {
  describe('a write-unless-exists path', () => {
    it('keeps a dangling symlink there and writes nothing through it', async () => {
      // ARRANGE
      symlinkSync('missing-target.json', join(cwd, 'tsconfig.json'));
      // ACT
      await go([{ kind: 'writeFile', path: 'tsconfig.json', contents: '{}\n', overwrite: false }]);
      // ASSERT
      expect(lstatSync(join(cwd, 'tsconfig.json')).isSymbolicLink()).toBe(true);
      expect(readlinkSync(join(cwd, 'tsconfig.json'))).toBe('missing-target.json');
    });
  });
});

describe('edge cases', () => {
  describe('line endings below .agents/skills', () => {
    it('folds CRLF only in a skill folder the run installed, not in one the project already had', async () => {
      // ARRANGE
      seed(
        'skills-lock.json',
        JSON.stringify({ version: 2, skills: { mine: { sourceType: 'github' }, fresh: { sourceType: 'github' } } }),
      );
      seed('.agents/skills/mine/SKILL.md', 'a\r\nb\r\n');
      const real = nodePorts();
      const proc = {
        ...real.proc,
        run: async ({ command }: { command: string }) => {
          if (command === 'npx') seed('.agents/skills/fresh/SKILL.md', 'a\r\nb\r\n');
          return { code: 0, stdout: '', stderr: '', milliseconds: 0 };
        },
      };
      const actions: Action[] = [
        { kind: 'runCommand', command: 'npx', args: ['skills', 'experimental_install'] },
        { kind: 'normalizeLineEndings', dir: '.agents/skills' },
      ];
      // ACT
      await apply(actions, {
        ports: { ...real, proc },
        cwd,
        defaultBranch: 'main',
        interrupted: () => false,
        log: () => undefined,
      });
      // ASSERT
      expect(read('.agents/skills/mine/SKILL.md')).toBe('a\r\nb\r\n');
      expect(read('.agents/skills/fresh/SKILL.md')).toBe('a\nb\n');
    });
  });
});
