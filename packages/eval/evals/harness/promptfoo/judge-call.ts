import type { Ports } from '@hancrafted/kernel';
import { runClaudeJudge } from '../adapters/claude.ts';
import { runCopilotJudge } from '../adapters/copilot-judge.ts';
import type { AgentSettings } from '../settings.types.ts';
import { binaryFor } from './agent-choice.ts';
import { judgeAgentFrom, parseJudgeConfig } from './judge-config.pure.ts';
import type { JudgeCall, LeasedCall, ProviderResult } from './shim-protocol.pure.ts';

export async function answerJudgeCall(
  ports: Pick<Ports, 'fs' | 'proc' | 'machine'>,
  settings: AgentSettings,
  { call, leaseEnvironment }: LeasedCall<JudgeCall>,
): Promise<ProviderResult> {
  const config = parseJudgeConfig(call.options.config);
  const agent = judgeAgentFrom(settings.judgeAgent);
  const runJudge = agent === 'copilot' ? runCopilotJudge : runClaudeJudge;
  const result = await runJudge(ports, call.prompt, {
    binary: binaryFor(agent, settings),
    model: config.model,
    leaseEnvironment,
  });
  if (result.timedOut) return { error: 'the judge timed out' };
  if (result.exitCode !== 0) {
    return { error: `the judge exited with exit ${result.exitCode}: ${result.stderr.trim()}` };
  }
  return { output: result.stdout.trim() };
}
