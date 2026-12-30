import type { AbsolutePath } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';
import { memoryPorts } from '../memory-ports.impure.ts';
import { hostAgentHarness } from './host-agent-harness.impure.ts';

const AGENT_TIMEOUT_MILLISECONDS = 1_200_000;
const JUDGE_TIMEOUT_MILLISECONDS = 300_000;
const TASK = { agent: 'claude', message: 'hi', place: { kind: 'folder', root: '/work' as AbsolutePath } } as const;

const launched = (ports: ReturnType<typeof memoryPorts>) =>
  ports.ran().map(({ command, timeoutMilliseconds }) => ({ command, timeoutMilliseconds }));

describe('success cases', () => {
  it('gives the agent CLI 20 minutes', async () => {
    // ARRANGE
    const ports = memoryPorts();
    const expected = [{ command: 'claude', timeoutMilliseconds: AGENT_TIMEOUT_MILLISECONDS }];

    // ACT
    await hostAgentHarness(ports).run(TASK);

    // ASSERT
    expect(launched(ports)).toEqual(expected);
  });

  it.each(['claude', 'copilot'] as const)('gives the %s judge 5 minutes', async (agent) => {
    // ARRANGE
    const ports = memoryPorts();
    const expected = [{ command: agent, timeoutMilliseconds: JUDGE_TIMEOUT_MILLISECONDS }];

    // ACT
    await hostAgentHarness(ports).ask({ agent, message: 'grade this' });

    // ASSERT
    expect(launched(ports)).toEqual(expected);
  });
});

describe('failure cases', () => {
  it('launches no judge when the settings refuse the real CLI', async () => {
    // ARRANGE
    const ports = memoryPorts();
    const refusal = /opt in first/;

    // ACT
    const answer = hostAgentHarness(ports, { realCliRemedy: 'opt in first' }).ask({
      agent: 'claude',
      message: 'grade this',
    });

    // ASSERT
    await expect(answer).rejects.toThrow(refusal);
    expect(launched(ports)).toEqual([]);
  });
});

describe('edge cases', () => {
  it('keeps the timeout that the task names instead of 20 minutes', async () => {
    // ARRANGE
    const ports = memoryPorts();
    const timeoutMilliseconds = 1_000;
    const expected = [{ command: 'claude', timeoutMilliseconds }];

    // ACT
    await hostAgentHarness(ports).run({ ...TASK, timeoutMilliseconds });

    // ASSERT
    expect(launched(ports)).toEqual(expected);
  });

  it.each([
    { agent: 'claude', after: 'nothing', stdout: '', answered: false },
    { agent: 'claude', after: 'a start alone', stdout: '{"type":"system","subtype":"init"}', answered: false },
    {
      agent: 'claude',
      after: 'a message of the model',
      stdout: '{"type":"assistant","message":{"content":[]}}',
      answered: true,
    },
    { agent: 'copilot', after: 'nothing', stdout: '', answered: false },
    { agent: 'copilot', after: 'an error alone', stdout: '{"type":"session.error","data":{}}', answered: false },
    {
      agent: 'copilot',
      after: 'a message of the model',
      stdout: '{"type":"assistant.message","data":{}}',
      answered: true,
    },
  ] as const)(
    'says for $agent after $after whether the model answered, for a timeout and for an end with code 0',
    async ({ agent, stdout, answered }) => {
      // ARRANGE
      const ended = { stdout, stderr: '', milliseconds: 1 };
      const stopped = memoryPorts({ respond: () => ({ ...ended, code: null, timedOut: true }) });
      const finished = memoryPorts({ respond: () => ({ ...ended, code: 0 }) });

      // ACT
      const answers = [
        await hostAgentHarness(stopped).run({ ...TASK, agent }),
        await hostAgentHarness(finished).run({ ...TASK, agent }),
      ];

      // ASSERT
      expect(answers.map((answer) => answer.modelAnswered)).toEqual([answered, answered]);
    },
  );

  it('says nothing about the model for an agent CLI whose stream does not show it', async () => {
    // ARRANGE
    const ports = memoryPorts();

    // ACT
    const answer = await hostAgentHarness(ports).run({ ...TASK, agent: 'codex' });

    // ASSERT
    expect(answer).not.toHaveProperty('modelAnswered');
  });
});
