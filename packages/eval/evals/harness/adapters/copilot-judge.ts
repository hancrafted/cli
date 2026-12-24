import type { Ports } from '@hancrafted/kernel';
import { under } from '../absolute.pure.ts';
import { type CliResult, launchCli } from '../launcher.ts';
import { copilotModelFor } from '../promptfoo/judge-config.pure.ts';
import { JUDGE_TIMEOUT_MILLISECONDS, type JudgeOptions } from './claude.ts';
import { copilotSpec, PERSONAL_VARIABLES } from './copilot.ts';

export const copilotJudgeArgs = (model: string | undefined): string[] => [
  '--silent',
  '--no-ask-user',
  '--no-custom-instructions',
  '--disable-builtin-mcps',
  '--available-tools=',
  ...(model === undefined ? [] : ['--model', model]),
];

export async function runCopilotJudge(
  ports: Pick<Ports, 'fs' | 'proc' | 'machine'>,
  prompt: string,
  options: JudgeOptions,
): Promise<CliResult> {
  const folder = ports.fs.makeTemporaryDirectory('evals-judge-');
  const settingsFolder = under(folder, 'settings');
  const workingFolder = under(folder, 'work');
  try {
    ports.fs.makeDirectory(settingsFolder, false);
    ports.fs.makeDirectory(workingFolder, false);
    return await launchCli(ports, {
      command: options.binary ?? copilotSpec.binaryName,
      args: copilotJudgeArgs(copilotModelFor(options.model)),
      input: prompt,
      cwd: workingFolder,
      environment: { ...options.leaseEnvironment, COPILOT_HOME: settingsFolder },
      withheldVariables: PERSONAL_VARIABLES,
      timeoutMilliseconds: options.timeoutMilliseconds ?? JUDGE_TIMEOUT_MILLISECONDS,
    });
  } finally {
    ports.fs.remove(folder);
  }
}
