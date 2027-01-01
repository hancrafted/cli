import { execFileSync } from 'node:child_process';

import { describe, expect, it } from 'vitest';

import { antigravitySpec } from './antigravity.pure.ts';

interface HooksFile {
  readonly 'eval-sandbox': {
    readonly PreToolUse: readonly [{ readonly matcher: string; readonly hooks: readonly [{ command: string }] }];
  };
}

const [guard] = (JSON.parse(antigravitySpec.workspaceFiles?.['.agents/hooks.json'] ?? '') as HooksFile)['eval-sandbox']
  .PreToolUse;

function decisionOn(parameters: Readonly<Record<string, unknown>>): unknown {
  const input = JSON.stringify({ toolCall: { name: 'run_command', args: parameters }, stepIdx: 1 });
  const output = execFileSync('sh', ['-c', guard.hooks[0].command], { input, encoding: 'utf8' });
  return (JSON.parse(output) as { decision?: unknown }).decision;
}

describe('success cases', () => {
  it('passes when a sandboxed command meets no decision, so the permission rules hold', () => {
    // ARRANGE
    const parameters = { CommandLine: 'ls docs', BypassSandbox: false };

    // ACT
    const decision = decisionOn(parameters);

    // ASSERT
    expect(decision).toBeUndefined();
  });
});

describe('failure cases', () => {
  it.each([true, 'true'])('fails when a command that sets BypassSandbox to %j is let through', (bypass) => {
    // ARRANGE
    const parameters = { CommandLine: 'mkdir /elsewhere', BypassSandbox: bypass };

    // ACT
    const decision = decisionOn(parameters);

    // ASSERT
    expect(decision).toBe('deny');
  });
});

describe('edge cases', () => {
  it('passes when a command that only prints the words is not refused', () => {
    // ARRANGE
    const parameters = { CommandLine: `echo '"BypassSandbox":true'` };

    // ACT
    const decision = decisionOn(parameters);

    // ASSERT
    expect(decision).toBeUndefined();
  });
});
