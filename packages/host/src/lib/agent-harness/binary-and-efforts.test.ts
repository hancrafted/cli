import { describe, expect, it } from 'vitest';
import { memoryPorts } from '../memory-ports.impure.ts';
import { hostAgentHarness } from './host-agent-harness.impure.ts';
import { antigravitySpec } from './antigravity.pure.ts';
import { binaryFor } from './binary-choice.pure.ts';
import { claudeSpec } from './claude.pure.ts';
import { codexSpec } from './codex.pure.ts';
import { copilotSpec } from './copilot.pure.ts';
import { fakeSpec } from './fake.pure.ts';

const OPT_IN = 'set EVALS_LIVE=1 to opt in';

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

  it.each(['claude' as const, 'copilot' as const, 'antigravity' as const, 'codex' as const])(
    'runs the binary the settings name for %s, without the live opt-in',
    (name) => {
      // ARRANGE
      const expected = '/bin/double';
      const settings = { binaries: { [name]: expected }, realCliRemedy: OPT_IN };

      // ACT
      const binary = binaryFor(name, settings);

      // ASSERT
      expect(binary).toBe(expected);
    },
  );

  it.each([
    ['a binary that the settings name', { binaries: { copilot: './stand-in.sh' } }, true],
    ['a binary for another agent', { binaries: { claude: './stand-in.sh' } }, undefined],
    ['the real CLI', {}, undefined],
  ])('tells a stand-in from the real CLI for %s', (_what, settings, expected) => {
    // ARRANGE
    const harness = hostAgentHarness(memoryPorts(), settings);

    // ACT
    const traits = harness.traits('copilot');

    // ASSERT
    expect(traits.standIn).toBe(expected);
  });
});

describe('failure cases', () => {
  it.each([
    { agent: 'claude' as const, binaryName: claudeSpec.binaryName },
    { agent: 'copilot' as const, binaryName: copilotSpec.binaryName },
    { agent: 'antigravity' as const, binaryName: antigravitySpec.binaryName },
    { agent: 'codex' as const, binaryName: codexSpec.binaryName },
  ])('refuses the real $binaryName CLI without the opt-in', ({ agent }) => {
    // ARRANGE
    const refusal = /EVALS_LIVE=1/;

    // ACT
    const choose = () => binaryFor(agent, { realCliRemedy: OPT_IN });

    // ASSERT
    expect(choose).toThrow(refusal);
  });
});

describe('edge cases', () => {
  it('gives the fake CLI no effort levels and no binary of its own', () => {
    // ARRANGE
    const spec = fakeSpec('echo');

    // ACT
    const binary = binaryFor('fake', { realCliRemedy: OPT_IN });

    // ASSERT
    expect(spec.efforts).toEqual([]);
    expect(binary).toBeUndefined();
  });

  it('runs the real CLI under the live opt-in when no binary is named', () => {
    // ARRANGE
    const settings = {};

    // ACT
    const binary = binaryFor('claude', settings);

    // ASSERT
    expect(binary).toBeUndefined();
  });
});
