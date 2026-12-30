import { memoryPorts } from '@hancrafted/host/testing';
import type { AbsolutePath } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';
import { withAgentHarness } from '../testing/agent-harness.ts';
import { answerProviderCall } from './provider-call.ts';
import type { ProviderCall } from './shim-protocol.pure.ts';

const STORED_RUN = '/repo/evals/skills/refine/results/2026-old/promptfoo.json';
const RUN_MILLISECONDS = 1500;

const call: ProviderCall = {
  run: {
    repo: '/repo',
    skillFolder: '/repo/evals/skills/refine',
    ref: 'HEAD',
    runId: 'a1b2c3d4',
    receiverPort: 49_321,
    self: [],
  },
  options: { config: { agent: 'claude' } },
  prompt: 'hi',
  context: { vars: {} },
  occurrence: 0,
};

async function answerWith(result: Readonly<Record<string, unknown>>) {
  const stdout = JSON.stringify({ type: 'result', is_error: false, result: 'done', ...result });
  const ports = memoryPorts({
    respond: (request, files) => {
      if (request.command === 'tar') files.write(`${request.args[3]}/skills/refine/SKILL.md`, '---\n');
      return request.command === 'claude'
        ? { code: 0, stdout, stderr: '', milliseconds: RUN_MILLISECONDS }
        : { code: 0, stdout: '', stderr: '', milliseconds: 0 };
    },
  });
  const agentPorts = withAgentHarness(ports, { live: true, claudeBinary: 'claude' });
  return answerProviderCall(agentPorts, { call, leaseEnvironment: {} });
}

const MODEL = { inputTokens: 10, cacheReadInputTokens: 30, cacheCreationInputTokens: 0, outputTokens: 5 };

describe('success cases', () => {
  it('puts the duration and usage in the row metadata, and fills the promptfoo token and cost fields', async () => {
    // ARRANGE
    const usage = { inputTokens: 40, cachedInputTokens: 30, outputTokens: 5, costDollars: 0.25 };
    const tokenUsage = {
      prompt: 40,
      completion: 5,
      total: 45,
      numRequests: 1,
      completionDetails: { cacheReadInputTokens: 30 },
    };

    // ACT
    const answer = await answerWith({ total_cost_usd: 0.25, modelUsage: { a: MODEL } });

    // ASSERT
    expect(answer).toMatchObject({ metadata: { milliseconds: RUN_MILLISECONDS, usage }, tokenUsage, cost: 0.25 });
  });
});

describe('failure cases', () => {
  it('leaves the promptfoo fields out when the agent reports no usage', async () => {
    // ARRANGE
    const absent = ['cost', 'tokenUsage'];

    // ACT
    const answer = await answerWith({});

    // ASSERT
    expect(absent.filter((name) => name in answer)).toEqual([]);
  });
});

describe('edge cases', () => {
  it('re-grades a run stored before runs were measured, without spending tokens', async () => {
    // ARRANGE
    const ports = memoryPorts();
    const stored = { provider: { id: 'agent:claude' }, prompt: { raw: call.prompt }, vars: {} };
    const saved = { results: { results: [{ ...stored, response: { output: 'old', metadata: { exitCode: 0 } } }] } };
    ports.fs.makeDirectory('/repo/evals/skills/refine/results/2026-old' as AbsolutePath, false);
    ports.fs.write(STORED_RUN as AbsolutePath, JSON.stringify(saved));
    const expected = { output: 'old', metadata: { exitCode: 0, regradedFrom: '2026-old' } };

    // ACT
    const answer = await answerProviderCall(withAgentHarness(ports, { live: false }), {
      call: { ...call, run: { ...call.run, regradeFrom: STORED_RUN } },
      leaseEnvironment: {},
    });

    // ASSERT
    expect(answer).toStrictEqual(expected);
  });
});
