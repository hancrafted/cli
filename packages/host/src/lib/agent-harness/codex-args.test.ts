import { describe, expect, it } from 'vitest';

import type { ArgsContext } from './agent-cli.types.ts';
import { codexSpec } from './codex.pure.ts';

const context: ArgsContext = {
  skill: 'refine',
  message: '/refine idea: count words',
  sessionId: 'session-1',
  root: '/w',
  model: undefined,
  effort: undefined,
  contextWindow: undefined,
  scripts: [],
};

const valueOf = (args: string[], flag: string): string | undefined => {
  const at = args.indexOf(flag);
  return at === -1 ? undefined : args[at + 1];
};

describe('success cases', () => {
  it('passes when the model, the effort and the context window of the provider reach Codex', () => {
    // ARRANGE
    const tuned = { ...context, model: 'gpt-6.1-terra', effort: 'medium', contextWindow: 872_000 };

    // ACT
    const args = codexSpec.args(tuned);

    // ASSERT
    expect(valueOf(args, '--model')).toBe('gpt-6.1-terra');
    expect(valueOf(args, '--effort')).toBe('medium');
    expect(valueOf(args, '-c')).toBe('model_context_window=872000');
  });

  it('passes when a prompt that calls the skill by its slash command mentions it the Codex way', () => {
    // ARRANGE
    const expected = '$refine idea: count words';

    // ACT
    const args = codexSpec.args(context);

    // ASSERT
    expect(args.at(-1)).toBe(expected);
  });
});

describe('failure cases', () => {
  it('fails when Codex could write outside the workspace, search the web or ask for more', () => {
    // ARRANGE
    const bypasses = ['--dangerously-bypass-approvals-and-sandbox', '--approve-for-me', '--trust', '--add-dir'];

    // ACT
    const args = codexSpec.args(context);

    // ASSERT
    expect(valueOf(args, '--sandbox')).toBe('workspace-write');
    expect(valueOf(args, '--ask-for-approval')).toBe('never');
    expect(valueOf(args, '--web-search')).toBe('disabled');
    for (const bypass of bypasses) expect(args).not.toContain(bypass);
  });

  it('fails when the personal config, rules, connectors, plugins, hooks or memories load', () => {
    // ARRANGE
    const features = ['apps', 'plugins', 'hooks', 'memories'];

    // ACT
    const args = codexSpec.args(context);

    // ASSERT
    expect(args).toEqual(expect.arrayContaining(['--ignore-user-config', '--ignore-rules']));
    expect(args.filter((_arg, index) => args[index - 1] === '--disable')).toEqual(features);
  });
});

describe('edge cases', () => {
  it.each(['use /refine on this', '/refinement of an idea'])('passes when %j stays as written', (message) => {
    // ARRANGE
    const prompt = { ...context, message };

    // ACT
    const args = codexSpec.args(prompt);

    // ASSERT
    expect(args.at(-1)).toBe(message);
  });

  it('passes when a provider that sets no model, effort or window leaves the Codex defaults', () => {
    // ARRANGE
    const flags = ['--model', '--effort', '-c'];

    // ACT
    const args = codexSpec.args(context);

    // ASSERT
    for (const flag of flags) expect(args).not.toContain(flag);
  });
});
