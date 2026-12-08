import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { withoutGitVariables } from '../core/git-environment.ts';
import type { Ask } from '../core/judge.ts';
import { runProcess } from './process.ts';

const DEFAULT_TIMEOUT_MILLISECONDS = 5 * 60_000;

export interface JudgeAskOptions {
  readonly binary?: string;
  readonly model?: string;
  readonly timeoutMilliseconds?: number;
  readonly parent?: string;
}

const judgeArgs = (prompt: string, model: string | undefined): string[] => [
  '-p',
  prompt,
  '--output-format',
  'text',
  '--tools',
  '',
  '--no-session-persistence',
  '--setting-sources',
  'project',
  ...(model === undefined ? [] : ['--model', model]),
];

const judgeEnvironment = (): NodeJS.ProcessEnv => ({
  ...withoutGitVariables(process.env),
  CLAUDECODE: undefined,
  EVAL_RUN_ATTRIBUTES: undefined,
});

async function runJudge(prompt: string, folder: string, options: JudgeAskOptions): Promise<string> {
  const result = await runProcess({
    command: options.binary ?? process.env.EVALS_CLAUDE_BIN ?? 'claude',
    args: judgeArgs(prompt, options.model),
    cwd: folder,
    env: judgeEnvironment(),
    timeoutMilliseconds: options.timeoutMilliseconds ?? DEFAULT_TIMEOUT_MILLISECONDS,
  });
  if (result.timedOut) throw new Error('the judge timed out');
  if (result.exitCode !== 0) throw new Error(`the judge exited with exit ${result.exitCode}: ${result.stderr.trim()}`);
  return result.stdout;
}

/**
 * An `Ask` for `judgeGrader`: one headless `claude -p` call with no tools, in an empty throwaway folder,
 * with no saved session, no user settings and no tracing, so a judge never touches Phoenix or the repo.
 */
export function claudeJudgeAsk(options: JudgeAskOptions = {}): Ask {
  return async (prompt) => {
    const folder = await mkdtemp(path.join(options.parent ?? tmpdir(), 'evals-judge-'));
    try {
      return await runJudge(prompt, folder, options);
    } finally {
      await rm(folder, { recursive: true, force: true });
    }
  };
}
