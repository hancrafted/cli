/// <reference path="../rules.d.ts" />

import { describe, expect, it } from 'vitest';

import { fakeRuleContext } from '../rule-context.testing';
import ruleSet, { problemsOf } from './ARCH-017-package-structure.rules';

const RULES_FILE = '.archgate/adrs/ARCH-017-package-structure.rules.ts';
const STORY = 'tidy-up';

const PACKAGE = [
  'packages/pool/package.json',
  'packages/pool/src/index.ts',
  'packages/pool/src/lease/grant.pure.ts',
  'packages/pool/acceptance/pool.acceptance.test.ts',
];
const TOOL = ['tooling/links/src/check-links.ts', 'tooling/links/acceptance/links.acceptance.test.ts'];

const brokenFolders = (paths: readonly string[]): string[] => problemsOf(paths, {}).map(({ file }) => file);

async function foldersThatTheRuleReports(paths: readonly string[]): Promise<(string | undefined)[]> {
  const { ctx, violations } = fakeRuleContext(Object.fromEntries(paths.map((path) => [path, ''])));
  await ruleSet.rules['package-structure'].check(ctx);
  return violations.map(({ file }) => file).filter((file) => file !== RULES_FILE);
}

describe('success cases', () => {
  it('passes a package and a tooling folder with only the required entries', async () => {
    // ARRANGE
    const paths = [...PACKAGE, ...TOOL];
    // ACT
    const actual = await foldersThatTheRuleReports(paths);
    // ASSERT
    expect(actual).toEqual([]);
  });

  it.each([
    'packages/pool/docs/reports/index.md',
    'packages/pool/GLOSSARY.md',
    'packages/pool/assets/kit/package.json',
    'packages/pool/skills/pool/SKILL.md',
    'packages/pool/packs/adrs/HADR-001.md',
    'packages/pool/README.md',
    'packages/pool/LICENSE',
    'packages/pool/.trivyignore',
    'packages/pool/src/contract.ts',
    'packages/pool/src/testing.ts',
    'packages/pool/src/main.ts',
    'packages/pool/src/assets.generated.ts',
    'packages/pool/src/lease/clock.testing.ts',
    'packages/pool/acceptance/support/setups.ts',
    'packages/pool/acceptance/cases/success/own/input/fixtures/src/testing/clock.ts',
    'packages/pool/acceptance/projects/shop/packages/cart/package.json',
    'tooling/links/package.json',
    'tooling/links/src/link-rules.pure.ts',
    'tooling/README.md',
    'packages/pool/.DS_Store',
  ])('passes the additional file %s', (path) => {
    // ARRANGE
    const paths = [...PACKAGE, ...TOOL, path];
    // ACT
    const actual = brokenFolders(paths);
    // ASSERT
    expect(actual).toEqual([]);
  });

  it('passes a package that holds only types without a suite', () => {
    // ARRANGE
    const paths = [
      'packages/words/package.json',
      'packages/words/src/index.ts',
      'packages/words/src/lib/port.types.ts',
    ];
    // ACT
    const actual = brokenFolders(paths);
    // ASSERT
    expect(actual).toEqual([]);
  });

  it('passes a listed folder that still breaks the structure', () => {
    // ARRANGE
    const paths = [...PACKAGE, 'packages/pool/fixtures/old.json'];
    // ACT
    const actual = problemsOf(paths, { [STORY]: ['packages/pool/fixtures'] });
    // ASSERT
    expect(actual).toEqual([]);
  });
});

describe('failure cases', () => {
  it('reports a new breach that the list does not hold', async () => {
    // ARRANGE
    const paths = [...PACKAGE, 'packages/pool/fixtures/old.json'];
    // ACT
    const actual = await foldersThatTheRuleReports(paths);
    // ASSERT
    expect(actual).toEqual(['packages/pool/fixtures']);
  });

  it.each([
    ['packages/pool/evals/run.ts', 'packages/pool/evals'],
    ['packages/pool/notes.md', 'packages/pool'],
    ['packages/pool/src/grant.pure.ts', 'packages/pool/src'],
    ['packages/pool/src/fixtures/records.json', 'packages/pool/src/fixtures'],
    ['packages/pool/src/lease/testing/clock.ts', 'packages/pool/src/lease/testing'],
    ['packages/pool/src/packages/inner/index.ts', 'packages/pool/src/packages'],
    ['packages/pool/src/inner/package.json', 'packages/pool/src/inner'],
    ['packages/pool/acceptance/setups.ts', 'packages/pool/acceptance'],
    ['packages/pool/acceptance/helpers/setups.ts', 'packages/pool/acceptance/helpers'],
    ['packages/pool/acceptance/fixtures/records.json', 'packages/pool/acceptance/fixtures'],
    ['packages/pool/acceptance/testing/clock.sh', 'packages/pool/acceptance/testing'],
    ['packages/pool/docs/fixtures/records.json', 'packages/pool/docs/fixtures'],
    ['tooling/links/check-links.ts', 'tooling/links'],
  ])('fails %s', (path, folder) => {
    // ARRANGE
    const paths = [...PACKAGE, ...TOOL, path];
    // ACT
    const actual = brokenFolders(paths);
    // ASSERT
    expect(actual).toEqual([folder]);
  });

  it.each([
    ['packages/pool/package.json', 'packages/pool/package.json'],
    ['packages/pool/acceptance/pool.acceptance.test.ts', 'packages/pool/acceptance'],
    ['tooling/links/src/check-links.ts', 'tooling/links/src'],
    ['tooling/links/acceptance/links.acceptance.test.ts', 'tooling/links/acceptance'],
  ])('fails a folder without %s', (path, missing) => {
    // ARRANGE
    const paths = [...PACKAGE, ...TOOL].filter((existing) => existing !== path);
    // ACT
    const actual = brokenFolders(paths);
    // ASSERT
    expect(actual).toEqual([missing]);
  });

  it('fails a listed folder that no longer breaks the structure, and names its Story', () => {
    // ARRANGE
    const openFolders = { [STORY]: ['packages/pool/fixtures'] };
    // ACT
    const actual = problemsOf(PACKAGE, openFolders);
    // ASSERT
    expect(actual).toEqual([
      {
        message:
          "'packages/pool/fixtures' no longer breaks the structure. Delete its entry below 'tidy-up' (ARCH-017 [package-structure]).",
        file: RULES_FILE,
      },
    ]);
  });
});

describe('edge cases', () => {
  it('fails a package without a suite whose only source file is its entry point', () => {
    // ARRANGE
    const paths = ['packages/words/package.json', 'packages/words/src/index.ts'];
    // ACT
    const actual = brokenFolders(paths);
    // ASSERT
    expect(actual).toEqual(['packages/words/acceptance']);
  });

  it('reports a folder with several wrong files once', () => {
    // ARRANGE
    const paths = [...PACKAGE, 'packages/pool/fixtures/a.json', 'packages/pool/fixtures/b.json'];
    // ACT
    const actual = brokenFolders(paths);
    // ASSERT
    expect(actual).toEqual(['packages/pool/fixtures']);
  });

  it('reports a new breach below a package with a listed folder', () => {
    // ARRANGE
    const paths = [...PACKAGE, 'packages/pool/fixtures/a.json', 'packages/pool/evals/run.ts'];
    // ACT
    const actual = problemsOf(paths, { [STORY]: ['packages/pool/fixtures'] }).map(({ file }) => file);
    // ASSERT
    expect(actual).toEqual(['packages/pool/evals']);
  });
});
