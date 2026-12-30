import { describe, expect, it } from 'vitest';
import { isUnknownModel, modelsText, unknownModelText } from './unknown-model.pure.ts';

describe('success cases', () => {
  it.each(['claude-opus-5-5', 'gpt-5.2-codex', 'claude-haiku-4-5-20251001', 'opus-next', 'm'])(
    'takes %s for the name of one model',
    (model) => {
      // ARRANGE
      const expected = [false, undefined];
      // ACT
      const actual = [isUnknownModel(model), unknownModelText(model)];
      // ASSERT
      expect(actual).toEqual(expected);
    },
  );
});

describe('failure cases', () => {
  it.each(['auto', 'Auto', ' auto ', 'default', 'best', 'opus', 'sonnet', 'haiku', 'fable', 'opusplan', 'opus[1m]'])(
    'takes %s for no known model',
    (model) => {
      // ARRANGE
      const expected = `because ${JSON.stringify(model)} lets the CLI of the agent choose the model`;
      // ACT
      const actual = [isUnknownModel(model), unknownModelText(model)];
      // ASSERT
      expect(actual).toEqual([true, expect.stringContaining(expected)]);
    },
  );
});

describe('edge cases', () => {
  it('takes a run without --model for an unknown model', () => {
    // ARRANGE
    const model = null;
    // ACT
    const actual = [isUnknownModel(model), unknownModelText(model)];
    // ASSERT
    expect(actual).toEqual([true, 'The model is unknown, because the run named none with --model.']);
  });

  it('names each reported model once, and nothing when no run reported one', () => {
    // ARRANGE
    const runs = [{ models: ['b', 'a'] }, {}, { models: ['b'] }];
    // ACT
    const actual = [modelsText(runs), modelsText([{}])];
    // ASSERT
    expect(actual).toEqual(['Models that the agent reported: a, b.', undefined]);
  });
});
