import type { AbsolutePath, Io, Ports } from '@hancrafted/kernel';

import type { InitConfig } from '../config/init-config.types.ts';

export type InitPorts = Pick<Ports, 'fs' | 'proc' | 'machine' | 'assets' | 'hash' | 'clock'>;

export interface InitSetup {
  readonly version: string;
  readonly config: InitConfig;
}

export interface Session {
  readonly ports: InitPorts;
  readonly cwd: AbsolutePath;
  readonly io: Io;
  readonly version: string;
  readonly config: InitConfig;
}
