import type { AbsolutePath, Io, LeaseOwner, Ports, SlotPool } from '@hancrafted/kernel';
import type { Step, StepRun } from '../plan/plan.types.ts';

export type SchedulePorts = Pick<Ports, 'fs' | 'proc' | 'clock' | 'machine' | 'hash'>;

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

export interface StepResult {
  step: Step;
  run: StepRun;
}

export interface OutputProblem {
  output: string;
  reason: 'missing' | 'stale' | 'directory';
}
