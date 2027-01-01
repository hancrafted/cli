import type { AgentHarness, Ports, SlotPool } from '@hancrafted/kernel';

import type { AgentSettings } from '../../evals/harness/settings.types.ts';

export type EvalPorts = Pick<Ports, 'fs' | 'proc' | 'clock' | 'machine' | 'assets'> & {
  readonly slots: SlotPool;
  readonly agentHarness: AgentHarness;
};
export type EvalSettings = AgentSettings;
