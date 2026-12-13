import { describe, expect, it } from 'vitest';
import { claudeSpec } from './claude.ts';
import { copilotSpec } from './copilot.ts';

const context = {
  skill: 'refine',
  message: 'hi',
  sessionId: 's',
  root: '/w',
  model: undefined,
  effort: undefined,
  scripts: [],
};

const settingsOf = (args: string[]): { hooks?: { SessionStart?: unknown } } | undefined => {
  const at = args.indexOf('--settings');
  return at === -1 ? undefined : JSON.parse(args[at + 1] ?? '{}');
};

describe('the SessionStart delay (tech-debt, issue 193)', () => {
  describe('success cases', () => {
    it('gives Claude a SessionStart hook that sleeps 2 seconds', () => {
      // ACT
      const settings = settingsOf(claudeSpec.args(context));

      // ASSERT
      expect(settings?.hooks?.SessionStart).toEqual([{ hooks: [{ type: 'command', command: 'sleep 2' }] }]);
    });

    it("keeps Claude on project and local settings, never the Operator's user settings", () => {
      // ACT
      const args = claudeSpec.args(context);

      // ASSERT
      expect(args[args.indexOf('--setting-sources') + 1]).toBe('project,local');
    });
  });

  describe('failure cases', () => {
    it('gives Copilot no hook', () => {
      // ASSERT
      expect(settingsOf(copilotSpec.args(context))).toBeUndefined();
    });
  });
});
