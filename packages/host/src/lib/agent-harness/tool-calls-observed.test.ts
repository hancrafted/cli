import { describe, expect, it } from 'vitest';

import { antigravitySpec } from './antigravity.pure.ts';
import { claudeSpec } from './claude.pure.ts';
import { codexSpec } from './codex.pure.ts';
import { copilotSpec } from './copilot.pure.ts';
import { fakeSpec } from './fake.pure.ts';

describe('success cases', () => {
  it('lets a grader trust an empty tool-call list from each CLI that streams its tool calls', () => {
    // ARRANGE
    const specs = [claudeSpec, copilotSpec, antigravitySpec, codexSpec, fakeSpec('echo')];

    // ACT
    const observed = specs.map((spec) => spec.toolCallsObserved);

    // ASSERT
    expect(observed).toEqual([true, true, true, true, true]);
  });
});

describe('failure cases', () => {
  it('fails when Copilot runs without the JSON output its tool calls are read from', () => {
    // ARRANGE
    const context = { skill: 'refine', message: 'hi', sessionId: 's', root: '/w', scripts: [] };
    const unset = { model: undefined, effort: undefined, contextWindow: undefined };

    // ACT
    const args = copilotSpec.args({ ...context, ...unset });

    // ASSERT
    expect(args[args.indexOf('--output-format') + 1]).toBe('json');
  });
});

describe('edge cases', () => {
  it('has Copilot parse no tool calls from text that is not a JSON stream', () => {
    // ARRANGE
    const stdout = 'a round\n';

    // ACT
    const parsed = copilotSpec.parse(stdout);

    // ASSERT
    expect(parsed.toolCalls).toEqual([]);
  });
});
