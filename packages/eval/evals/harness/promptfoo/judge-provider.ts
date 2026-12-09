import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { withoutGitVariables } from '../git-environment.ts';
import { runProcess } from '../process.ts';
import { binaryFor } from './agent-choice.pure.ts';
import { judgeArgs, parseJudgeConfig, type JudgeConfig } from './judge-args.pure.ts';

const TIMEOUT_MILLISECONDS = 5 * 60_000;

interface ProviderOptions {
  readonly id?: string;
  readonly config?: unknown;
}

/**
 * promptfoo loads this file as the provider of `llm-rubric` assertions: it sends the grading prompt to one tool-less
 * `claude -p` call in an empty throwaway folder, with no tracing, so a judge never reaches Phoenix or the repo.
 */
export default class JudgeProvider {
  private readonly config: JudgeConfig;
  private readonly binary: string;

  constructor(options: ProviderOptions = {}) {
    this.config = parseJudgeConfig(options.config);
    this.binary = binaryFor('claude', process.env) ?? 'claude';
  }

  id(): string {
    return 'agent:claude-judge';
  }

  async callApi(prompt: string): Promise<{ output: string } | { error: string }> {
    const folder = await mkdtemp(path.join(tmpdir(), 'evals-judge-'));
    try {
      const result = await runProcess({
        command: this.binary,
        args: judgeArgs(prompt, this.config.model),
        cwd: folder,
        env: { ...withoutGitVariables(process.env), CLAUDECODE: undefined },
        timeoutMilliseconds: TIMEOUT_MILLISECONDS,
      });
      if (result.timedOut) return { error: 'the judge timed out' };
      if (result.exitCode !== 0)
        return { error: `the judge exited with exit ${result.exitCode}: ${result.stderr.trim()}` };
      return { output: result.stdout.trim() };
    } finally {
      await rm(folder, { recursive: true, force: true });
    }
  }
}
