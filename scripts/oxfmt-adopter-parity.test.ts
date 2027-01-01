import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

interface Override {
  files: string[];
  options: Record<string, unknown>;
}

const SHIPPED_FOLDERS = ['packages/evals/evals/harness/testing/skills/**', 'packages/evals/evals/skills/**'];

const overrides = (): Override[] => JSON.parse(readFileSync('.oxfmtrc.json', 'utf8')).overrides ?? [];

const sortImportsOf = (folder: string): unknown =>
  overrides().find((override) => override.files.includes(folder))?.options.sortImports;

describe('success cases', () => {
  describe('root oxfmt config', () => {
    it.each(SHIPPED_FOLDERS)('sorts imports under %s as the oxfmt config init writes (sortImports {})', (folder) => {
      // ARRANGE
      const adopterSortImports = {};

      // ACT
      const sorted = sortImportsOf(folder);

      // ASSERT
      expect(sorted).toEqual(adopterSortImports);
    });
  });
});

describe('failure cases', () => {
  describe('root oxfmt config', () => {
    it('has no import sorting for a folder it does not ship', () => {
      // ARRANGE
      const folder = 'packages/evals/not-shipped/**';

      // ACT
      const sorted = sortImportsOf(folder);

      // ASSERT
      expect(sorted).toBeUndefined();
    });
  });
});

describe('edge cases', () => {
  describe('root oxfmt config', () => {
    it('keeps the rest of the repository on its own import order', () => {
      // ARRANGE
      const config = JSON.parse(readFileSync('.oxfmtrc.json', 'utf8'));

      // ACT
      const sorted = config.sortImports;

      // ASSERT
      expect(sorted).toBeUndefined();
    });
  });
});
