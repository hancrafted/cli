import type { AbsolutePath, AgentHarness, Ports } from '@hancrafted/kernel';
import type { TriageConfig } from '../config/config.types.ts';
import type { JevAccess } from '../score/classifier.types.ts';
import type { TriageArgs } from './args.types.ts';

export type IssuePorts = Pick<Ports, 'fs' | 'proc' | 'machine' | 'assets' | 'clock' | 'hash'> & {
  readonly agentHarness: AgentHarness;
  readonly scoreHarness?: AgentHarness;
  readonly jev?: JevAccess;
};

export interface IssueSettings {
  readonly version: string;
}

export interface TriageRequest {
  readonly ports: IssuePorts;
  readonly args: TriageArgs;
  readonly config: TriageConfig;
  readonly cwd: AbsolutePath;
}
