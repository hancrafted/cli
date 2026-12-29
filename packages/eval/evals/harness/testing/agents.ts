import { hostAgents } from '@hancrafted/host';
import type { Agents, Ports } from '@hancrafted/kernel';
import { agentLaunchSettingsOf } from '../launch-settings.pure.ts';
import type { AgentSettings } from '../settings.types.ts';

export function withAgents<Given extends Pick<Ports, 'fs' | 'proc' | 'machine' | 'assets'>>(
  ports: Given,
  settings: AgentSettings = { live: true },
): Given & { readonly agents: Agents } {
  return { ...ports, agents: hostAgents(ports, agentLaunchSettingsOf(settings)) };
}
