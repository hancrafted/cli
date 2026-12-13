import type { AbsolutePath, LeaseOwner, Ports, SlotPool } from '@hancrafted/kernel';

export type SchedulePorts = Pick<Ports, 'fs' | 'proc' | 'clock' | 'machine'>;

export interface RunContext {
  readonly pool: SlotPool;
  readonly ports: SchedulePorts;
  readonly root: AbsolutePath;
  readonly owner: Omit<LeaseOwner, 'label'>;
  readonly testBudgetMilliseconds: number;
}
