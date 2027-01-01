import type { AbsolutePath } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';

import { memoryPorts } from '../memory-ports.impure.ts';
import type { ArgsContext } from './agent-cli.types.ts';
import { antigravitySpec } from './antigravity.pure.ts';
import { hostAgentHarness } from './host-agent-harness.impure.ts';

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

const HOOKS_FILE = '.agents/hooks.json';

const valueOf = (args: string[], flag: string): string | undefined => {
  const at = args.indexOf(flag);
  return at === -1 ? undefined : args[at + 1];
};

async function runInMemory() {
  const seen: string[] = [];
  const ports = memoryPorts({
    respond: (request) => {
      if (request.command === 'agy') {
        const hooks = ports.fs.read(`${request.cwd}/${HOOKS_FILE}` as AbsolutePath);
        seen.push(hooks.kind === 'text' ? hooks.text : hooks.kind);
      }
      return { code: 0, stdout: '', stderr: '', milliseconds: 0 };
    },
  });
  const place = { kind: 'folder' as const, root: '/w' as AbsolutePath };
  await hostAgentHarness(ports).run({ agent: 'antigravity', message: 'hi', skill: 'refine', place });
  return { seen };
}

describe('success cases', () => {
  it('passes when the model and the effort of the provider reach Antigravity', () => {
    // ARRANGE
    const tuned = { ...context, model: 'gemini-helium-medium', effort: 'medium' };

    // ACT
    const args = antigravitySpec.args(tuned);

    // ASSERT
    expect(valueOf(args, '--model')).toBe('gemini-helium-medium');
    expect(valueOf(args, '--effort')).toBe('medium');
  });

  it('passes when the slash command that calls the skill stays as written', () => {
    // ARRANGE
    const { message } = context;

    // ACT
    const args = antigravitySpec.args(context);

    // ASSERT
    expect(valueOf(args, '-p')).toBe(message);
  });
});

describe('failure cases', () => {
  it('fails when a command could run outside the terminal sandbox or write git state', () => {
    // ARRANGE
    const expected = {
      toolPermission: 'proceed-in-sandbox',
      enableTerminalSandbox: true,
      permissions: { allow: [], deny: ['command(git push)', 'command(git config)', 'command(git remote)'] },
    };

    // ACT
    const args = antigravitySpec.args(context);

    // ASSERT
    expect(args).toContain('--sandbox');
    expect(args).not.toContain('--dangerously-skip-permissions');
    expect(JSON.parse(valueOf(args, '--settings') ?? '')).toMatchObject(expected);
  });

  it('fails when the run starts without the hook that refuses to bypass the sandbox', async () => {
    // ARRANGE
    const expected = [antigravitySpec.workspaceFiles?.[HOOKS_FILE]];

    // ACT
    const { seen } = await runInMemory();

    // ASSERT
    expect(seen).toEqual(expected);
    expect(seen[0]).toContain('BypassSandbox');
  });
});

describe('edge cases', () => {
  it('passes when a provider that sets no model or effort leaves the Antigravity defaults', () => {
    // ARRANGE
    const flags = ['--model', '--effort'];

    // ACT
    const args = antigravitySpec.args(context);

    // ASSERT
    for (const flag of flags) expect(args).not.toContain(flag);
  });
});
