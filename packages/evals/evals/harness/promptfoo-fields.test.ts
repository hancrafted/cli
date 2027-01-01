import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

const harness = import.meta.dirname;
const READER_FOLDER = 'promptfoo';
const SOURCE_EXTENSIONS = ['.ts', '.mts', '.cts', '.tsx', '.js', '.mjs'];
const QUOTE = '[\'"`]';
const GAP = '\\s*\\??\\s*';
const GRADING = ['grading', 'Result'].join('');
const COMPONENTS = ['component', 'Results'].join('');
const FIELD_ACCESS = [
  `results${GAP}\\.${GAP}results`,
  `\\[\\s*${QUOTE}results${QUOTE}\\s*\\]${GAP}(?:\\.|\\[\\s*${QUOTE})\\s*results`,
  `\\b${GRADING}\\b`,
  `\\b${COMPONENTS}\\b`,
  `${QUOTE}\\s*grading\\s*${QUOTE}\\s*\\+`,
  `${QUOTE}\\s*component\\s*${QUOTE}\\s*\\+`,
  `\\[\\s*${QUOTE}(?:${GRADING}|${COMPONENTS})${QUOTE}\\s*\\]`,
  `\\{\\s*results\\s*:\\s*\\{\\s*results\\b`,
].join('|');
const FIELD_PATTERN = new RegExp(FIELD_ACCESS);

const sourceFiles = (folder: string): string[] =>
  readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(folder, entry.name);
    if (entry.isDirectory()) return entry.name === 'node_modules' ? [] : sourceFiles(full);
    return SOURCE_EXTENSIONS.includes(path.extname(entry.name)) ? [full] : [];
  });

const readingPromptfooFields = (files: readonly string[]): string[] =>
  files.filter((file) => FIELD_PATTERN.test(readFileSync(file, 'utf8'))).map((file) => path.relative(harness, file));

const outsideReader = (file: string): boolean => path.relative(harness, file).split(path.sep)[0] !== READER_FOLDER;

const probe = (name: string): string => path.join(harness, 'fixtures/field-probe', name);

describe('success cases', () => {
  it('keeps promptfoo output access paths inside promptfoo/, test files included', () => {
    // ARRANGE
    const files = sourceFiles(harness).filter(outsideReader);

    // ACT
    const offenders = readingPromptfooFields(files);

    // ASSERT
    expect(offenders).toEqual([]);
  });

  it('scans the core, so a clean result is not an empty walk', () => {
    // ARRANGE
    const core = path.join(harness, 'report.pure.ts');

    // ACT
    const scanned = sourceFiles(harness).filter(outsideReader);

    // ASSERT
    expect(scanned).toContain(core);
  });
});

describe('failure cases', () => {
  it.each(['reads-grading.txt', 'optional-chain.txt', 'bracket-access.txt', 'split-lines.txt', 'destructure.txt'])(
    'flags the access path in %s',
    (name) => {
      // ARRANGE
      const file = probe(name);

      // ACT
      const offenders = readingPromptfooFields([file]);

      // ASSERT
      expect(offenders).toEqual([path.relative(harness, file)]);
    },
  );
});

describe('edge cases', () => {
  it('lets a file inside promptfoo/ read the access paths', () => {
    // ARRANGE
    const reader = path.join(harness, READER_FOLDER, 'results-reader.pure.ts');

    // ACT
    const allowed = !outsideReader(reader);

    // ASSERT
    expect(allowed).toBe(true);
  });

  it('scans every TypeScript and JavaScript extension', () => {
    // ARRANGE
    const extensions = ['a.mts', 'a.cts', 'a.tsx', 'a.js', 'a.mjs', 'a.ts'];

    // ACT
    const scanned = extensions.map((name) => SOURCE_EXTENSIONS.includes(path.extname(name)));

    // ASSERT
    expect(scanned).toEqual(extensions.map(() => true));
  });
});
