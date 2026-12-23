import { describe, expect, it } from 'vitest';
import { parseJudgeConfig } from './judge-config.pure.ts';

describe('success cases', () => {
  it('keeps an optional model and judges on claude by default', () => {
    // ARRANGE
    const expected = { agent: 'claude', model: 'sonnet' };

    // ACT
    const config = parseJudgeConfig({ model: 'sonnet' });

    // ASSERT
    expect(config).toEqual(expected);
  });
});

describe('failure cases', () => {
  it('refuses an agent that cannot judge', () => {
    // ARRANGE
    const refusal = /claude or copilot/;

    // ACT
    const parse = () => parseJudgeConfig({ agent: 'fake' });

    // ASSERT
    expect(parse).toThrow(refusal);
  });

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
    const expected = { agent: 'claude' };

    // ACT
    const config = parseJudgeConfig(undefined);

    // ASSERT
    expect(config).toEqual(expected);
  });
});
