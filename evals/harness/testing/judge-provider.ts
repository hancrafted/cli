import { spawnSync } from 'node:child_process';

interface ProviderOptions {
  readonly config?: unknown;
}

export default class JudgeProvider {
  private readonly config: unknown;

  constructor(options: ProviderOptions = {}) {
    this.config = options.config;
  }

  id(): string {
    return 'hancrafted:judge';
  }

  async callApi(prompt: string): Promise<{ output: string } | { error: string }> {
    const input = JSON.stringify({ options: { config: this.config }, prompt });
    const { error, status, stdout, stderr } = spawnSync('hancrafted', ['evals', 'judge'], { input, encoding: 'utf8' });
    if (error !== undefined) return { error: `cannot start hancrafted: ${error.message}` };
    if (status !== 0) return { error: `hancrafted evals judge exited with ${status}: ${stderr.trim()}` };
    return JSON.parse(stdout) as { output: string } | { error: string };
  }
}
