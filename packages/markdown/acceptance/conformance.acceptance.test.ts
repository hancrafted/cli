import { describe, expect, it } from 'vitest';
import { acceptedAnswers, rejectedAnswer } from './support/conformance.ts';
import { ACCEPTED_CASES, expectedFileCount, layoutProblems, REJECTED_CASES } from './support/conformance-cases.ts';

describe.concurrent('success cases', () => {
  it.each(ACCEPTED_CASES)('answers every invocation of %s as frozen', async (name) => {
    // ARRANGE
    const answers = acceptedAnswers(name);

    // ACT
    const comparisons = await answers;

    // ASSERT
    expect(comparisons.map(({ invocation, actual }) => ({ invocation, answer: actual }))).toEqual(
      comparisons.map(({ invocation, expected }) => ({ invocation, answer: expected })),
    );
  });
});

describe.concurrent('failure cases', () => {
  it.each(REJECTED_CASES)('refuses the config of %s as frozen', async (name) => {
    // ARRANGE
    const answer = rejectedAnswer(name);

    // ACT
    const { expected, actual } = await answer;

    // ASSERT
    expect(actual).toEqual(expected);
  });
});

describe('edge cases', () => {
  it('finds every case complete: known, filled files and each document classified', () => {
    // ARRANGE
    const none: string[] = [];

    // ACT
    const problems = layoutProblems();

    // ASSERT
    expect(problems).toEqual(none);
  });

  it.each([
    ['expected-check.json', 77],
    ['expected-governance.json', 77],
    ['expected-query.json', 24],
    ['expected-audit.json', 19],
    ['expected-index.json', 8],
    ['expected-batch-query.json', 2],
    ['expected-check-paths.json', 2],
    ['expected-assess.json', 1],
    ['expected-rejection.json', 92],
    ['expected-check-response.json', 92],
  ])('still finds every %s that existed when the suite was written', (name, countWhenWritten) => {
    // ARRANGE
    const minimumCount = countWhenWritten;

    // ACT
    const foundCount = expectedFileCount(name);

    // ASSERT
    expect(foundCount).toBeGreaterThanOrEqual(minimumCount);
  });
});
