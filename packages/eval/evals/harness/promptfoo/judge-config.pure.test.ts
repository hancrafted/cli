import { describe, expect, it } from 'vitest';
import { copilotModelFor, judgeAgentFrom, parseJudgeConfig } from './judge-config.pure.ts';

describe('success cases', () => {
  it('keeps an optional agent and an optional model', () => {
    // ARRANGE
    const expected = { agent: 'copilot', model: 'sonnet' };

    // ACT
    const config = parseJudgeConfig({ agent: 'copilot', model: 'sonnet' });

    // ASSERT
    expect(config).toEqual(expected);
  });

  it.each([
    [undefined, 'claude'],
    ['claude', 'claude'],
    ['copilot', 'copilot'],
  ])('reads the judge agent %s as %s', (name, expected) => {
    // ARRANGE
    const setting = name;

    // ACT
    const agent = judgeAgentFrom(setting);

    // ASSERT
    expect(agent).toBe(expected);
  });

  it.each([
    ['sonnet', 'claude-sonnet-5.5'],
    ['opus', 'claude-opus-5.5'],
    ['haiku', 'claude-haiku-5.5'],
  ])('maps the judge model %s to the Copilot model %s', (model, expected) => {
    // ARRANGE
    const named = model;

    // ACT
    const mapped = copilotModelFor(named);

    // ASSERT
    expect(mapped).toBe(expected);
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

  it('refuses an unknown judge agent, naming the variable and the value', () => {
    // ARRANGE
    const refusal = 'EVALS_JUDGE_AGENT takes claude or copilot, got gemini';

    // ACT
    const select = () => judgeAgentFrom('gemini');

    // ASSERT
    expect(select).toThrow(refusal);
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
    const expected = {};

    // ACT
    const config = parseJudgeConfig(undefined);

    // ASSERT
    expect(config).toEqual(expected);
  });

  it.each([undefined, 'claude-opus-4.8'])('leaves the judge model %s as it is', (model) => {
    // ARRANGE
    const expected = model;

    // ACT
    const mapped = copilotModelFor(model);

    // ASSERT
    expect(mapped).toBe(expected);
  });
});
