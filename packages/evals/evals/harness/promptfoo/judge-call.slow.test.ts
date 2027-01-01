import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { afterAll, describe, expect, it } from 'vitest';

import { withAgentHarness } from '../testing/agent-harness.ts';
import { hostPorts } from '../testing/host-ports.ts';
import { answerJudgeCall } from './judge-call.ts';

const scratch = mkdtempSync(path.join(tmpdir(), 'judge-call-test-'));
afterAll(() => rmSync(scratch, { recursive: true, force: true }));

const log = path.join(scratch, 'calls.log');
const REPLY = '{"pass": true, "score": 1, "reason": "stand-in"}';

const standIn = path.join(scratch, 'claude-stand-in.sh');
writeFileSync(
  standIn,
  `#!/usr/bin/env bash\nprintf '%s\\n' "$PWD" "$@" > "${log}"\nprintf '%s' "$JUDGE_REPLY"\nexit "\${JUDGE_EXIT:-0}"\n`,
);
chmodSync(standIn, 0o755);

const portsWith = (extra: Record<string, string> = {}) =>
  hostPorts({ PATH: '/usr/bin:/bin', JUDGE_REPLY: REPLY, ...extra });
const settings = { live: false, claudeBinary: standIn };
const call = (config?: unknown) => ({ options: { config }, prompt: 'grade this output' });

describe('success cases', () => {
  it('sends the grading prompt to one tool-less claude call and returns its reply', async () => {
    // ARRANGE
    const expectedArgs = ['-p', 'grade this output', '--tools', '', '--model', 'sonnet'];

    // ACT
    const result = await answerJudgeCall(withAgentHarness(portsWith(), settings), settings, {
      call: call({ model: 'sonnet' }),
      leaseEnvironment: {},
    });

    // ASSERT
    expect(result).toEqual({ output: REPLY });
    const [folder, ...args] = readFileSync(log, 'utf8').trimEnd().split('\n');
    expect(args).toEqual(expect.arrayContaining(expectedArgs));
    expect(folder).toContain('evals-judge-');
  });

  it('runs in a throwaway folder it removes afterwards', async () => {
    // ARRANGE
    const ports = portsWith();

    // ACT
    await answerJudgeCall(withAgentHarness(ports, settings), settings, { call: call(), leaseEnvironment: {} });

    // ASSERT
    const [folder = ''] = readFileSync(log, 'utf8').split('\n');
    expect(ports.fs.kindOf(folder as never, false)).toBeUndefined();
  });
});

describe('failure cases', () => {
  it('refuses to start without the live opt-in or a stand-in binary, naming the opt-in', async () => {
    // ARRANGE
    const refusal = /EVALS_LIVE=1/;

    // ACT
    const start = answerJudgeCall(
      withAgentHarness(portsWith(), { live: false }),
      { live: false },
      { call: call(), leaseEnvironment: {} },
    );

    // ASSERT
    await expect(start).rejects.toThrow(refusal);
  });

  it('returns an error, not a verdict, when claude exits non-zero', async () => {
    // ARRANGE
    const ports = portsWith({ JUDGE_EXIT: '3' });

    // ACT
    const result = await answerJudgeCall(withAgentHarness(ports, settings), settings, {
      call: call(),
      leaseEnvironment: {},
    });

    // ASSERT
    expect(result).toEqual({ error: expect.stringContaining('exit 3') });
  });
});

describe('edge cases', () => {
  it('leaves --model out when its config names none, so the CLI default holds', async () => {
    // ARRANGE
    const ports = portsWith();

    // ACT
    await answerJudgeCall(withAgentHarness(ports, settings), settings, { call: call(), leaseEnvironment: {} });

    // ASSERT
    const [, ...args] = readFileSync(log, 'utf8').trimEnd().split('\n');
    expect(args).not.toContain('--model');
  });

  it('refuses a judge config whose model is not a string', async () => {
    // ARRANGE
    const refusal = /judge config/;

    // ACT
    const answer = answerJudgeCall(withAgentHarness(portsWith(), settings), settings, {
      call: call({ model: 3 }),
      leaseEnvironment: {},
    });

    // ASSERT
    await expect(answer).rejects.toThrow(refusal);
  });
});
