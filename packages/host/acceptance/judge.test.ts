import { hostAgentHarness } from '@hancrafted/host';
import { memoryPorts } from '@hancrafted/host/testing';
import type { AbsolutePath } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';
import { ORDINARY_SHELL } from './support/shell.ts';

const MESSAGE = 'grade this';
const JUDGES = ['claude', 'copilot'] as const;

function judgeWorld(settings = {}) {
  const listings: unknown[] = [];
  const ports = memoryPorts({
    variables: ORDINARY_SHELL,
    respond: ({ cwd }) => {
      listings.push(ports.fs.list(cwd));
      return { code: 0, stdout: 'verdict: good', stderr: '', milliseconds: 0 };
    },
  });
  return { ports, listings, harness: hostAgentHarness(ports, settings) };
}

describe('success cases', () => {
  it.each(JUDGES)('asks %s in an empty folder that it removes, and answers with its words', async (agent) => {
    // ARRANGE
    const { ports, listings, harness } = judgeWorld();
    const nothing: unknown[] = [];

    // ACT
    const reply = await harness.ask({ agent, message: MESSAGE });
    const [started] = ports.ran();

    // ASSERT
    expect(reply).toMatchObject({ output: 'verdict: good', exitCode: 0, timedOut: false });
    expect(started?.command).toBe(agent);
    expect(started?.args).toContain(MESSAGE);
    expect(listings).toEqual([nothing]);
    expect(ports.fs.kindOf(started?.cwd ?? ('/' as AbsolutePath), false)).toBeUndefined();
  });

  it.each(JUDGES)('hands %s the model and the variables of the question', async (agent) => {
    // ARRANGE
    const { ports, harness } = judgeWorld();
    const question = { model: 'a-model', environment: { ADDED: 'yes' } };

    // ACT
    await harness.ask({ agent, message: MESSAGE, ...question });
    const [started] = ports.ran();
    const args = started?.args ?? [];

    // ASSERT
    expect(args[args.indexOf('--model') + 1]).toBe('a-model');
    expect(started?.environment.ADDED).toBe('yes');
  });
});

describe('failure cases', () => {
  it.each(JUDGES)('does not ask the real %s without the consent that the settings ask for', async (agent) => {
    // ARRANGE
    const remedy = 'opt in first';
    const { ports, harness } = judgeWorld({ realCliRemedy: remedy });

    // ACT
    const reply = harness.ask({ agent, message: MESSAGE });

    // ASSERT
    await expect(reply).rejects.toThrow(remedy);
    expect(ports.ran()).toEqual([]);
  });

  it('gives Claude no tool when it judges', async () => {
    // ARRANGE
    const { ports, harness } = judgeWorld();
    const noTools = '';

    // ACT
    await harness.ask({ agent: 'claude', message: MESSAGE });
    const args = ports.ran()[0]?.args ?? [];

    // ASSERT
    expect(args[args.indexOf('--tools') + 1]).toBe(noTools);
    expect(args).not.toContain('--allowedTools');
  });
});

describe('edge cases', () => {
  it.each(JUDGES)('gives %s at least a minute, and names no model when the question has none', async (agent) => {
    // ARRANGE
    const { ports, harness } = judgeWorld();
    const minute = 60_000;

    // ACT
    await harness.ask({ agent, message: MESSAGE });
    const [started] = ports.ran();

    // ASSERT
    expect(started?.timeoutMilliseconds).toBeGreaterThanOrEqual(minute);
    expect(started?.args).not.toContain('--model');
  });
});
