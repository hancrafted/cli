import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';

import { afterAll, describe, expect, it } from 'vitest';

const repository = resolve(import.meta.dirname, '..');
const oxlint = join(repository, 'node_modules/oxlint/bin/oxlint');
const plugin = join(repository, 'scripts/oxlint-import-rules.ts');
const scratch = mkdtempSync(join(tmpdir(), 'import-rules-'));
afterAll(() => rmSync(scratch, { recursive: true, force: true }));

const PATH_RULE = 'no-path-resolve';
const SKILL_RULE = 'no-cross-skill-import';

function lint(rule: string, file: string, source: string): string {
  const config = join(scratch, 'oxlintrc.json');
  const probe = join(scratch, file);
  mkdirSync(dirname(probe), { recursive: true });
  writeFileSync(config, JSON.stringify({ jsPlugins: [plugin], rules: { [`hancrafted-imports/${rule}`]: 'error' } }));
  writeFileSync(probe, source);
  const run = spawnSync(process.execPath, [oxlint, '-c', config, probe], { encoding: 'utf8' });
  return run.stdout + run.stderr;
}

describe('success cases', () => {
  describe(PATH_RULE, () => {
    it('passes the node:path functions that read no working directory', () => {
      // ARRANGE
      const source = "import path from 'node:path';\nexport const joined = path.join('a', path.basename('b/c'));\n";
      // ACT
      const output = lint(PATH_RULE, 'probe.ts', source);
      // ASSERT
      expect(output).not.toContain(PATH_RULE);
    });
  });

  describe(SKILL_RULE, () => {
    it('passes a skill script that imports a file of its own skill', () => {
      // ARRANGE
      const source = "import { home } from '../lib/home.ts';\nexport const here = home;\n";
      // ACT
      const output = lint(SKILL_RULE, 'packages/evals/evals/harness/testing/skills/refine/scripts/phase.ts', source);
      // ASSERT
      expect(output).not.toContain(SKILL_RULE);
    });
  });
});

describe('failure cases', () => {
  describe(PATH_RULE, () => {
    it.each([
      ['a default import', "import path from 'node:path';\nexport const where = path.resolve('a');\n"],
      ['a namespace import', "import * as p from 'path';\nexport const where = p.resolve('a');\n"],
      ['a posix member', "import path from 'node:path';\nexport const where = path.posix.resolve('a');\n"],
      ['a named posix import', "import { posix } from 'node:path';\nexport const where = posix.resolve('a');\n"],
      ['a computed member', "import path from 'node:path';\nexport const where = path['resolve']('a');\n"],
      [
        'a destructured binding',
        "import path from 'node:path';\nconst { resolve } = path;\nexport const where = resolve('a');\n",
      ],
      [
        'a named import from path/posix',
        "import { resolve } from 'node:path/posix';\nexport const where = resolve('a');\n",
      ],
      ['an alias', "import path from 'node:path';\nconst p = path;\nexport const where = p.resolve('a');\n"],
      ['an awaited dynamic import', "export const where = (await import('node:path')).resolve('a');\n"],
      [
        'a destructured dynamic import',
        "const { resolve } = await import('node:path');\nexport const where = resolve('a');\n",
      ],
      ['Reflect.get', "import path from 'node:path';\nexport const where = Reflect.get(path, 'resolve')('a');\n"],
    ])('refuses path.resolve reached through %s', (_case, source) => {
      // ARRANGE
      const file = 'probe.ts';
      // ACT
      const output = lint(PATH_RULE, file, source);
      // ASSERT
      expect(output).toContain(PATH_RULE);
    });
  });

  describe(SKILL_RULE, () => {
    it.each([
      ['a static import', "import { home } from '../../drive/scripts/home.ts';\nexport const there = home;\n"],
      ['a re-export', "export { home } from '../../drive/scripts/home.ts';\n"],
      ['a dynamic import', "export const there = await import('../../drive/scripts/home.ts');\n"],
      ['a template-literal dynamic import', 'export const there = await import(`../../drive/scripts/home.ts`);\n'],
      ['a type-only import', "import type { Home } from '../../drive/scripts/home.ts';\nexport type There = Home;\n"],
    ])('refuses a skill script that reaches another skill through %s', (_case, source) => {
      // ARRANGE
      const file = 'packages/evals/evals/harness/testing/skills/refine/scripts/phase.ts';
      // ACT
      const output = lint(SKILL_RULE, file, source);
      // ASSERT
      expect(output).toContain(SKILL_RULE);
    });
  });
});

describe('edge cases', () => {
  describe(PATH_RULE, () => {
    it('lets a resolve method of another object pass', () => {
      // ARRANGE
      const source = "import path from 'node:path';\nexport const done = Promise.resolve(path.sep);\n";
      // ACT
      const output = lint(PATH_RULE, 'probe.ts', source);
      // ASSERT
      expect(output).not.toContain(PATH_RULE);
    });
  });

  describe(SKILL_RULE, () => {
    it('leaves a file outside the skills folder free to import a skill', () => {
      // ARRANGE
      const source = "import { home } from '../skills/refine/scripts/home.ts';\nexport const there = home;\n";
      // ACT
      const output = lint(SKILL_RULE, 'packages/evals/evals/probe.ts', source);
      // ASSERT
      expect(output).not.toContain(SKILL_RULE);
    });
  });
});
