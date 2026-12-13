import type { AbsolutePath, Ports } from '@hancrafted/kernel';
import type { LabelTracker } from './labels.types.ts';

export type ApplyPorts = Pick<Ports, 'fs' | 'proc' | 'machine'>;

export interface ApplyOptions {
  cwd: AbsolutePath;
  log?: (message: string) => void;
  tracker?: LabelTracker;
}

export interface Session {
  ports: ApplyPorts;
  cwd: AbsolutePath;
  log: (message: string) => void;
  tracker?: LabelTracker;
}

export interface ApplyReport {
  notices: string[];
}
