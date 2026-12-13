import { describe, expect, it } from 'vitest';
import { judgeArgs, parseJudgeConfig } from './judge-args.pure.ts';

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
    const args = judgeArgs('grade this', undefined);

    // ASSERT
    expect(args).toEqual(expected);
  });

  it('adds the model when the config names one', () => {
    // ARRANGE
    const expected = ['--model', 'sonnet'];

    // ACT
    const args = judgeArgs('grade this', 'sonnet');

    // ASSERT
    expect(args.slice(-expected.length)).toEqual(expected);
  });

  it('keeps an optional model', () => {
    // ARRANGE
    const expected = { model: 'sonnet' };

    // ACT
    const config = parseJudgeConfig({ model: 'sonnet' });

    // ASSERT
    expect(config).toEqual(expected);
  });
});

describe('failure cases', () => {
  it('refuses a model that is not a string', () => {
    // ARRANGE
    const refusal = /judge config/;

    // ACT
    const parse = () => parseJudgeConfig({ model: 3 });

    // ASSERT
    expect(parse).toThrow(refusal);
  });
});

describe('edge cases', () => {
  it('accepts no config at all', () => {
    // ARRANGE
    const expected = {};

    // ACT
    const config = parseJudgeConfig(undefined);

    // ASSERT
    expect(config).toEqual(expected);
  });
});
