import { describe, expect, it } from 'vitest';

import { evalSettingsOf } from './eval-settings.pure.ts';

describe('success cases', () => {
  it('opts in to real CLIs only for EVALS_LIVE=1', () => {
    // ARRANGE
    const variables = { EVALS_LIVE: '1' };

    // ACT
    const settings = evalSettingsOf(variables);

    // ASSERT
    expect(settings).toEqual({ live: true });
  });

  it('carries the stand-in binaries each CLI is named by', () => {
    // ARRANGE
    const variables = {
      EVALS_CLAUDE_BIN: '/bin/c',
      EVALS_COPILOT_BIN: '/bin/p',
      EVALS_ANTIGRAVITY_BIN: '/bin/a',
      EVALS_CODEX_BIN: '/bin/x',
    };

    // ACT
    const settings = evalSettingsOf(variables);

    // ASSERT
    expect(settings).toEqual({
      live: false,
      claudeBinary: '/bin/c',
      copilotBinary: '/bin/p',
      antigravityBinary: '/bin/a',
      codexBinary: '/bin/x',
    });
  });
});

describe('failure cases', () => {
  it('carries an unknown judge agent as written, for evals alone to refuse', () => {
    // ARRANGE
    const variables = { EVALS_JUDGE_AGENT: 'gemini' };

    // ACT
    const settings = evalSettingsOf(variables);

    // ASSERT
    expect(settings).toEqual({ live: false, judgeAgent: 'gemini' });
  });

  it.each(['0', 'true', ''])('does not opt in for EVALS_LIVE=%j', (value) => {
    // ARRANGE
    const variables = { EVALS_LIVE: value };

    // ACT
    const settings = evalSettingsOf(variables);

    // ASSERT
    expect(settings.live).toBe(false);
  });
});

describe('edge cases', () => {
  it('treats an empty binary or judge variable as unset', () => {
    // ARRANGE
    const variables = { EVALS_CLAUDE_BIN: '', EVALS_JUDGE_AGENT: '' };

    // ACT
    const settings = evalSettingsOf(variables);

    // ASSERT
    expect(settings).toEqual({ live: false });
  });
});
