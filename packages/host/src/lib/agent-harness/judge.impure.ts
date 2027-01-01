import type { AgentQuestion, AgentReply } from '@hancrafted/kernel';

import type { JudgePorts } from './agent-cli.types.ts';
import { claudeJudgeArgs, claudeSpec } from './claude.pure.ts';
import { copilotJudgeArgs } from './copilot-judge.pure.ts';
import { copilotSpec } from './copilot.pure.ts';
import { launchCli } from './launcher.impure.ts';

const JUDGE_TIMEOUT_MILLISECONDS = 5 * 60_000;

const JUDGES = {
  claude: { binaryName: claudeSpec.binaryName, args: claudeJudgeArgs },
  copilot: { binaryName: copilotSpec.binaryName, args: copilotJudgeArgs },
};

export async function runJudge(
  ports: JudgePorts,
  question: AgentQuestion,
  binary: string | undefined,
): Promise<AgentReply> {
  const judge = JUDGES[question.agent];
  const folder = ports.fs.makeTemporaryDirectory('evals-judge-');
  try {
    const { stdout, ...ended } = await launchCli(ports, {
      command: binary ?? judge.binaryName,
      args: judge.args(question.message, question.model),
      cwd: folder,
      environment: question.environment,
      timeoutMilliseconds: JUDGE_TIMEOUT_MILLISECONDS,
    });
    return { output: stdout, ...ended };
  } finally {
    ports.fs.remove(folder);
  }
}
