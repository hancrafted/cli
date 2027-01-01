import { describe, expect, it } from 'vitest';

import type { ArgsContext } from './agent-cli.types.ts';
import { claudeSpec } from './claude.pure.ts';

const context: ArgsContext = {
  skill: 'refine',
  message: 'hi',
  sessionId: 'session-1',
  root: '/w',
  model: 'claude-opus-5-5',
  effort: undefined,
  contextWindow: undefined,
  scripts: [],
};

const valueOf = (args: string[], flag: string): string | undefined => {
  const at = args.indexOf(flag);
  return at === -1 ? undefined : args[at + 1];
};

describe('success cases', () => {
  it('passes the effort when the provider sets one', () => {
    // ARRANGE
    const effort = 'low';

    // ACT
    const args = claudeSpec.args({ ...context, effort });

    // ASSERT
    expect(valueOf(args, '--effort')).toBe(effort);
  });

  it('allows a skill script by its absolute path, as agents call it after a cd', () => {
    // ARRANGE
    const rule = 'Bash(bash /w/.claude/skills/refine/scripts/phase.sh:*)';

    // ACT
    const allowed = valueOf(claudeSpec.args({ ...context, scripts: ['phase.sh'] }), '--allowedTools')?.split(',');

    // ASSERT
    expect(allowed).toContain(rule);
  });
});

describe('failure cases', () => {
  it('fails when a context window the provider sets does not move the compaction point', () => {
    // ARRANGE
    const contextWindow = 1_000_000;

    // ACT
    const args = claudeSpec.args({ ...context, contextWindow });

    // ASSERT
    expect(valueOf(args, '--autocompact')).toBe('1000000');
  });

  it('keeps --session-id, which Claude accepts', () => {
    // ARRANGE
    const sessionId = 'session-1';

    // ACT
    const args = claudeSpec.args(context);

    // ASSERT
    expect(valueOf(args, '--session-id')).toBe(sessionId);
  });
});

describe('edge cases', () => {
  it('leaves --effort out when the provider sets none, so the model default holds', () => {
    // ARRANGE
    const effortFlag = '--effort';

    // ACT
    const args = claudeSpec.args(context);

    // ASSERT
    expect(args).not.toContain(effortFlag);
  });
});
