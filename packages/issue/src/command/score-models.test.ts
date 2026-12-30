import type { AgentTask } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';
import { answerFor, lines, resultOf, RIGHT, score } from './testing/score-world.impure.ts';

describe('success cases', () => {
  it('stores the model that the CLI of the agent reported, and says when a copy stays behind', async () => {
    // ARRANGE
    const answer = (task: AgentTask) => ({
      ...answerFor(RIGHT, task),
      models: ['made-up-1'],
      leftBehind: 'ENOTEMPTY',
    });
    // ACT
    const actual = await score({ answer });
    // ASSERT
    expect(resultOf(actual)).toMatchObject({ results: { 'case-01': { agent: { models: ['made-up-1'] } } } });
    expect(lines(actual.out)).toContain('Models that the agent reported: made-up-1.');
    expect(actual.err).toContain('issue score: case-01: a copy could not be removed: ENOTEMPTY\n');
  });
});

describe('failure cases', () => {
  it.each(['auto', 'opus'])(
    'judges no bar with the model %s, because the CLI of the agent chooses it',
    async (model) => {
      // ARRANGE
      const expected = [
        `The model is unknown, because "${model}" lets the CLI of the agent choose the model. No bar is judged.`,
        '| type | agent | 4 of 4 | 4 of 4 | not judged | no |',
      ];
      // ACT
      const actual = await score({ argv: ['--model', model] });
      // ASSERT
      expect([actual.code, lines(actual.out)]).toEqual([1, expect.arrayContaining(expected)]);
    },
  );
});

describe('edge cases', () => {
  it('says nothing about models when the CLI of the agent reports none', async () => {
    // ARRANGE
    const said = 'Models that the agent reported';
    // ACT
    const actual = await score();
    // ASSERT
    expect(actual.out).not.toContain(said);
  });
});
