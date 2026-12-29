import { memoryPorts } from '@hancrafted/host/testing';
import type { AbsolutePath } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';
import type { ArgsContext } from '../cli-agent.ts';
import { antigravityAgent, antigravitySpec } from './antigravity.ts';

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
    respond: (request, files) => {
      if (request.command === 'tar') files.write(`${request.args[3]}/skills/refine/SKILL.md`, '---\n');
      if (request.command === 'agy') {
        const hooks = ports.fs.read(`${request.cwd}/${HOOKS_FILE}` as AbsolutePath);
        seen.push(hooks.kind === 'text' ? hooks.text : hooks.kind);
      }
      return { code: 0, stdout: '', stderr: '', milliseconds: 0 };
    },
  });
  const agent = antigravityAgent(ports, { repo: '/repo' as AbsolutePath, binary: 'agy', receiverPort: 49_321 });
  const result = await agent.run({ message: 'hi', skill: 'refine', ref: 'HEAD' });
  return { seen, result };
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
  it('passes when the hook file stays out of the files the run changed', async () => {
    // ARRANGE
    const expected = {};

    // ACT
    const { result } = await runInMemory();

    // ASSERT
    expect(result.files).toEqual(expected);
  });

  it('passes when a provider that sets no model or effort leaves the Antigravity defaults', () => {
    // ARRANGE
    const flags = ['--model', '--effort'];

    // ACT
    const args = antigravitySpec.args(context);

    // ASSERT
    for (const flag of flags) expect(args).not.toContain(flag);
  });
});
