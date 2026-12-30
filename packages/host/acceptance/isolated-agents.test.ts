import { hostAgentHarness } from '@hancrafted/host';
import { memoryPorts } from '@hancrafted/host/testing';
import type { AbsolutePath, AgentTask } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';

const PLACE = { kind: 'isolated', repository: '/repository' as AbsolutePath, commit: 'HEAD' } as const;
const MESSAGE = 'count the words';
const NOTHING_FOUND = { code: 44, stdout: '', stderr: 'not found', milliseconds: 0 };

function refusingWorld(platform: string) {
  const ports = memoryPorts({ platform, variables: { HOME: '/home', PATH: '/bin' }, respond: () => NOTHING_FOUND });
  const copies = () => ports.fs.list('/tmp' as AbsolutePath) ?? [];
  return { ports, copies, harness: hostAgentHarness(ports) };
}

describe('failure cases', () => {
  it.each(['claude', 'copilot'] as const)('starts nothing for %s where macOS does not run', async (agent) => {
    // ARRANGE
    const { ports, copies, harness } = refusingWorld('linux');

    // ACT
    const answer = harness.run({ agent, place: PLACE, message: MESSAGE });

    // ASSERT
    await expect(answer).rejects.toThrow('linux');
    expect([ports.ran(), copies()]).toEqual([[], []]);
  });

  it.each(['codex', 'antigravity'] as const)('refuses %s, which cannot keep both layers', async (agent) => {
    // ARRANGE
    const { ports, copies, harness } = refusingWorld('darwin');
    const task = { agent, place: PLACE, message: MESSAGE } as unknown as AgentTask;

    // ACT
    const answer = harness.run(task);

    // ASSERT
    await expect(answer).rejects.toThrow(`cannot run ${agent} isolated`);
    expect([ports.ran(), copies()]).toEqual([[], []]);
  });

  it.each(['claude', 'copilot'] as const)('makes no copy for %s without its token, and names it', async (agent) => {
    // ARRANGE
    const { copies, harness } = refusingWorld('darwin');
    const service = `hancrafted-isolated-${agent}`;

    // ACT
    const answer = harness.run({ agent, place: PLACE, message: MESSAGE });

    // ASSERT
    await expect(answer).rejects.toThrow(service);
    expect(copies()).toEqual([]);
  });
});
