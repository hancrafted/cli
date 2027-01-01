import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

const read = (path: string): string => readFileSync(path, 'utf8');

const constantIn = (path: string, name: string): string | undefined =>
  new RegExp(`export const ${name} = '([^']+)'`).exec(read(path))?.[1];

const initVersion = constantIn('packages/init/src/integrations/eval.pure.ts', 'PROMPTFOO_VERSION');
const builtAgainst = constantIn(
  'packages/evals/evals/harness/promptfoo/promptfoo-version.pure.ts',
  'PROMPTFOO_BUILT_AGAINST',
);
const dependency = (JSON.parse(read('packages/evals/package.json')) as { devDependencies: Record<string, string> })
  .devDependencies.promptfoo;

describe('success cases', () => {
  describe('promptfoo version', () => {
    it('is one version: what init installs, what eval is built against and what the eval package depends on', () => {
      // ARRANGE
      const versions = [initVersion, builtAgainst, dependency?.replace(/^~/, '')];

      // ACT
      const distinct = new Set(versions);

      // ASSERT
      expect(distinct.size).toBe(1);
    });
  });
});

describe('failure cases', () => {
  describe('promptfoo version', () => {
    it('is a pinned x.y.z, not a range', () => {
      // ARRANGE
      const exact = /^\d+\.\d+\.\d+$/;

      // ACT
      const matches = [initVersion, builtAgainst].map((version) => exact.test(version ?? ''));

      // ASSERT
      expect(matches).toEqual([true, true]);
    });
  });
});

describe('edge cases', () => {
  describe('promptfoo version', () => {
    it('is a tilde range in the eval package, the way init writes it with save-prefix=~', () => {
      // ARRANGE
      const range = dependency;

      // ACT
      const tilde = range?.startsWith('~');

      // ASSERT
      expect(tilde).toBe(true);
    });
  });
});
