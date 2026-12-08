import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const EVALS = path.join(import.meta.dirname, '..');
const IMPORT = /(?:from|import)\s*\(?\s*['"]([^'"]+)['"]/g;

function sources(folder: string): string[] {
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(folder, entry.name);
    if (entry.isDirectory()) return entry.name === 'node_modules' ? [] : sources(full);
    return entry.name.endsWith('.ts') && entry.name !== 'runner-swap.test.ts' ? [full] : [];
  });
}

const NOT_SCANNED = ['runners', 'tracing'];

function scannedFolders(evalsRoot: string): string[] {
  return readdirSync(evalsRoot, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && !entry.name.startsWith('.') && !NOT_SCANNED.includes(entry.name))
    .map((entry) => entry.name);
}

function importsOf(file: string): string[] {
  return [...readFileSync(file, 'utf8').matchAll(IMPORT)].map(([, specifier]) => specifier);
}

function runnerImports(folder: string, evalsRoot: string): string[] {
  return sources(folder).flatMap((file) =>
    importsOf(file)
      .filter(
        (specifier) =>
          specifier.startsWith('.') &&
          path.resolve(path.dirname(file), specifier).startsWith(path.join(evalsRoot, 'runners')),
      )
      .concat(importsOf(file).filter((specifier) => specifier === 'promptfoo' || specifier.startsWith('promptfoo/')))
      .map((specifier) => `${path.relative(evalsRoot, file)} imports ${specifier}`),
  );
}

describe('runner swap: the core does not depend on the promptfoo adapter', () => {
  describe('success cases', () => {
    it.each(scannedFolders(EVALS))('evals/%s imports nothing from evals/runners or promptfoo', (folder) => {
      // ARRANGE
      const expected: string[] = [];

      // ACT
      const offenders = runnerImports(path.join(EVALS, folder), EVALS);

      // ASSERT
      expect(offenders).toEqual(expected);
    });
  });

  describe('failure cases', () => {
    it('does see an import of the runner or promptfoo, so a clean result means something', () => {
      // ARRANGE
      const root = mkdtempSync(path.join(tmpdir(), 'swap-test-'));
      mkdirSync(path.join(root, 'core'));
      writeFileSync(
        path.join(root, 'core/bad.ts'),
        "import { run } from '../runners/provider.ts';\nimport 'promptfoo';\n",
      );

      // ACT
      const offenders = runnerImports(path.join(root, 'core'), root);
      rmSync(root, { recursive: true, force: true });

      // ASSERT
      expect(offenders).toEqual(['core/bad.ts imports ../runners/provider.ts', 'core/bad.ts imports promptfoo']);
    });
  });

  describe('edge cases', () => {
    it('scans every folder under evals except the runners and tracing, so suites added later are covered', () => {
      // ARRANGE
      const root = mkdtempSync(path.join(tmpdir(), 'swap-folders-'));
      for (const folder of ['core', 'refine', 'runners', 'tracing', '.promptfoo']) mkdirSync(path.join(root, folder));

      // ACT
      const folders = scannedFolders(root);
      rmSync(root, { recursive: true, force: true });

      // ASSERT
      expect(folders.sort()).toEqual(['core', 'refine']);
    });

    it('checks every source file, not an empty folder', () => {
      // ACT
      const count = sources(path.join(EVALS, 'core')).length;

      // ASSERT
      expect(count).toBeGreaterThan(10);
    });
  });
});
