import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const harness = import.meta.dirname;
const READER_FOLDER = 'promptfoo';
const FIELD_NAMES = [
  ['results', 'results'].join('.'),
  ['grading', 'Result'].join(''),
  ['component', 'Results'].join(''),
];

const sourceFiles = (folder: string): string[] =>
  readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(folder, entry.name);
    if (entry.isDirectory()) return entry.name === 'node_modules' ? [] : sourceFiles(full);
    return entry.name.endsWith('.ts') ? [full] : [];
  });

const readingPromptfooFields = (files: readonly string[]): string[] =>
  files
    .filter((file) => {
      const text = readFileSync(file, 'utf8');
      return FIELD_NAMES.some((name) => text.includes(name));
    })
    .map((file) => path.relative(harness, file));

const outsideReader = (file: string): boolean => path.relative(harness, file).split(path.sep)[0] !== READER_FOLDER;

describe('success cases', () => {
  it('keeps promptfoo output access paths inside promptfoo/, test files included', () => {
    // ARRANGE
    const files = sourceFiles(harness).filter(outsideReader);

    // ACT
    const offenders = readingPromptfooFields(files);

    // ASSERT
    expect(offenders).toEqual([]);
  });
});

describe('failure cases', () => {
  it('flags a file outside promptfoo/ that reads a grading field', () => {
    // ARRANGE
    const probeFolder = path.join(harness, 'fixtures/field-probe');
    const probe = path.join(probeFolder, 'reads-grading.txt');

    // ACT
    const offenders = readingPromptfooFields([probe]);

    // ASSERT
    expect(offenders).toEqual([path.relative(harness, probe)]);
  });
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
});
