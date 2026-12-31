import { describe, expect, it } from 'vitest';
import { answerOf, type Block, casesOf, prepare } from '../../../tooling/acceptance/cases.ts';
import { shellCommandSupport } from './support/shell-command.ts';

const cases = (block: Block) => casesOf('packages/markdown/acceptance', block, 'markdown-answers');

describe('success cases', () => {
  it.fails.each(cases('success'))('$title', (testCase) => {
    // ARRANGE
    const prepared = prepare(testCase, shellCommandSupport);

    // ACT
    const answer = answerOf(prepared);

    // ASSERT
    expect(answer).toEqual(prepared.expected);
  });
});

describe('failure cases', () => {
  it.fails.each(cases('failure'))('$title', (testCase) => {
    // ARRANGE
    const prepared = prepare(testCase, shellCommandSupport);

    // ACT
    const answer = answerOf(prepared);

    // ASSERT
    expect(answer).toEqual(prepared.expected);
  });
});

describe('edge cases', () => {
  it.fails.each(cases('edge'))('$title', (testCase) => {
    // ARRANGE
    const prepared = prepare(testCase, shellCommandSupport);

    // ACT
    const answer = answerOf(prepared);

    // ASSERT
    expect(answer).toEqual(prepared.expected);
  });

  it.each([...cases('success'), ...cases('failure'), ...cases('edge')])('has a sound input: $title', (testCase) => {
    // ARRANGE
    const { folder } = testCase;

    // ACT
    const prepared = prepare(testCase, shellCommandSupport);

    // ASSERT
    expect(prepared.words.project, folder).toBe(prepared.project);
  });
});
