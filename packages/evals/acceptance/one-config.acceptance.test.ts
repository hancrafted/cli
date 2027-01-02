import { describe, expect, it } from 'vitest';
import { answerOf, type Block, casesOf, prepare } from '../../../tooling/acceptance/cases.ts';
import { suiteFolderSupport } from './support/suite-folder-setups.ts';

const cases = (block: Block) => casesOf('packages/evals/acceptance', block, 'one-config');

describe('success cases', () => {
  it.each(cases('success'))('$title', (testCase) => {
    // ARRANGE
    const prepared = prepare(testCase, suiteFolderSupport);

    // ACT
    const answer = answerOf(prepared);

    // ASSERT
    expect(answer).toEqual(prepared.expected);
  });
});

describe('failure cases', () => {
  it.each(cases('failure'))('$title', (testCase) => {
    // ARRANGE
    const prepared = prepare(testCase, suiteFolderSupport);

    // ACT
    const answer = answerOf(prepared);

    // ASSERT
    expect(answer).toEqual(prepared.expected);
  });
});

describe('edge cases', () => {
  it.each(cases('edge'))('$title', (testCase) => {
    // ARRANGE
    const prepared = prepare(testCase, suiteFolderSupport);

    // ACT
    const answer = answerOf(prepared);

    // ASSERT
    expect(answer).toEqual(prepared.expected);
  });
});
