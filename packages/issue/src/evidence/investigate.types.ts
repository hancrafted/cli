import type { AbsolutePath, AgentHarness, Assets, CheckWorkshop, IsolatedAgentName, Ports } from '@hancrafted/kernel';
import type { TriageConfig } from '../config/config.types.ts';

export interface Investigation {
  readonly agentHarness: AgentHarness;
  readonly checkWorkshop: CheckWorkshop;
  readonly proc: Ports['proc'];
  readonly machine: Ports['machine'];
  readonly clock: Ports['clock'];
  readonly assets: Assets;
  readonly config: TriageConfig;
  readonly cwd: AbsolutePath;
  readonly commit?: string;
  readonly agent: IsolatedAgentName;
  readonly model?: string;
  readonly effort?: string;
  spentMilliseconds(): number;
}
