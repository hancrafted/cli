import { memoryPorts } from '@hancrafted/host/testing';
import { describe, expect, it } from 'vitest';

import { withAgentHarness } from '../testing/agent-harness.ts';
import { answerJudgeCall } from './judge-call.ts';

const REPLY = '{"pass": true, "score": 1, "reason": "stand-in"}';
const BINARIES = { claudeBinary: 'claude-stand-in', copilotBinary: 'copilot-stand-in' };
const leased = { call: { options: { config: { model: 'sonnet' } }, prompt: 'grade this' }, leaseEnvironment: {} };

const portsReplying = (result: { code?: number; stderr?: string; timedOut?: boolean } = {}) =>
  memoryPorts({ respond: () => ({ code: 0, stdout: `${REPLY}\n`, stderr: '', milliseconds: 0, ...result }) });

describe('success cases', () => {
  it('starts only the Copilot CLI when the settings name copilot, with the mapped model', async () => {
    // ARRANGE
    const ports = portsReplying();
    const expectedArgs = ['-p', 'grade this', '--silent', '--no-ask-user', '--model', 'claude-sonnet-5.5'];

    // ACT
    const result = await answerJudgeCall(
      withAgentHarness(ports, { live: false, ...BINARIES, judgeAgent: 'copilot' }),
      { live: false, ...BINARIES, judgeAgent: 'copilot' },
      leased,
    );

    // ASSERT
    expect(result).toEqual({ output: REPLY });
    expect(ports.ran().map(({ command, args }) => ({ command, args }))).toEqual([
      { command: BINARIES.copilotBinary, args: expectedArgs },
    ]);
  });

  it('starts only the Claude CLI when the settings name no judge agent', async () => {
    // ARRANGE
    const ports = portsReplying();

    // ACT
    await answerJudgeCall(withAgentHarness(ports, { live: false, ...BINARIES }), { live: false, ...BINARIES }, leased);

    // ASSERT
    expect(ports.ran().map(({ command }) => command)).toEqual([BINARIES.claudeBinary]);
  });

  it('runs the real copilot under the live opt-in', async () => {
    // ARRANGE
    const ports = portsReplying();
    const expected = ['copilot'];

    // ACT
    await answerJudgeCall(
      withAgentHarness(ports, { live: true, judgeAgent: 'copilot' }),
      { live: true, judgeAgent: 'copilot' },
      leased,
    );

    // ASSERT
    expect(ports.ran().map(({ command }) => command)).toEqual(expected);
  });
});

describe('failure cases', () => {
  it('refuses the real Copilot judge without the opt-in, even beside a Claude stand-in', async () => {
    // ARRANGE
    const ports = portsReplying();
    const settings = { live: false, claudeBinary: BINARIES.claudeBinary, judgeAgent: 'copilot' };

    // ACT
    const answer = answerJudgeCall(withAgentHarness(ports, settings), settings, leased);

    // ASSERT
    await expect(answer).rejects.toThrow(/real copilot CLI .*EVALS_LIVE=1/);
    expect(ports.ran()).toEqual([]);
  });

  it('refuses an unknown judge agent and starts no CLI', async () => {
    // ARRANGE
    const ports = portsReplying();

    // ACT
    const answer = answerJudgeCall(
      withAgentHarness(ports, { live: true, judgeAgent: 'gemini' }),
      { live: true, judgeAgent: 'gemini' },
      leased,
    );

    // ASSERT
    await expect(answer).rejects.toThrow(/EVALS_JUDGE_AGENT/);
    expect(ports.ran()).toEqual([]);
  });

  it.each([
    [{ code: 3, stderr: 'no login' }, 'the judge exited with exit 3: no login'],
    [{ timedOut: true }, 'the judge timed out'],
  ])('returns an error, not a verdict, when the Copilot run ends with %j', async (ending, expected) => {
    // ARRANGE
    const ports = portsReplying(ending);

    // ACT
    const result = await answerJudgeCall(
      withAgentHarness(ports, { live: true, judgeAgent: 'copilot' }),
      { live: true, judgeAgent: 'copilot' },
      leased,
    );

    // ASSERT
    expect(result).toEqual({ error: expected });
  });
});

describe('edge cases', () => {
  it('runs the Copilot judge in a throwaway folder it removes afterwards', async () => {
    // ARRANGE
    const ports = portsReplying();

    // ACT
    await answerJudgeCall(
      withAgentHarness(ports, { live: true, judgeAgent: 'copilot' }),
      { live: true, judgeAgent: 'copilot' },
      leased,
    );

    // ASSERT
    const folder = ports.ran()[0]?.cwd;
    expect(folder).toContain('evals-judge-');
    expect(ports.fs.kindOf(folder as never, false)).toBeUndefined();
  });
});
