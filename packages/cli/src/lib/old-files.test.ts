import { describe, expect, it } from 'vitest';

import { sectionsFromOldFile } from './old-files.pure.ts';

const ALL = ['hancraftedVersion', 'project', 'adr', 'init', 'slots', 'verify', 'evals'];
const lint = { name: 'lint', command: 'npm', args: ['run', 'lint'] };

const stepsOf = (extraVerifySteps: unknown): unknown => sectionsFromOldFile({ extraVerifySteps }, ['verify']).verify;

describe('success cases', () => {
  it('gives every old key its new name and section', () => {
    // ARRANGE
    const old = {
      hancraftedVersion: '1.2.3',
      baseBranch: 'main',
      docsGlobs: ['*.md'],
      docsFolders: ['docs/'],
      zoneGlobs: { shop: { globs: ['src/**'], allow: ['kernel'], gate: true, pure: false } },
      adrPacks: ['typescript'],
      integrations: ['markdown-harness', 'eval', 'eval-manual', 'husky'],
      oxlintRules: ['a/b'],
      ciBinary: 'pinned',
      slots: 'on',
      hooks: ['pre-commit', 'pre-push'],
      testBudgetMilliseconds: 5,
      buildScript: 'build',
      buildGlobs: ['src/**'],
      mutationMinScore: 80,
      mutationTimeBudgetSeconds: 60,
      extraVerifySteps: [lint],
    };
    // ACT
    const actual = sectionsFromOldFile(old, ALL);
    // ASSERT
    expect(actual).toEqual({
      hancraftedVersion: '1.2.3',
      project: {
        baseBranch: 'main',
        documentFiles: ['*.md'],
        documentFolders: ['docs/'],
        zones: { shop: { files: ['src/**'], mayImport: ['kernel'], mayUseNode: true, pure: false } },
      },
      adr: { packs: ['typescript'] },
      init: { integrations: ['markdown', 'evals', 'evals-manual', 'husky'], lintRules: ['a/b'], ciBinary: 'pinned' },
      slots: { enabled: true },
      verify: {
        gitHooks: { 'pre-commit': 'commit', 'pre-push': 'push' },
        testBudgetMilliseconds: 5,
        build: { script: 'build', inputFiles: ['src/**'] },
        mutation: { minScorePercent: 80, timeBudgetSeconds: 60 },
        steps: {
          lint: {
            command: 'npm',
            args: ['run', 'lint'],
            lane: 'code',
            runsIn: [{ plan: 'all' }, { plan: 'push' }],
          },
        },
      },
    });
  });

  it.each([[null], [undefined]])('gives no build for the build script %s', (buildScript) => {
    // ARRANGE
    const old = { buildScript, buildGlobs: ['src/**'] };
    // ACT
    const actual = sectionsFromOldFile(old, ['verify']);
    // ASSERT
    expect(actual).toEqual({});
  });

  it('joins the entries of one name into one step that runs in more than one place', () => {
    // ARRANGE
    const entries = [
      { ...lint, plans: ['all'], phase: 2 },
      { ...lint, plans: ['push'], phase: 1 },
    ];
    // ACT
    const actual = stepsOf(entries);
    // ASSERT
    const runsIn = [
      { plan: 'all', phase: 2 },
      { plan: 'push', phase: 1 },
    ];
    expect(actual).toEqual({ steps: { lint: { command: 'npm', args: ['run', 'lint'], lane: 'code', runsIn } } });
  });

  it('starts entries of one name with different commands through env, each with its own arguments', () => {
    // ARRANGE
    const entries = [
      { ...lint, plans: ['all'] },
      { name: 'lint', command: 'sh', args: ['lint.sh'], plans: ['push'] },
    ];
    // ACT
    const actual = stepsOf(entries) as { steps: { lint: { command: string; runsIn: unknown } } };
    // ASSERT
    expect([actual.steps.lint.command, actual.steps.lint.runsIn]).toEqual([
      'env',
      [
        { plan: 'all', args: ['npm', 'run', 'lint'] },
        { plan: 'push', args: ['sh', 'lint.sh'] },
      ],
    ]);
  });
});

describe('failure cases', () => {
  it('keeps a wrong value, so that the check of its section refuses it', () => {
    // ARRANGE
    const old = { adrPacks: 'typescript', slots: 3, zoneGlobs: [], extraVerifySteps: 'lint' };
    // ACT
    const actual = sectionsFromOldFile(old, ['adr', 'slots', 'project', 'verify']);
    // ASSERT
    expect(actual).toEqual({
      adr: { packs: 'typescript' },
      slots: { enabled: 3 },
      project: { zones: [] },
      verify: { steps: 'lint' },
    });
  });
});

describe('edge cases', () => {
  it('leaves out a section that the old file does not set or that nobody asked for', () => {
    // ARRANGE
    const old = { adrPacks: ['typescript'], slots: 'on' };
    // ACT
    const actual = sectionsFromOldFile(old, ['slots', 'verify', 'markdown']);
    // ASSERT
    expect(actual).toEqual({ slots: { enabled: true } });
  });

  it('gives a second step of one name its own id when the two differ in more than their place', () => {
    // ARRANGE
    const entries = [lint, { ...lint, lane: 'docs' }];
    // ACT
    const actual = stepsOf(entries) as { steps: object };
    // ASSERT
    expect(Object.keys(actual.steps)).toEqual(['lint', 'lint#2']);
  });
});
