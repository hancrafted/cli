import { runClaudeJudge } from '../adapters/claude.ts';
import { binaryFor } from './agent-choice.pure.ts';
import { parseJudgeConfig, type JudgeConfig } from './judge-args.pure.ts';

interface ProviderOptions {
  readonly id?: string;
  readonly config?: unknown;
}

export default class JudgeProvider {
  private readonly config: JudgeConfig;
  private readonly binary: string | undefined;

  constructor(options: ProviderOptions = {}) {
    this.config = parseJudgeConfig(options.config);
    this.binary = binaryFor('claude', process.env);
  }

  id(): string {
    return 'agent:claude-judge';
  }

  async callApi(prompt: string): Promise<{ output: string } | { error: string }> {
    const result = await runClaudeJudge(prompt, {
      binary: this.binary,
      model: this.config.model,
      parentEnvironment: process.env,
    });
    if (result.timedOut) return { error: 'the judge timed out' };
    if (result.exitCode !== 0)
      return { error: `the judge exited with exit ${result.exitCode}: ${result.stderr.trim()}` };
    return { output: result.stdout.trim() };
  }
}
