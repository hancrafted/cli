import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import JudgeProvider from './judge-provider.ts';

const scratch = mkdtempSync(path.join(tmpdir(), 'judge-provider-test-'));
afterAll(() => rmSync(scratch, { recursive: true, force: true }));

const log = path.join(scratch, 'calls.log');
const REPLY = '{"pass": true, "score": 1, "reason": "stand-in"}';

const standIn = path.join(scratch, 'claude-stand-in.sh');
writeFileSync(
  standIn,
  `#!/usr/bin/env bash\nprintf '%s\\n' "$PWD" "$@" > "${log}"\nprintf '%s' "$JUDGE_REPLY"\nexit "\${JUDGE_EXIT:-0}"\n`,
);
chmodSync(standIn, 0o755);

const saved = { ...process.env };
beforeEach(() => {
  process.env.EVALS_CLAUDE_BIN = standIn;
  process.env.JUDGE_REPLY = REPLY;
  delete process.env.EVALS_LIVE;
  delete process.env.JUDGE_EXIT;
});
afterEach(() => {
  process.env = { ...saved };
});

describe('success cases', () => {
  it('sends the grading prompt to one tool-less claude call and returns its reply', async () => {
    // ARRANGE
    const judge = new JudgeProvider({ config: { model: 'sonnet' } });
    const expectedArgs = ['-p', 'grade this output', '--tools', '', '--model', 'sonnet'];

    // ACT
    const result = await judge.callApi('grade this output');

    // ASSERT
    expect(result).toEqual({ output: REPLY });
    const [folder, ...args] = readFileSync(log, 'utf8').trimEnd().split('\n');
    expect(args).toEqual(expect.arrayContaining(expectedArgs));
    expect(folder).toContain('evals-judge-');
  });

  it('runs in a throwaway folder it removes afterwards', async () => {
    // ARRANGE
    const judge = new JudgeProvider();

    // ACT
    await judge.callApi('grade');

    // ASSERT
    const [folder = ''] = readFileSync(log, 'utf8').split('\n');
    expect(() => readFileSync(folder)).toThrow();
    expect(path.dirname(folder)).not.toBe(process.cwd());
  });

  it('names itself so promptfoo labels the judge', () => {
    // ARRANGE
    const expected = 'agent:claude-judge';

    // ACT
    const id = new JudgeProvider().id();

    // ASSERT
    expect(id).toBe(expected);
  });
});

describe('failure cases', () => {
  it('refuses to start without EVALS_LIVE=1 or a stand-in binary, naming the opt-in', () => {
    // ARRANGE
    delete process.env.EVALS_CLAUDE_BIN;
    const refusal = /EVALS_LIVE=1/;

    // ACT
    const start = () => new JudgeProvider();

    // ASSERT
    expect(start).toThrow(refusal);
  });

  it('returns an error, not a verdict, when claude exits non-zero', async () => {
    // ARRANGE
    process.env.JUDGE_EXIT = '3';

    // ACT
    const result = await new JudgeProvider().callApi('grade');

    // ASSERT
    expect(result).toEqual({ error: expect.stringContaining('exit 3') });
  });
});

describe('edge cases', () => {
  it('leaves --model out when its config names none, so the CLI default holds', async () => {
    // ARRANGE
    const judge = new JudgeProvider();

    // ACT
    await judge.callApi('grade');

    // ASSERT
    const [, ...args] = readFileSync(log, 'utf8').trimEnd().split('\n');
    expect(args).not.toContain('--model');
  });
});
