import type { AgentLaunchSettings, AgentName } from '@hancrafted/kernel';

export function refusalFor(agent: AgentName, settings: AgentLaunchSettings): string | undefined {
  if (agent === 'fake' || settings.binaries?.[agent] !== undefined || settings.realCliRemedy === undefined) {
    return undefined;
  }
  return `a run against the real ${agent} CLI spends subscription runs; ${settings.realCliRemedy}`;
}

export function binaryFor(agent: AgentName, settings: AgentLaunchSettings): string | undefined {
  const refusal = refusalFor(agent, settings);
  if (refusal !== undefined) throw new Error(refusal);
  return agent === 'fake' ? undefined : settings.binaries?.[agent];
}
