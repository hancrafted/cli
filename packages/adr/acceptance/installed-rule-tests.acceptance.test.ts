import { existsSync, globSync, readFileSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { git, type Outcome, runHancrafted, temporaryFolder } from '../../../tooling/acceptance/hancrafted.ts';

const RELATIVE_IMPORT = /^(?:import\b|export\b|\}).*?['"](\.[^'"]+)['"]\)?;?$/gm;
const SHARED_HELPER = '.archgate/rule-context.testing.ts';

function project(): string {
  const folder = temporaryFolder();
  git(folder, 'init', '--quiet');
  return folder;
}

const sync = (folder: string, ...packs: readonly string[]): Outcome =>
  runHancrafted(['adr', 'sync', ...packs.flatMap((pack) => ['--pack', pack])], { cwd: folder });

const codeFiles = (folder: string): string[] => globSync('.archgate/**/*.ts', { cwd: folder }).toSorted();
const rulesOf = (files: readonly string[]): string[] => files.filter((file) => file.endsWith('.rules.ts'));
const testOf = (rule: string): string => rule.replace('.rules.ts', '.rules.test.ts');

function missingImports(folder: string): string[] {
  const isThere = (path: string): boolean =>
    ['', '.ts'].some((extension) => existsSync(join(folder, path + extension)));
  return codeFiles(folder).flatMap((file) =>
    Array.from(readFileSync(join(folder, file), 'utf8').matchAll(RELATIVE_IMPORT), ([, target]) => target)
      .filter((target) => !isThere(join(dirname(file), target)))
      .map((target) => `${file} imports ${target}`),
  );
}

describe('success cases', () => {
  it('installs each rule of every pack with a test, and every file that they import', () => {
    // ARRANGE
    const folder = project();

    // ACT
    const outcome = sync(folder, 'hmod', 'evl');

    // ASSERT
    const files = codeFiles(folder);
    expect(outcome.status).toBe(0);
    expect(rulesOf(files)).toContain('.archgate/adrs/EVL-001-skill-eval-layout.rules.ts');
    expect(files).toEqual(expect.arrayContaining(rulesOf(files).map(testOf)));
    expect(missingImports(folder)).toEqual([]);
  });
});

describe('failure cases', () => {
  it('notices each rule test that cannot start without the shared helper', () => {
    // ARRANGE
    const folder = project();
    sync(folder);
    const tests = rulesOf(codeFiles(folder)).map(testOf);

    // ACT
    rmSync(join(folder, SHARED_HELPER));

    // ASSERT
    expect(tests).not.toEqual([]);
    expect(missingImports(folder).toSorted()).toEqual(
      tests.map((file) => `${file} imports ../rule-context.testing`).toSorted(),
    );
  });
});

describe('edge cases', () => {
  it('installs every file that the rules of the core pack import when no other pack is chosen', () => {
    // ARRANGE
    const folder = project();

    // ACT
    const outcome = sync(folder);

    // ASSERT
    expect(outcome.status).toBe(0);
    expect(rulesOf(codeFiles(folder))).toContain('.archgate/adrs/HADR-001-adr-content.rules.ts');
    expect(missingImports(folder)).toEqual([]);
  });
});
