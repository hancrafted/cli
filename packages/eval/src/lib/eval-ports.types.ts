import type { Agents, Ports, SlotPool } from '@hancrafted/kernel';
import type { AgentSettings } from '../../evals/harness/settings.types.ts';

export type EvalPorts = Pick<Ports, 'fs' | 'proc' | 'clock' | 'machine' | 'assets'> & {
  readonly slots: SlotPool;
  readonly agents: Agents;
};
export type EvalSettings = AgentSettings;
