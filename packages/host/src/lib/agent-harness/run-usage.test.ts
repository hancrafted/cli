import type { AbsolutePath, AgentName } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';
import { memoryPorts } from '../memory-ports.impure.ts';
import { hostAgentHarness } from './host-agent-harness.impure.ts';

const RUN_MILLISECONDS = 1234;
const REPORT = JSON.stringify({
  modelMetrics: { a: { usage: { inputTokens: 9, cacheReadTokens: 4, outputTokens: 2 } } },
});

const argumentAfter = (args: readonly string[], flag: string): string | undefined =>
  args.includes(flag) ? args[args.indexOf(flag) + 1] : undefined;

async function runInFolder(agent: AgentName, report: string | undefined) {
  const ports = memoryPorts({
    respond: (request, files) => {
      const file = argumentAfter(request.args, '--usage-output-file');
      if (file !== undefined && report !== undefined) files.write(file, report);
      return { code: 0, stdout: '', stderr: '', milliseconds: RUN_MILLISECONDS };
    },
  });
  const place = { kind: 'folder' as const, root: '/work' as AbsolutePath };
  const answer = await hostAgentHarness({ ...ports, dial: undefined }).run({ agent, message: 'hi', place });
  const file = argumentAfter(ports.ran()[0]?.args ?? [], '--usage-output-file');
  return { answer, ports, file };
}

describe('success cases', () => {
  it('times the CLI process of a run', async () => {
    // ARRANGE
    const expected = RUN_MILLISECONDS;

    // ACT
    const { answer } = await runInFolder('claude', undefined);

    // ASSERT
    expect(answer.milliseconds).toBe(expected);
  });

  it('reads the usage report of Copilot from outside the folder of the run, and removes it', async () => {
    // ARRANGE
    const expected = { inputTokens: 9, cachedInputTokens: 4, outputTokens: 2 };

    // ACT
    const { answer, ports, file } = await runInFolder('copilot', REPORT);

    // ASSERT
    expect(answer.usage).toStrictEqual(expected);
    expect(file?.startsWith('/work/')).toBe(false);
    expect(ports.fs.kindOf(file as AbsolutePath, false)).toBeUndefined();
  });
});

describe('failure cases', () => {
  it('answers without usage when Copilot wrote no report, such as a run stopped at its timeout', async () => {
    // ARRANGE
    const expected = RUN_MILLISECONDS;

    // ACT
    const { answer } = await runInFolder('copilot', undefined);

    // ASSERT
    expect([answer.milliseconds, answer.usage]).toEqual([expected, undefined]);
  });
});

describe('edge cases', () => {
  it('asks no other CLI for a usage report', async () => {
    // ARRANGE
    const nothing = undefined;

    // ACT
    const { file } = await runInFolder('claude', REPORT);

    // ASSERT
    expect(file).toBe(nothing);
  });
});
