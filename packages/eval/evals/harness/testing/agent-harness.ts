import { hostAgentHarness } from '@hancrafted/host';
import type { AgentHarness, Ports } from '@hancrafted/kernel';

import { agentLaunchSettingsOf } from '../launch-settings.pure.ts';
import type { AgentSettings } from '../settings.types.ts';

export function withAgentHarness<Given extends Pick<Ports, 'fs' | 'proc' | 'machine' | 'assets'>>(
  ports: Given,
  settings: AgentSettings = { live: true },
): Given & { readonly agentHarness: AgentHarness } {
  return { ...ports, agentHarness: hostAgentHarness(ports, agentLaunchSettingsOf(settings)) };
}
