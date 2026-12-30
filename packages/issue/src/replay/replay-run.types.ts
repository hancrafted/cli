import type { AbsolutePath, AgentHarness, IsolatedAgentName, PreparedCommit } from '@hancrafted/kernel';
import type { IssuePorts } from '../command/issue-command.types.ts';
import type { TriageConfig } from '../config/config.types.ts';
import type { ReplaySet } from './replay-set.types.ts';
import type { ReplayRun } from './replay-result.types.ts';
import type { PlannedRun } from './runs.types.ts';

export interface Replaying {
  readonly ports: IssuePorts;
  readonly harness: AgentHarness;
  readonly config: TriageConfig;
  readonly prepare: ReplaySet['prepare'];
  readonly clones: AbsolutePath;
  readonly agent: IsolatedAgentName;
  readonly model: string | null;
  readonly effort: string | null;
  readonly note: (id: string, text: string) => void;
}

export interface RunAsked {
  readonly planned: PlannedRun;
  readonly store: (run: ReplayRun) => void;
}

export type Opened =
  | { readonly kind: 'ready'; readonly prepared: PreparedCommit; readonly milliseconds: number }
  | { readonly kind: 'trouble'; readonly problem: string };
