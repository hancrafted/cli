import { describe, expect, it } from 'vitest';

import { claudeJudgeArgs } from './claude.pure.ts';

describe('success cases', () => {
  it('asks for one tool-less, session-less text reply', () => {
    // ARRANGE
    const expected = [
      '-p',
      'grade this',
      '--output-format',
      'text',
      '--tools',
      '',
      '--no-session-persistence',
      '--setting-sources',
      'project',
    ];

    // ACT
    const args = claudeJudgeArgs('grade this', undefined);

    // ASSERT
    expect(args).toEqual(expected);
  });

  it('adds the model when one is named', () => {
    // ARRANGE
    const expected = ['--model', 'sonnet'];

    // ACT
    const args = claudeJudgeArgs('grade this', 'sonnet');

    // ASSERT
    expect(args.slice(-expected.length)).toEqual(expected);
  });
});

describe('failure cases', () => {
  it('never grants the judge a tool', () => {
    // ARRANGE
    const flag = '--allowedTools';

    // ACT
    const args = claudeJudgeArgs('grade this', 'sonnet');

    // ASSERT
    expect(args).not.toContain(flag);
  });
});

describe('edge cases', () => {
  it('leaves --model out when none is named, so the CLI default holds', () => {
    // ARRANGE
    const flag = '--model';

    // ACT
    const args = claudeJudgeArgs('grade this', undefined);

    // ASSERT
    expect(args).not.toContain(flag);
  });
});
