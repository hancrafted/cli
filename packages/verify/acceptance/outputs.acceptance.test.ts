import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { answerOf, type Block, casesOf, prepare } from '../../../tooling/acceptance/cases.ts';
import { support } from './support/setups.ts';
import { projectWhoseCheckWaitsForTheFileGo, secondRunStartsDuringTheFirst } from './support/two-runs.ts';

const cases = (block: Block) => casesOf('packages/verify/acceptance', block, 'outputs');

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

  it('never runs two checks that write the same file at the same time', async () => {
    // ARRANGE
    const project = projectWhoseCheckWaitsForTheFileGo();

    // ACT
    const exits = await secondRunStartsDuringTheFirst(project);

    // ASSERT
    expect(exits).toEqual([0, 0]);
    expect(existsSync(join(project, 'bundle.js'))).toBe(true);
    expect(existsSync(join(project, 'overlap'))).toBe(false);
  });
});
