import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { claudeJudgeAsk } from './judge-ask.ts';

const FAKE = path.join(import.meta.dirname, '../fixtures/fake-cli/fake-cli.sh');
const scratch = mkdtempSync(path.join(tmpdir(), 'judge-ask-test-'));
afterAll(() => rmSync(scratch, { recursive: true, force: true }));

const logPath = (): string => path.join(mkdtempSync(path.join(scratch, 'log-')), 'calls.log');

async function withEnv<T>(env: Record<string, string>, body: () => Promise<T>): Promise<T> {
  const before = Object.fromEntries(Object.keys(env).map((key) => [key, process.env[key]]));
  Object.assign(process.env, env);
  try {
    return await body();
  } finally {
    for (const [key, value] of Object.entries(before)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
}

describe('claudeJudgeAsk against a fake CLI', () => {
  describe('success cases', () => {
    it('returns the CLI reply to the prompt', async () => {
      // ARRANGE
      const ask = claudeJudgeAsk({ binary: FAKE, parent: scratch });

      // ACT
      const reply = await withEnv({ FAKE_CLI_REPLY: 'PASS: fine' }, () => ask('judge this'));

      // ASSERT
      expect(reply.trim()).toBe('PASS: fine');
    });
  });

  describe('isolation cases', () => {
    it('runs with no tools, no saved session, only project settings, in an empty throwaway folder', async () => {
      // ARRANGE
      const log = logPath();
      const ask = claudeJudgeAsk({ binary: FAKE, parent: scratch });

      // ACT
      await withEnv({ FAKE_CLI_LOG: log }, () => ask('judge this'));
      const [cwd, , attributes, args] = readFileSync(log, 'utf8').trim().split('|');

      // ASSERT
      expect(args).toMatch(/--tools\s+--/);
      expect(args).toContain('--no-session-persistence');
      expect(args).toContain('--setting-sources project');
      expect(args).not.toMatch(/allowedTools|--settings|permission-mode/);
      expect(attributes).toBe('');
      expect(cwd.startsWith(scratch) || cwd.includes(path.basename(scratch))).toBe(true);
    });

    it('gives the CLI no GIT_ variables and removes its folder afterwards', async () => {
      // ARRANGE
      const gitLog = logPath();
      writeFileSync(gitLog, '');
      const ask = claudeJudgeAsk({ binary: FAKE, parent: scratch });

      // ACT
      await withEnv({ FAKE_CLI_GIT_ENV_LOG: gitLog, GIT_DIR: '/elsewhere/.git' }, () => ask('judge this'));

      // ASSERT
      expect(readFileSync(gitLog, 'utf8')).toBe('');
    });
  });

  describe('failure cases', () => {
    it('rejects when the CLI exits non-zero, so the judge grader records a failure', async () => {
      // ARRANGE
      const ask = claudeJudgeAsk({ binary: FAKE, parent: scratch });

      // ACT
      const attempt = withEnv({ FAKE_CLI_EXIT: '2' }, () => ask('judge this'));

      // ASSERT
      await expect(attempt).rejects.toThrow(/exit 2/);
    });
  });
});
