import { describe, expect, it } from 'vitest';
import { antigravitySpec } from './antigravity.ts';
import { claudeSpec } from './claude.ts';
import { codexSpec } from './codex.ts';
import { copilotSpec } from './copilot.ts';
import { fakeSpec } from './fake.ts';

describe('success cases', () => {
  it('lets a grader trust an empty tool-call list from each CLI that streams its tool calls', () => {
    // ARRANGE
    const specs = [claudeSpec, antigravitySpec, codexSpec, fakeSpec('echo')];

    // ACT
    const observed = specs.map((spec) => spec.toolCallsObserved);

    // ASSERT
    expect(observed).toEqual([true, true, true, true]);
  });
});

describe('failure cases', () => {
  it('tells a grader that Copilot exposes none, so no calls means unknown', () => {
    // ARRANGE
    const spec = copilotSpec;

    // ACT
    const observed = spec.toolCallsObserved;

    // ASSERT
    expect(observed).toBe(false);
  });
});

describe('edge cases', () => {
  it('has Copilot parse no tool calls from its text output', () => {
    // ARRANGE
    const stdout = 'a round\n';

    // ACT
    const parsed = copilotSpec.parse(stdout);

    // ASSERT
    expect(parsed.toolCalls).toEqual([]);
  });
});
