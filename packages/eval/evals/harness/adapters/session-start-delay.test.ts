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

describe('success cases', () => {
  it('gives Claude a SessionStart hook that sleeps 2 seconds', () => {
    // ARRANGE
    const sleepHook = [{ hooks: [{ type: 'command', command: 'sleep 2' }] }];

    // ACT
    const settings = settingsOf(claudeSpec.args(context));

    // ASSERT
    expect(settings?.hooks?.SessionStart).toEqual(sleepHook);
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
  it('gives Copilot no hook', () => {
    // ARRANGE
    const copilotContext = context;

    // ACT
    const settings = settingsOf(copilotSpec.args(copilotContext));

    // ASSERT
    expect(settings).toBeUndefined();
  });
});

describe('edge cases', () => {
  it('gives Claude the same hook whatever model and effort the provider sets', () => {
    // ARRANGE
    const tuned = { ...context, model: 'claude-opus-5-5', effort: 'max' as const };
    const sleepHook = [{ hooks: [{ type: 'command', command: 'sleep 2' }] }];

    // ACT
    const settings = settingsOf(claudeSpec.args(tuned));

    // ASSERT
    expect(settings?.hooks?.SessionStart).toEqual(sleepHook);
  });
});
