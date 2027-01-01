import { readdirSync, readFileSync } from 'node:fs';
import { builtinModules } from 'node:module';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

const skillsFolder = path.resolve(import.meta.dirname, 'testing/skills');
const SPECIFIER = /(?:\bfrom|\bimport|\brequire)\s*\(?\s*['"]([^'"]+)['"]/g;
const PROVIDED_PACKAGES = new Set(['vitest']);

const sourcesBelow = (folder: string): string[] =>
  readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(folder, entry.name);
    if (entry.isDirectory()) return sourcesBelow(file);
    return entry.name.endsWith('.ts') ? [file] : [];
  });

const isNodeBuiltin = (specifier: string): boolean =>
  specifier.startsWith('node:') || builtinModules.includes(specifier.split('/')[0] ?? specifier);

const insideFolder = (folder: string, file: string): boolean => {
  const relative = path.relative(folder, file);
  return relative !== '' && !relative.startsWith('..') && !path.isAbsolute(relative);
};

const skillOf = (file: string): string => path.relative(skillsFolder, file).split(path.sep)[0] ?? '';

const escapes = (file: string, text: string): string[] =>
  [...text.matchAll(SPECIFIER)].flatMap((match) => {
    const specifier = match[1] ?? '';
    if (isNodeBuiltin(specifier) || PROVIDED_PACKAGES.has(specifier)) return [];
    const own = path.join(skillsFolder, skillOf(file));
    const resolved = specifier.startsWith('.') ? path.resolve(path.dirname(file), specifier) : undefined;
    if (resolved !== undefined && insideFolder(own, resolved)) return [];
    return [`${path.relative(skillsFolder, file)}: ${specifier}`];
  });

describe('success cases', () => {
  describe('skill sources', () => {
    it('import only files inside their own skill folder, so an adopter can run a skill script test without the monorepo', () => {
      // ARRANGE
      const files = sourcesBelow(skillsFolder);

      // ACT
      const found = files.flatMap((file) => escapes(file, readFileSync(file, 'utf8')));

      // ASSERT
      expect(files.length).toBeGreaterThan(0);
      expect(found).toEqual([]);
    });
  });
});

describe('failure cases', () => {
  const file = path.join(skillsFolder, 'refine/scripts/x.test.ts');

  describe('escapes', () => {
    it('finds a workspace package import', () => {
      // ARRANGE
      const text = "import { nodePorts } from '@hancrafted/host';";

      // ACT
      const found = escapes(file, text);

      // ASSERT
      expect(found).toEqual(['refine/scripts/x.test.ts: @hancrafted/host']);
    });

    it('finds a relative import that leaves the skill folder', () => {
      // ARRANGE
      const text = "import { isRecord } from '../../../evals/harness/guards.pure.ts';";

      // ACT
      const found = escapes(file, text);

      // ASSERT
      expect(found).toEqual(['refine/scripts/x.test.ts: ../../../evals/harness/guards.pure.ts']);
    });

    it('finds a side-effect import, a dynamic import and a re-export that leave the skill folder', () => {
      // ARRANGE
      const text = [
        "import '../../other/setup.ts';",
        "const loaded = await import('../../other/lazy.ts');",
        "export { x } from '../../other/x.ts';",
      ].join('\n');

      // ACT
      const found = escapes(file, text);

      // ASSERT
      expect(found).toHaveLength(3);
    });

    it('finds a relative import into a sibling skill', () => {
      // ARRANGE
      const text = "import { x } from '../../other/x.ts';";

      // ACT
      const found = escapes(file, text);

      // ASSERT
      expect(found).toEqual(['refine/scripts/x.test.ts: ../../other/x.ts']);
    });
  });
});

describe('edge cases', () => {
  const file = path.join(skillsFolder, 'refine/scripts/x.test.ts');

  describe('escapes', () => {
    it('allows a node builtin, vitest and a file inside the skill folder', () => {
      // ARRANGE
      const text = [
        "import { spawn } from 'node:child_process';",
        "import { join } from 'path';",
        "import { it } from 'vitest';",
        "import { x } from './x.ts';",
        "import '../assets/setup.ts';",
        "const lazy = await import('../references/lazy.ts');",
      ].join('\n');

      // ACT
      const found = escapes(file, text);

      // ASSERT
      expect(found).toEqual([]);
    });

    it('finds a package that an adopter may not have installed', () => {
      // ARRANGE
      const text = "import { z } from 'zod';";

      // ACT
      const found = escapes(file, text);

      // ASSERT
      expect(found).toEqual(['refine/scripts/x.test.ts: zod']);
    });
  });
});
