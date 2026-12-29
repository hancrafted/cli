import type { CliResult, JudgeOptions, JudgePorts } from './agent-cli.types.ts';
import { claudeJudgeArgs, claudeSpec } from './claude.pure.ts';
import { copilotJudgeArgs } from './copilot-judge.pure.ts';
import { copilotSpec } from './copilot.pure.ts';
import { launchCli } from './launcher.impure.ts';

const JUDGE_TIMEOUT_MILLISECONDS = 5 * 60_000;

async function inThrowawayFolder(
  ports: JudgePorts,
  command: { binaryName: string; args: readonly string[] },
  options: JudgeOptions,
): Promise<CliResult> {
  const folder = ports.fs.makeTemporaryDirectory('evals-judge-');
  try {
    return await launchCli(ports, {
      command: options.binary ?? command.binaryName,
      args: command.args,
      cwd: folder,
      environment: options.leaseEnvironment,
      timeoutMilliseconds: options.timeoutMilliseconds ?? JUDGE_TIMEOUT_MILLISECONDS,
    });
  } finally {
    ports.fs.remove(folder);
  }
}

export const runClaudeJudge = (ports: JudgePorts, prompt: string, options: JudgeOptions): Promise<CliResult> =>
  inThrowawayFolder(
    ports,
    { binaryName: claudeSpec.binaryName, args: claudeJudgeArgs(prompt, options.model) },
    options,
  );

export const runCopilotJudge = (ports: JudgePorts, prompt: string, options: JudgeOptions): Promise<CliResult> =>
  inThrowawayFolder(
    ports,
    { binaryName: copilotSpec.binaryName, args: copilotJudgeArgs(prompt, options.model) },
    options,
  );
