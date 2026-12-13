import type { AbsolutePath, Io, LeaseOwner, Ports, SlotPool } from '@hancrafted/kernel';

export type SchedulePorts = Pick<Ports, 'fs' | 'proc' | 'clock' | 'machine'>;

export type VerifyPorts = SchedulePorts & { readonly slots: SlotPool };

export interface Session {
  readonly ports: VerifyPorts;
  readonly cwd: AbsolutePath;
  readonly io: Io;
}

export interface RunContext {
  readonly pool: SlotPool;
  readonly ports: SchedulePorts;
  readonly root: AbsolutePath;
  readonly checkout: AbsolutePath;
  readonly owner: Omit<LeaseOwner, 'label'>;
  readonly testBudgetMilliseconds: number;
}
