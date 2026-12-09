import { describe, expect, it } from 'vitest';
import { judgeArgs, parseJudgeConfig } from './judge-args.pure.ts';

describe('judgeArgs', () => {
  it('asks for one tool-less, session-less text reply', () => {
    // ACT
    const args = judgeArgs('grade this', undefined);

    // ASSERT
    expect(args).toEqual([
      '-p',
      'grade this',
      '--output-format',
      'text',
      '--tools',
      '',
      '--no-session-persistence',
      '--setting-sources',
      'project',
    ]);
  });

  it('adds the model when the config names one', () => {
    // ACT
    const args = judgeArgs('grade this', 'sonnet');

    // ASSERT
    expect(args.slice(-2)).toEqual(['--model', 'sonnet']);
  });
});

describe('parseJudgeConfig', () => {
  it('keeps an optional model', () => {
    expect(parseJudgeConfig({ model: 'sonnet' })).toEqual({ model: 'sonnet' });
  });

  it('accepts no config at all', () => {
    expect(parseJudgeConfig(undefined)).toEqual({});
  });

  it('refuses a model that is not a string', () => {
    expect(() => parseJudgeConfig({ model: 3 })).toThrow(/judge config/);
  });
});
