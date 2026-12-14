import type { AbsolutePath, Io, Ports } from '@hancrafted/kernel';

export type InitPorts = Pick<Ports, 'fs' | 'proc' | 'machine' | 'assets' | 'hash' | 'clock'>;

export interface InitSetup {
  readonly version: string;
}

export interface Session {
  readonly ports: InitPorts;
  readonly cwd: AbsolutePath;
  readonly io: Io;
  readonly version: string;
}
