import { describe, expect, it } from 'vitest';
import { antigravitySpec } from './antigravity.ts';
import { claudeSpec } from './claude.ts';
import { codexSpec } from './codex.ts';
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
    ['claude', claudeSpec, { live: false, claudeBinary: '/bin/double' }],
    ['copilot', copilotSpec, { live: false, copilotBinary: '/bin/double' }],
    ['antigravity', antigravitySpec, { live: false, antigravityBinary: '/bin/double' }],
    ['codex', codexSpec, { live: false, codexBinary: '/bin/double' }],
  ])('runs the binary the settings name for %s, without the live opt-in', (_name, spec, settings) => {
    // ARRANGE
    const expected = '/bin/double';

    // ACT
    const binary = spec.binary(settings);

    // ASSERT
    expect(binary).toBe(expected);
  });
});

describe('failure cases', () => {
  it.each([claudeSpec, copilotSpec, antigravitySpec, codexSpec])(
    'refuses the real $binaryName CLI without the opt-in',
    (spec) => {
      // ARRANGE
      const refusal = /EVALS_LIVE=1/;

      // ACT
      const choose = () => spec.binary({ live: false });

      // ASSERT
      expect(choose).toThrow(refusal);
    },
  );
});

describe('edge cases', () => {
  it('gives the fake CLI no effort levels and no binary of its own', () => {
    // ARRANGE
    const spec = fakeSpec('echo');

    // ACT
    const binary = spec.binary({ live: false });

    // ASSERT
    expect(spec.efforts).toEqual([]);
    expect(binary).toBeUndefined();
  });

  it('runs the real CLI under the live opt-in when no binary is named', () => {
    // ARRANGE
    const settings = { live: true };

    // ACT
    const binary = claudeSpec.binary(settings);

    // ASSERT
    expect(binary).toBeUndefined();
  });
});
