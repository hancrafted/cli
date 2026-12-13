import { describe, expect, it } from 'vitest';
import type { ArgsContext } from '../cli-agent.ts';
import { copilotSpec } from './copilot.ts';

const context: ArgsContext = {
  skill: 'refine',
  message: 'hi',
  sessionId: 'session-1',
  root: '/w',
  model: 'claude-opus-5.5',
  effort: undefined,
  scripts: [],
};

const valueOf = (args: string[], flag: string): string | undefined => {
  const at = args.indexOf(flag);
  return at === -1 ? undefined : args[at + 1];
};

describe('the Copilot command line', () => {
  describe('success cases', () => {
    it('passes the reasoning effort when the provider sets one', () => {
      // ARRANGE
      const effort = 'low';

      // ACT
      const args = copilotSpec.args({ ...context, effort });

      // ASSERT
      expect(valueOf(args, '--reasoning-effort')).toBe(effort);
    });

    it('passes the model beside the effort', () => {
      // ARRANGE
      const model = 'claude-haiku-5.5';

      // ACT
      const args = copilotSpec.args({ ...context, model, effort: 'medium' });

      // ASSERT
      expect(valueOf(args, '--model')).toBe(model);
    });
  });

  describe('failure cases', () => {
    it('leaves --session-id out, since Copilot refuses it beside --trust-folder', () => {
      // ACT
      const args = copilotSpec.args(context);

      // ASSERT
      expect(args).toContain('--trust-folder');
      expect(args).not.toContain('--session-id');
    });
  });

  describe('edge cases', () => {
    it('leaves --reasoning-effort out when the provider sets none, so the model default holds', () => {
      // ACT
      const args = copilotSpec.args(context);

      // ASSERT
      expect(args).not.toContain('--reasoning-effort');
    });
  });
});
