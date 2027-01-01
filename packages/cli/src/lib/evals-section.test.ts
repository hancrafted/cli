import { createConfig } from '@hancrafted/config';
import { EVALS_SECTION } from '@hancrafted/evals';
import type { FsRead } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';

async function evalsOf(text: string | undefined) {
  const readAt = async (): Promise<FsRead> => (text === undefined ? { kind: 'missing' } : { kind: 'text', text });
  const reading = await createConfig([EVALS_SECTION]).read(undefined, readAt);
  return reading.kind === 'resolved' ? reading.value.evals : reading.lines;
}

describe('success cases', () => {
  it('looks in evals/skills/ and evals/shared/ when no config says otherwise', async () => {
    // ARRANGE
    const expected = { suiteFolders: ['evals/skills/'], sharedFolder: 'evals/shared/' };
    // ACT
    const actual = await evalsOf(undefined);
    // ASSERT
    expect(actual).toEqual(expected);
  });

  it('replaces only the key that the project sets', async () => {
    // ARRANGE
    const text = 'evals: { suiteFolders: [suites/, packages/shop/suites/] }';
    // ACT
    const actual = await evalsOf(text);
    // ASSERT
    expect(actual).toEqual({ suiteFolders: ['suites/', 'packages/shop/suites/'], sharedFolder: 'evals/shared/' });
  });
});

describe('failure cases', () => {
  it.each([
    [
      'a misspelt key',
      'evals: { suiteFolder: [suites/] }',
      /evals\.suiteFolder is no key; .*sharedFolder, suiteFolders/,
    ],
    ['one folder in place of a list', 'evals: { suiteFolders: suites/ }', /evals\.suiteFolders must be a list/],
    ['a folder without a slash', 'evals: { suiteFolders: [suites] }', /evals\.suiteFolders\[0\] .*: suites\/$/],
    ['a shared folder without a slash', 'evals: { sharedFolder: shared }', /evals\.sharedFolder .*: shared\/$/],
    ['a wildcard', 'evals: { suiteFolders: ["packages/*/"] }', /"packages\/\*\/" has a wildcard/],
  ])('refuses %s', async (_name, text, expected) => {
    // ARRANGE
    const expectedCount = 1;
    // ACT
    const actual = await evalsOf(text);
    // ASSERT
    expect(actual).toHaveLength(expectedCount);
    expect(actual).toEqual([expect.stringMatching(expected)]);
  });
});

describe('edge cases', () => {
  it('refuses an empty list, because then no suite could be found', async () => {
    // ARRANGE
    const text = 'evals: { suiteFolders: [] }';
    // ACT
    const actual = await evalsOf(text);
    // ASSERT
    expect(actual).toEqual([
      'hancrafted.config.yaml:1: evals.suiteFolders must name at least one folder, such as evals/skills/',
    ]);
  });
});
