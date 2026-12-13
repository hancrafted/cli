import { describe, expect, it } from 'vitest';
import { claudeSpec } from './claude.ts';
import { copilotSpec } from './copilot.ts';
import { fakeSpec } from './fake.ts';

describe('success cases', () => {
  it('lets claude take low to max, and copilot also none and minimal', () => {
    // ARRANGE
    const claudeLevels = ['low', 'medium', 'high', 'xhigh', 'max'];
    const copilotLevels = ['none', 'minimal', ...claudeLevels];

    // ACT
    const levels = [claudeSpec.efforts, copilotSpec.efforts];

    // ASSERT
    expect(levels).toEqual([claudeLevels, copilotLevels]);
  });

  it.each([
    ['claude', claudeSpec, 'EVALS_CLAUDE_BIN'],
    ['copilot', copilotSpec, 'EVALS_COPILOT_BIN'],
  ])('runs the binary %s names in its own variable, without EVALS_LIVE', (_name, spec, variable) => {
    // ARRANGE
    const expected = '/bin/double';

    // ACT
    const binary = spec.binary({ [variable]: expected });

    // ASSERT
    expect(binary).toBe(expected);
  });
});

describe('failure cases', () => {
  it.each([claudeSpec, copilotSpec])('refuses the real $binaryName CLI without the opt-in', (spec) => {
    // ARRANGE
    const refusal = /EVALS_LIVE=1/;

    // ACT
    const choose = () => spec.binary({});

    // ASSERT
    expect(choose).toThrow(refusal);
  });
});

describe('edge cases', () => {
  it('gives the fake CLI no effort levels and no binary of its own', () => {
    // ARRANGE
    const environment = {};

    // ACT
    const binary = fakeSpec.binary(environment);

    // ASSERT
    expect(fakeSpec.efforts).toEqual([]);
    expect(binary).toBeUndefined();
  });
});
