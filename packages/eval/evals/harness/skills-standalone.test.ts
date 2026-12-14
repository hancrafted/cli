import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const skillsFolder = path.resolve(import.meta.dirname, '../../skills');
const WORKSPACE_IMPORT = /from\s+['"](@hancrafted\/[^'"]+)['"]/g;

const sourcesBelow = (folder: string): string[] =>
  readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(folder, entry.name);
    if (entry.isDirectory()) return sourcesBelow(file);
    return entry.name.endsWith('.ts') ? [file] : [];
  });

const workspaceImports = (file: string): string[] =>
  [...readFileSync(file, 'utf8').matchAll(WORKSPACE_IMPORT)].map(
    (match) => `${path.relative(skillsFolder, file)}: ${match[1]}`,
  );

describe('success cases', () => {
  describe('skill sources', () => {
    it('import no workspace package, so an adopter can run a skill script test without the monorepo', () => {
      // ARRANGE
      const files = sourcesBelow(skillsFolder);

      // ACT
      const imports = files.flatMap(workspaceImports);

      // ASSERT
      expect(files.length).toBeGreaterThan(0);
      expect(imports).toEqual([]);
    });
  });
});

describe('failure cases', () => {
  describe('workspaceImports', () => {
    it('finds a workspace package import in a source file', () => {
      // ARRANGE
      const text = "import { nodePorts } from '@hancrafted/host';";

      // ACT
      const found = [...text.matchAll(WORKSPACE_IMPORT)].map((match) => match[1]);

      // ASSERT
      expect(found).toEqual(['@hancrafted/host']);
    });
  });
});

describe('edge cases', () => {
  describe('workspaceImports', () => {
    it('ignores a node builtin and a relative import', () => {
      // ARRANGE
      const text = "import { spawn } from 'node:child_process';\nimport { x } from './x.ts';";

      // ACT
      const found = [...text.matchAll(WORKSPACE_IMPORT)];

      // ASSERT
      expect(found).toEqual([]);
    });
  });
});
