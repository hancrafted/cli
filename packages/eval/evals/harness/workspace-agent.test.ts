import { memoryPorts } from '@hancrafted/host/testing';
import type { AbsolutePath } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';
import { withAgentHarness } from './testing/agent-harness.ts';
import { workspaceAgent } from './workspace-agent.ts';

async function runInMemory() {
  const ports = memoryPorts({
    respond: (request, files) => {
      if (request.command === 'tar') files.write(`${request.args[3]}/skills/refine/SKILL.md`, '---\n');
      return { code: 0, stdout: '', stderr: '', milliseconds: 0 };
    },
  });
  const options = { agent: 'antigravity' as const, repo: '/repo' as AbsolutePath, receiverPort: 49_321 };
  const result = await workspaceAgent(withAgentHarness(ports), options).run({
    message: 'hi',
    skill: 'refine',
    ref: 'HEAD',
  });
  return { result };
}

describe('edge cases', () => {
  it('passes when the hook file stays out of the files the run changed', async () => {
    // ARRANGE
    const expected = {};

    // ACT
    const { result } = await runInMemory();

    // ASSERT
    expect(result.files).toEqual(expected);
  });
});
