import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const harness = import.meta.dirname;
const SOURCE_EXTENSIONS = ['.ts', '.mts', '.cts', '.tsx', '.js', '.mjs'];
const ENTRY_POINTS = ['promptfoo/cli.ts', 'promptfoo/provider.ts', 'promptfoo/judge-provider.ts', 'phoenix/export.ts'];
const SETUP_FILE = 'strip-git-env.setup.ts';
const SCAN_FILE = 'environment-reads.test.ts';
const ALLOWED = [...ENTRY_POINTS, SETUP_FILE];
const QUOTE = '[\'"`]';
const GAP = '\\s*\\??\\s*';
const PROCESS_OBJECT = `(?:\\bglobalThis${GAP}(?:\\.|\\[\\s*${QUOTE})${GAP}|\\bglobal${GAP}\\.${GAP})?\\bprocess\\b(?:${QUOTE}\\s*\\])?`;
const ENVIRONMENT_READ = [
  `${PROCESS_OBJECT}${GAP}\\.${GAP}env\\b`,
  `${PROCESS_OBJECT}${GAP}\\[\\s*${QUOTE}env${QUOTE}\\s*\\]`,
  `\\{[^}]*\\benv\\b[^}]*\\}\\s*=\\s*${PROCESS_OBJECT}`,
  `(?:from\\s*|require\\(\\s*|import\\(\\s*)${QUOTE}(?:node:)?process${QUOTE}`,
  `\\bReflect\\.get\\(\\s*${PROCESS_OBJECT}`,
  `${PROCESS_OBJECT}\\s*\\[\\s*[A-Za-z_$]`,
  `=\\s*${PROCESS_OBJECT}\\s*[;,)]`,
].join('|');
const ENVIRONMENT_PATTERN = new RegExp(ENVIRONMENT_READ);

const relative = (file: string): string => path.relative(harness, file).split(path.sep).join('/');

const sourceFiles = (folder: string): string[] =>
  readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(folder, entry.name);
    if (entry.isDirectory()) return ['node_modules', 'fixtures'].includes(entry.name) ? [] : sourceFiles(full);
    return SOURCE_EXTENSIONS.includes(path.extname(entry.name)) && relative(full) !== SCAN_FILE ? [full] : [];
  });

const readingEnvironment = (files: readonly string[]): string[] =>
  files.filter((file) => ENVIRONMENT_PATTERN.test(readFileSync(file, 'utf8'))).map(relative);

const outsideEntryPoints = (file: string): boolean => !ALLOWED.includes(relative(file));

const probe = (name: string): string => path.join(harness, 'fixtures/env-probe', name);

describe('success cases', () => {
  it('reads the environment only in the four entry points and the vitest setup file', () => {
    // ARRANGE
    const files = sourceFiles(harness).filter(outsideEntryPoints);

    // ACT
    const offenders = readingEnvironment(files);

    // ASSERT
    expect(offenders).toEqual([]);
  });

  it('scans the core and the adapters, so a clean result is not an empty walk', () => {
    // ARRANGE
    const expected = ['cli-agent.ts', 'workspace.ts', 'launcher.ts', 'adapters/claude.ts', 'workspace.slow.test.ts'];

    // ACT
    const scanned = sourceFiles(harness).filter(outsideEntryPoints).map(relative);

    // ASSERT
    expect(scanned).toEqual(expect.arrayContaining(expected));
  });

  it('finds the reads the entry points make, so the pattern is not blind to this source', () => {
    // ARRANGE
    const readers = ['promptfoo/cli.ts', 'promptfoo/provider.ts', 'promptfoo/judge-provider.ts'];

    // ACT
    const found = readingEnvironment(readers.map((name) => path.join(harness, name)));

    // ASSERT
    expect(found).toEqual(readers);
  });
});

describe('failure cases', () => {
  it.each([
    'dot.txt',
    'optional-chain.txt',
    'bracket-env.txt',
    'destructure.txt',
    'destructure-multiline.txt',
    'global-this.txt',
    'global-this-bracket.txt',
    'node-process-import.txt',
    'alias.txt',
    'require-process.txt',
    'dynamic-import-process.txt',
    'reflect-get.txt',
    'computed-key.txt',
  ])('flags the environment read in %s', (name) => {
    // ARRANGE
    const file = probe(name);

    // ACT
    const offenders = readingEnvironment([file]);

    // ASSERT
    expect(offenders).toEqual([relative(file)]);
  });
});

describe('edge cases', () => {
  it('does not flag process members other than env', () => {
    // ARRANGE
    const file = probe('clean.txt');

    // ACT
    const offenders = readingEnvironment([file]);

    // ASSERT
    expect(offenders).toEqual([]);
  });

  it('names entry points and a setup file that exist', () => {
    // ARRANGE
    const named = ALLOWED.map((name) => path.join(harness, name));

    // ACT
    const missing = named.filter((file) => !existsSync(file)).map(relative);

    // ASSERT
    expect(missing).toEqual([]);
  });
});
