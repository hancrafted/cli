import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const harness = import.meta.dirname;
const OWNER = 'results-folder.ts';
const NAMED = /promptfoo\.json|traces\.json|report\.md|['"`]results['"`]|\bTraceStore\b|\blatestRunId\b/;

const sourceFiles = (folder: string): string[] =>
  readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(folder, entry.name);
    if (entry.isDirectory()) return entry.name === 'fixtures' || entry.name === 'node_modules' ? [] : sourceFiles(full);
    return entry.name.endsWith('.ts') && !entry.name.includes('.test.') ? [full] : [];
  });

const flagged = (text: string): boolean => NAMED.test(text);

const naming = (files: readonly string[]): string[] =>
  files.filter((file) => NAMED.test(readFileSync(file, 'utf8'))).map((file) => path.relative(harness, file));

describe('success cases', () => {
  it('names the run folder layout and the three result files in the Results folder module only', () => {
    // ARRANGE
    const files = sourceFiles(harness);

    // ACT
    const offenders = naming(files).filter((file) => file !== OWNER);

    // ASSERT
    expect(offenders).toEqual([]);
  });

  it('scans the entry points, so a clean result is not an empty walk', () => {
    // ARRANGE
    const entry = path.join(harness, 'promptfoo/cli.ts');

    // ACT
    const scanned = sourceFiles(harness);

    // ASSERT
    expect(scanned).toContain(entry);
    expect(naming(scanned)).toContain(OWNER);
  });
});

describe('failure cases', () => {
  it.each(["'promptfoo.json'", '`${folder}/traces.json`', "path.join(root, 'results')", 'interface TraceStore {}'])(
    'flags %s',
    (text) => {
      // ARRANGE
      const source = `const x = ${text};`;

      // ACT
      const found = flagged(source);

      // ASSERT
      expect(found).toBe(true);
    },
  );
});

describe('edge cases', () => {
  it('leaves test files and fixtures out of the scan', () => {
    // ARRANGE
    const probe = path.join(harness, 'fixtures');

    // ACT
    const scanned = sourceFiles(harness).filter((file) => file.startsWith(probe) || file.includes('.test.'));

    // ASSERT
    expect(scanned).toEqual([]);
  });
});
