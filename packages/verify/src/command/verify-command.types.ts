import type { AbsolutePath, Io, Ports, SlotPool } from '@hancrafted/kernel';
import type { VerifyArgs } from './args.types.ts';

export type PlanRequest = Extract<VerifyArgs, { kind: 'plan' }>;

export type VerifyPorts = Pick<Ports, 'fs' | 'proc' | 'clock' | 'machine'> & { readonly slots: SlotPool };

export interface Session {
  readonly ports: VerifyPorts;
  readonly cwd: AbsolutePath;
  readonly io: Io;
}
