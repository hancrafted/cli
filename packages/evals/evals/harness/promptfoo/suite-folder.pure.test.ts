import type { AbsolutePath } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';

import { missingSuiteText, suiteFolder } from './suite-folder.pure.ts';

const repo = '/repo' as AbsolutePath;
const byDefault = { repo, suiteFolders: ['evals/skills/'] };
const inTwoFolders = { repo, suiteFolders: ['suites/', 'evals/skills/'] };
const inSuites = '/repo/suites/refine';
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
    const folder = suiteFolder(byDefault, 'refine', hasConfig);

    // ASSERT
    expect(folder).toBe(refine);
  });

  it('routes fake-cli to the harness smoke suite when the repo has no private fake-cli suite', () => {
    // ARRANGE
    const hasConfig = configured(harnessSmoke);

    // ACT
    const folder = suiteFolder(byDefault, 'fake-cli', hasConfig);

    // ASSERT
    expect(folder).toBe(harnessSmoke);
  });

  it('finds a suite in any of the folders that the config names', () => {
    // ARRANGE
    const places = [configured(inSuites), configured(refine)];

    // ACT
    const folders = places.map((hasConfig) => suiteFolder(inTwoFolders, 'refine', hasConfig));

    // ASSERT
    expect(folders).toEqual([inSuites, refine]);
  });
});

describe('failure cases', () => {
  it('refuses a name that two suites have, and names both folders', () => {
    // ARRANGE
    const hasConfig = configured(inSuites, refine);

    // ACT
    const find = () => suiteFolder(inTwoFolders, 'refine', hasConfig);

    // ASSERT
    expect(find).toThrow('refine names more than one suite: suites/refine and evals/skills/refine;');
  });

  it('names each config that a missing suite could have', () => {
    // ARRANGE
    const config = 'greeter/promptfooconfig.yaml';

    // ACT
    const text = missingSuiteText(inTwoFolders, 'greeter');

    // ASSERT
    expect(text).toBe(`no suites/${config} or evals/skills/${config} in /repo`);
  });

  it('names the evals/skills folder of fake-cli when neither suite has a config', () => {
    // ARRANGE
    const hasConfig = configured();

    // ACT
    const folder = suiteFolder(byDefault, 'fake-cli', hasConfig);

    // ASSERT
    expect(folder).toBe(privateFakeCli);
  });

  it('never routes another suite to the harness smoke suite', () => {
    // ARRANGE
    const hasConfig = configured(harnessSmoke);

    // ACT
    const folder = suiteFolder(byDefault, 'refine', hasConfig);

    // ASSERT
    expect(folder).toBe(refine);
  });
});

describe('edge cases', () => {
  it('takes a folder that the config names twice as one folder', () => {
    // ARRANGE
    const places = { repo, suiteFolders: ['evals/skills/', './evals/skills/'] };

    // ACT
    const folder = suiteFolder(places, 'refine', configured(refine));

    // ASSERT
    expect(folder).toBe(refine);
  });

  it('prefers a private fake-cli suite under evals/skills over the harness smoke suite', () => {
    // ARRANGE
    const hasConfig = configured(privateFakeCli, harnessSmoke);

    // ACT
    const folder = suiteFolder(byDefault, 'fake-cli', hasConfig);

    // ASSERT
    expect(folder).toBe(privateFakeCli);
  });
});
