import type { AbsolutePath, Io, Ports } from '@hancrafted/kernel';

export type RenderPorts = Pick<Ports, 'fs' | 'proc' | 'machine' | 'assets'>;

export interface RenderSession {
  ports: RenderPorts;
  cwd: AbsolutePath;
  io: Io;
  version: string;
}
