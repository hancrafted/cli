import type { AbsolutePath, Io, Ports } from '@hancrafted/kernel';

export type AdrPorts = Pick<Ports, 'fs' | 'proc' | 'machine' | 'assets' | 'hash'>;

export interface Session {
  readonly ports: AdrPorts;
  readonly cwd: AbsolutePath;
  readonly io: Io;
}
