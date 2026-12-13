import type { AbsolutePath, Io, Ports, SlotPool } from '@hancrafted/kernel';

export type MutationPorts = Pick<Ports, 'fs' | 'proc' | 'machine'>;

export interface MutationContext {
  readonly ports: MutationPorts;
  readonly pool: SlotPool;
  readonly cwd: AbsolutePath;
  readonly io: Io;
}
