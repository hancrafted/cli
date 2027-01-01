import type { AbsolutePath } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';

import { suiteFolder } from './suite-folder.pure.ts';

const repo = '/repo' as AbsolutePath;
const privateFakeCli = '/repo/evals/skills/fake-cli';
const harnessSmoke = '/repo/evals/harness/smoke';
const refine = '/repo/evals/skills/refine';
const configured =
  (...folders: string[]) =>
  (folder: AbsolutePath): boolean =>
    folders.includes(folder);

describe('success cases', () => {
  it('routes a suite to its folder under evals/skills', () => {
    // ARRANGE
    const hasConfig = configured(refine);

    // ACT
    const folder = suiteFolder(repo, 'refine', hasConfig);

    // ASSERT
    expect(folder).toBe(refine);
  });

  it('routes fake-cli to the harness smoke suite when the repo has no private fake-cli suite', () => {
    // ARRANGE
    const hasConfig = configured(harnessSmoke);

    // ACT
    const folder = suiteFolder(repo, 'fake-cli', hasConfig);

    // ASSERT
    expect(folder).toBe(harnessSmoke);
  });
});

describe('failure cases', () => {
  it('names the evals/skills folder of fake-cli when neither suite has a config', () => {
    // ARRANGE
    const hasConfig = configured();

    // ACT
    const folder = suiteFolder(repo, 'fake-cli', hasConfig);

    // ASSERT
    expect(folder).toBe(privateFakeCli);
  });

  it('never routes another suite to the harness smoke suite', () => {
    // ARRANGE
    const hasConfig = configured(harnessSmoke);

    // ACT
    const folder = suiteFolder(repo, 'refine', hasConfig);

    // ASSERT
    expect(folder).toBe(refine);
  });
});

describe('edge cases', () => {
  it('prefers a private fake-cli suite under evals/skills over the harness smoke suite', () => {
    // ARRANGE
    const hasConfig = configured(privateFakeCli, harnessSmoke);

    // ACT
    const folder = suiteFolder(repo, 'fake-cli', hasConfig);

    // ASSERT
    expect(folder).toBe(privateFakeCli);
  });
});
