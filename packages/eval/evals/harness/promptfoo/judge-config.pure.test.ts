import { describe, expect, it } from 'vitest';
import { parseJudgeConfig } from './judge-config.pure.ts';

describe('success cases', () => {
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
