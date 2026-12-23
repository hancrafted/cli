import type { Ports } from '@hancrafted/kernel';
import { runClaudeJudge } from '../adapters/claude.ts';
import { runCopilotJudge } from '../adapters/copilot-judge.ts';
import type { AgentSettings } from '../settings.types.ts';
import { binaryFor } from './agent-choice.ts';
import { parseJudgeConfig } from './judge-config.pure.ts';
import type { JudgeCall, LeasedCall, ProviderResult } from './shim-protocol.pure.ts';

const JUDGES = { claude: runClaudeJudge, copilot: runCopilotJudge } as const;

export async function answerJudgeCall(
  ports: Pick<Ports, 'fs' | 'proc' | 'machine'>,
  settings: AgentSettings,
  { call, leaseEnvironment }: LeasedCall<JudgeCall>,
): Promise<ProviderResult> {
  const config = parseJudgeConfig(call.options.config);
  const result = await JUDGES[config.agent](ports, call.prompt, {
    binary: binaryFor(config.agent, settings),
    model: config.model,
    leaseEnvironment,
  });
  if (result.timedOut) return { error: 'the judge timed out' };
  if (result.exitCode !== 0) {
    return { error: `the judge exited with exit ${result.exitCode}: ${result.stderr.trim()}` };
  }
  return { output: result.stdout.trim() };
}
