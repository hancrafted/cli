import { describe, expect, it } from 'vitest';

import type { ArgsContext } from './agent-cli.types.ts';
import { copilotSpec } from './copilot.pure.ts';

const context: ArgsContext = {
  skill: 'refine',
  message: 'hi',
  sessionId: 'session-1',
  root: '/w',
  model: 'claude-opus-5.5',
  effort: undefined,
  contextWindow: undefined,
  scripts: [],
};

const valueOf = (args: string[], flag: string): string | undefined => {
  const at = args.indexOf(flag);
  return at === -1 ? undefined : args[at + 1];
};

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
  it('fails when a 1M context window does not select the long-context tier', () => {
    // ARRANGE
    const contextWindow = 1_000_000;

    // ACT
    const args = copilotSpec.args({ ...context, contextWindow });

    // ASSERT
    expect(valueOf(args, '--context')).toBe('long_context');
  });

  it('leaves --session-id out, since Copilot refuses it beside --trust-folder', () => {
    // ARRANGE
    const [trusted, refused] = ['--trust-folder', '--session-id'];

    // ACT
    const args = copilotSpec.args(context);

    // ASSERT
    expect(args).toContain(trusted);
    expect(args).not.toContain(refused);
  });

  it('allows the skill scripts through the bash command name, since Copilot matches a shell rule on the command name alone', () => {
    // ARRANGE
    const scripts = ['home.sh', 'phase.sh'];

    // ACT
    const args = copilotSpec.args({ ...context, scripts });

    // ASSERT
    expect(args).toContain('--allow-tool=shell(bash:*)');
    expect(args).not.toContain('--allow-all-tools');
  });

  it.each(['git push', 'git config', 'git remote'])('denies %s beside the bash rule', (command) => {
    // ARRANGE
    const rule = `--deny-tool=shell(${command})`;

    // ACT
    const args = copilotSpec.args(context);

    // ASSERT
    expect(args).toContain(rule);
  });
});

describe('edge cases', () => {
  it('leaves --reasoning-effort out when the provider sets none, so the model default holds', () => {
    // ARRANGE
    const effortFlag = '--reasoning-effort';

    // ACT
    const args = copilotSpec.args(context);

    // ASSERT
    expect(args).not.toContain(effortFlag);
  });
});
