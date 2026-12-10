import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import JudgeProvider from './judge-provider.ts';

const scratch = mkdtempSync(path.join(tmpdir(), 'judge-provider-test-'));
afterAll(() => rmSync(scratch, { recursive: true, force: true }));

const log = path.join(scratch, 'calls.log');
const REPLY = '{"pass": true, "score": 1, "reason": "stand-in"}';

/** A stand-in `claude`: logs its arguments and working directory, replies with REPLY, exits with JUDGE_EXIT. */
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

describe('judge provider', () => {
  describe('success cases', () => {
    it('sends the grading prompt to one tool-less claude call and returns its reply', async () => {
      // ARRANGE
      const judge = new JudgeProvider({ config: { model: 'sonnet' } });

      // ACT
      const result = await judge.callApi('grade this output');

      // ASSERT
      expect(result).toEqual({ output: REPLY });
      const [folder, ...args] = readFileSync(log, 'utf8').trimEnd().split('\n');
      expect(args).toEqual(expect.arrayContaining(['-p', 'grade this output', '--tools', '', '--model', 'sonnet']));
      expect(folder).toContain('evals-judge-');
    });

    it('runs in a throwaway folder it removes afterwards', async () => {
      // ACT
      await new JudgeProvider().callApi('grade');

      // ASSERT
      const [folder = ''] = readFileSync(log, 'utf8').split('\n');
      expect(() => readFileSync(folder)).toThrow();
      expect(path.dirname(folder)).not.toBe(process.cwd());
    });

    it('names itself so promptfoo labels the judge', () => {
      // ASSERT
      expect(new JudgeProvider().id()).toBe('agent:claude-judge');
    });
  });

  describe('failure cases', () => {
    it('refuses to start without EVALS_LIVE=1 or a stand-in binary, naming the opt-in', () => {
      // ARRANGE
      delete process.env.EVALS_CLAUDE_BIN;

      // ASSERT
      expect(() => new JudgeProvider()).toThrow(/EVALS_LIVE=1/);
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
});
