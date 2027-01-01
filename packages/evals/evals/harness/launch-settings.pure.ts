import type { AgentLaunchSettings } from '@hancrafted/kernel';

import type { AgentSettings } from './settings.types.ts';

const OPT_IN = 'set EVALS_LIVE=1 to opt in';

export function agentLaunchSettingsOf(settings: AgentSettings): AgentLaunchSettings {
  const { live, claudeBinary, copilotBinary, antigravityBinary, codexBinary } = settings;
  const binaries = {
    claude: claudeBinary,
    copilot: copilotBinary,
    antigravity: antigravityBinary,
    codex: codexBinary,
  };
  return { binaries, ...(live ? {} : { realCliRemedy: OPT_IN }) };
}
