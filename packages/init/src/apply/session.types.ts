import type { AbsolutePath, Ports } from '@hancrafted/kernel';

export type ApplyPorts = Pick<Ports, 'fs' | 'proc' | 'machine'>;

export interface ApplyContext {
  readonly ports: ApplyPorts;
  readonly cwd: AbsolutePath;
  readonly defaultBranch: string;
  readonly interrupted: () => boolean;
  readonly log: (message: string) => void;
}

export interface ApplyReport {
  notices: string[];
}
