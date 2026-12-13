import type { AbsolutePath, Io, Ports, SlotPool } from '@hancrafted/kernel';

export interface HookSession {
  readonly ports: HookPorts;
  readonly cwd: AbsolutePath;
  readonly io: Io;
}

export type HookPorts = Pick<Ports, 'fs' | 'proc' | 'clock' | 'machine'> & { readonly slots: SlotPool };
