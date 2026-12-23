import type { Ports } from '@hancrafted/kernel';
import { type CliResult, launchCli } from '../launcher.ts';
import { copilotModelFor } from '../promptfoo/judge-config.pure.ts';
import { JUDGE_TIMEOUT_MILLISECONDS, type JudgeOptions } from './claude.ts';
import { copilotSpec } from './copilot.ts';

export const copilotJudgeArgs = (prompt: string, model: string | undefined): string[] => {
  const copilotModel = copilotModelFor(model);
  return ['-p', prompt, '--silent', '--no-ask-user', ...(copilotModel === undefined ? [] : ['--model', copilotModel])];
};

export async function runCopilotJudge(
  ports: Pick<Ports, 'fs' | 'proc' | 'machine'>,
  prompt: string,
  options: JudgeOptions,
): Promise<CliResult> {
  const folder = ports.fs.makeTemporaryDirectory('evals-judge-');
  try {
    return await launchCli(ports, {
      command: options.binary ?? copilotSpec.binaryName,
      args: copilotJudgeArgs(prompt, options.model),
      cwd: folder,
      environment: options.leaseEnvironment,
      timeoutMilliseconds: options.timeoutMilliseconds ?? JUDGE_TIMEOUT_MILLISECONDS,
    });
  } finally {
    ports.fs.remove(folder);
  }
}
