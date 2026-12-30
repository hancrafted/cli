import type { AbsolutePath, AgentHarness, IsolatedAgentName } from '@hancrafted/kernel';
import type { IssuePorts } from '../command/issue-command.types.ts';
import type { TriageConfig } from '../config/config.types.ts';
import type { ReplaySet } from './replay-set.types.ts';
import type { Turns } from './workshop.types.ts';

export interface Replaying {
  readonly ports: IssuePorts;
  readonly harness: AgentHarness;
  readonly config: TriageConfig;
  readonly prepare: ReplaySet['prepare'];
  readonly clones: AbsolutePath;
  readonly turns: Turns;
  readonly agent: IsolatedAgentName;
  readonly model: string | null;
  readonly effort: string | null;
}
