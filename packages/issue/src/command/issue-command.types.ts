import type { AbsolutePath, AgentHarness, Ports } from '@hancrafted/kernel';
import type { TriageConfig } from '../config/config.types.ts';
import type { TriageArgs } from './args.types.ts';

export type IssuePorts = Pick<Ports, 'fs' | 'proc' | 'machine' | 'assets'> & { readonly agentHarness: AgentHarness };

export interface TriageRequest {
  readonly ports: IssuePorts;
  readonly args: TriageArgs;
  readonly config: TriageConfig;
  readonly cwd: AbsolutePath;
}
