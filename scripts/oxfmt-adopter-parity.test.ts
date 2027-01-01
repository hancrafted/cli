import { readFileSync } from 'node:fs';
import { matchesGlob } from 'node:path';

import { describe, expect, it } from 'vitest';

interface OxfmtConfig {
  readonly sortImports?: unknown;
  readonly overrides: readonly { readonly files: readonly string[]; readonly options: { sortImports?: unknown } }[];
}

const config = JSON.parse(readFileSync('.oxfmtrc.json', 'utf8')) as OxfmtConfig;

const sortImportsOf = (path: string): unknown =>
  config.overrides.findLast(({ files }) => files.some((pattern) => matchesGlob(path, pattern)))?.options.sortImports ??
  config.sortImports;

describe('success cases', () => {
  it.each(['packages/slots/src/index.ts', 'scripts/a.ts', 'skills/drive/scripts/a.ts', 'vitest.config.ts'])(
    'sorts the imports of %s as the oxfmt config that init writes',
    (path) => {
      // ARRANGE
      const adopterSortImports = {};
      // ACT
      const sorted = sortImportsOf(path);
      // ASSERT
      expect(sorted).toEqual(adopterSortImports);
    },
  );
});

describe('failure cases', () => {
  it('switches sorting off for no folder but the Acceptance suites', () => {
    // ARRANGE
    const suites = ['packages/*/acceptance/**', 'tooling/*/acceptance/**', 'tooling/acceptance/**'];
    // ACT
    const unsorted = config.overrides.filter(({ options }) => options.sortImports === false).flatMap((o) => o.files);
    // ASSERT
    expect(unsorted).toEqual(suites);
  });
});

describe('edge cases', () => {
  it.each(['packages/slots/acceptance/slot-init.acceptance.test.ts', 'tooling/acceptance/cases.ts'])(
    'leaves the locked file %s in its order',
    (path) => {
      // ARRANGE
      const off = false;
      // ACT
      const sorted = sortImportsOf(path);
      // ASSERT
      expect(sorted).toBe(off);
    },
  );
});
