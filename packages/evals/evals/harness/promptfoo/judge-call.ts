import type { AgentHarness } from '@hancrafted/kernel';

import type { AgentSettings } from '../settings.types.ts';
import { judgeAgentFrom, parseJudgeConfig } from './judge-config.pure.ts';
import type { JudgeCall, LeasedCall, ProviderResult } from './shim-protocol.pure.ts';

export async function answerJudgeCall(
  ports: { readonly agentHarness: AgentHarness },
  settings: AgentSettings,
  { call, leaseEnvironment }: LeasedCall<JudgeCall>,
): Promise<ProviderResult> {
  const config = parseJudgeConfig(call.options.config);
  const result = await ports.agentHarness.ask({
    agent: judgeAgentFrom(settings.judgeAgent),
    message: call.prompt,
    model: config.model,
    environment: leaseEnvironment,
  });
  if (result.timedOut) return { error: 'the judge timed out' };
  if (result.exitCode !== 0) {
    return { error: `the judge exited with exit ${result.exitCode}: ${result.stderr.trim()}` };
  }
  return { output: result.output.trim() };
}
