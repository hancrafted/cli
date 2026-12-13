import { describe, expect, it } from 'vitest';
import type { ArgsContext } from '../cli-agent.ts';
import { claudeSpec } from './claude.ts';

const context: ArgsContext = {
  skill: 'refine',
  message: 'hi',
  sessionId: 'session-1',
  root: '/w',
  model: 'claude-opus-5-5',
  effort: undefined,
  scripts: [],
};

const valueOf = (args: string[], flag: string): string | undefined => {
  const at = args.indexOf(flag);
  return at === -1 ? undefined : args[at + 1];
};

describe('the Claude command line', () => {
  describe('success cases', () => {
    it('passes the effort when the provider sets one', () => {
      // ARRANGE
      const effort = 'low';

      // ACT
      const args = claudeSpec.args({ ...context, effort });

      // ASSERT
      expect(valueOf(args, '--effort')).toBe(effort);
    });
  });

  describe('failure cases', () => {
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
      // ACT
      const args = claudeSpec.args(context);

      // ASSERT
      expect(args).not.toContain('--effort');
    });
  });
});
