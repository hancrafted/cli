import type { Ports } from '@hancrafted/kernel';
import type { AgentSettings } from '../../evals/harness/settings.types.ts';

export type EvalPorts = Pick<Ports, 'fs' | 'proc' | 'clock' | 'machine' | 'assets'>;
export type EvalSettings = AgentSettings;
