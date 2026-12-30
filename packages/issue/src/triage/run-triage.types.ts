import type { AbsolutePath, AgentAnswer, AgentHarness, Assets, IsolatedAgentName } from '@hancrafted/kernel';
import type { TriageConfig } from '../config/config.types.ts';
import type { Judged } from './outcome.types.ts';

export interface TriageRun {
  readonly agentHarness: AgentHarness;
  readonly assets: Assets;
  readonly config: TriageConfig;
  readonly cwd: AbsolutePath;
  readonly commit: string;
  readonly agent: IsolatedAgentName;
  readonly model?: string;
  readonly effort?: string;
  readonly timeoutMilliseconds: number;
}

export interface JudgedRun {
  readonly judged: Judged;
  readonly answer?: AgentAnswer;
}
