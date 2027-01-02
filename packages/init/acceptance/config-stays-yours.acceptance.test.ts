import { describe, expect, it } from 'vitest';
import { answerOf, type Block, casesOf, prepare } from '../../../tooling/acceptance/cases.ts';
import { ownConfigSupport as support } from './support/own-config-setups.ts';

const cases = (block: Block) => casesOf('packages/init/acceptance', block, 'config-stays-yours');

describe('success cases', () => {
  it.each(cases('success'))('$title', (testCase) => {
    // ARRANGE
    const prepared = prepare(testCase, support);

    // ACT
    const answer = answerOf(prepared);

    // ASSERT
    expect(answer).toEqual(prepared.expected);
  });
});

describe('failure cases', () => {
  it.each(cases('failure'))('$title', (testCase) => {
    // ARRANGE
    const prepared = prepare(testCase, support);

    // ACT
    const answer = answerOf(prepared);

    // ASSERT
    expect(answer).toEqual(prepared.expected);
  });
});

describe('edge cases', () => {
  it.each(cases('edge'))('$title', (testCase) => {
    // ARRANGE
    const prepared = prepare(testCase, support);

    // ACT
    const answer = answerOf(prepared);

    // ASSERT
    expect(answer).toEqual(prepared.expected);
  });
});
