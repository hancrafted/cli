import { memoryPorts } from '@hancrafted/host/testing';
import type { AbsolutePath } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';

import type { AgentRequest } from './ports.ts';
import { withAgentHarness } from './testing/agent-harness.ts';
import { workspaceAgent, type WorkspaceAgentOptions } from './workspace-agent.ts';

async function runInMemory(
  chosen: Pick<WorkspaceAgentOptions, 'agent' | 'effort' | 'contextWindow'>,
  checkout?: AgentRequest['checkout'],
) {
  const ports = memoryPorts({
    respond: (request, files) => {
      if (request.command === 'tar') {
        files.write(`${request.args[3]}/skills/refine/SKILL.md`, '---\n');
        files.write(`${request.args[3]}/skills/refine/scripts/phase.sh`, 'echo\n');
      }
      return { code: 0, stdout: '', stderr: '', milliseconds: 0 };
    },
  });
  const options = { ...chosen, repo: '/repo' as AbsolutePath, receiverPort: 49_321 };
  const result = await workspaceAgent(withAgentHarness(ports), options).run({
    message: 'hi',
    skill: 'refine',
    ref: 'HEAD',
    checkout,
  });
  return { result, launches: ports.ran().filter(({ command }) => command === chosen.agent) };
}

const argumentAfter = (args: readonly string[], flag: string): string | undefined => args[args.indexOf(flag) + 1];

describe('success cases', () => {
  it('launches the CLI with the effort, the context window and the scripts of the skill', async () => {
    // ARRANGE
    const chosen = { agent: 'claude' as const, effort: 'high', contextWindow: 1_000_000 };
    const scriptRule = 'Bash(bash .claude/skills/refine/scripts/phase.sh:*)';

    // ACT
    const { launches } = await runInMemory(chosen);

    // ASSERT
    const [{ args }] = launches;
    expect(argumentAfter(args, '--effort')).toBe(chosen.effort);
    expect(argumentAfter(args, '--autocompact')).toBe(String(chosen.contextWindow));
    expect(argumentAfter(args, '--allowedTools')?.split(',')).toContain(scriptRule);
  });
});

describe('edge cases', () => {
  it('starts the CLI in the linked worktree that the case asks for', async () => {
    // ARRANGE
    const checkout = 'linked-worktree';

    // ACT
    const { launches } = await runInMemory({ agent: 'claude' }, checkout);

    // ASSERT
    expect(launches.map(({ cwd }) => cwd)).toEqual([expect.stringMatching(/\/\.worktrees\/session$/)]);
  });

  it('passes when the hook file stays out of the files the run changed', async () => {
    // ARRANGE
    const expected = {};

    // ACT
    const { result } = await runInMemory({ agent: 'antigravity' });

    // ASSERT
    expect(result.files).toEqual(expected);
  });
});
