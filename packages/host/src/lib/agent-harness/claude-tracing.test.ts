import { describe, expect, it } from 'vitest';

import { claudeSpec } from './claude.pure.ts';
import { copilotSpec } from './copilot.pure.ts';

const context = {
  skill: 'refine',
  message: 'hi',
  sessionId: 's',
  root: '/w',
  model: undefined,
  effort: undefined,
  contextWindow: undefined,
  scripts: [],
};

const RECEIVER = 'http://127.0.0.1:49321';

describe('success cases', () => {
  it('starts Claude without a settings override, so no SessionStart hook delays it', () => {
    // ARRANGE
    const flag = '--settings';

    // ACT
    const args = claudeSpec.args(context);

    // ASSERT
    expect(args).not.toContain(flag);
  });

  it("keeps Claude on project and local settings, never the Operator's user settings", () => {
    // ARRANGE
    const sources = 'project,local';

    // ACT
    const args = claudeSpec.args(context);

    // ASSERT
    expect(args[args.indexOf('--setting-sources') + 1]).toBe(sources);
  });
});

describe('failure cases', () => {
  it('gives Copilot none of the Claude tracing variables', () => {
    // ARRANGE
    const claudeOnly = ['ENABLE_BETA_TRACING_DETAILED', 'BETA_TRACING_ENDPOINT'];

    // ACT
    const environment = copilotSpec.traceEnvironment?.(RECEIVER, false) ?? {};

    // ASSERT
    for (const name of claudeOnly) expect(environment).not.toHaveProperty(name);
  });
});

describe('edge cases', () => {
  it('starts Claude without a settings override whatever model and effort the provider sets', () => {
    // ARRANGE
    const tuned = { ...context, model: 'claude-opus-5-5', effort: 'max' as const };

    // ACT
    const args = claudeSpec.args(tuned);

    // ASSERT
    expect(args).not.toContain('--settings');
  });
});
