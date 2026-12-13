import type { AbsolutePath, Ports } from '@hancrafted/kernel';
import type { LabelTracker } from './labels.impure.ts';

export type ApplyPorts = Pick<Ports, 'fs' | 'proc' | 'machine'>;

export interface ApplyOptions {
  cwd: AbsolutePath;
  dryRun?: boolean;
  log?: (message: string) => void;
  tracker?: LabelTracker;
}

export interface Session {
  ports: ApplyPorts;
  cwd: AbsolutePath;
  dryRun: boolean;
  log: (message: string) => void;
  tracker?: LabelTracker;
}

export interface ApplyReport {
  notices: string[];
}
