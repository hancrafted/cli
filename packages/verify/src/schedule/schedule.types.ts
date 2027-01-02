import type { AbsolutePath, Io, LeaseOwner, Ports, SlotPool } from '@hancrafted/kernel';

import type { ReadSettings } from '../facts/project-settings.types.ts';
import type { Step, StepRun } from '../plan/plan.types.ts';

export type SchedulePorts = Pick<Ports, 'fs' | 'proc' | 'clock' | 'machine' | 'hash'>;

export type VerifyPorts = SchedulePorts & { readonly slots: SlotPool };

export interface StepSizes {
  readonly maxToolSlots: number;
  readonly minTestSlots: number;
  readonly maxTestSlots: number;
}

export type ReadStepSizes = () => StepSizes | undefined;

export interface VerifyCommandSettings {
  readonly readSettings: ReadSettings;
  readonly stepSizes?: ReadStepSizes;
  readonly status?: () => readonly string[];
  readonly mayStamp?: boolean | undefined;
}

export interface CpuBasis {
  readonly cores: number;
  readonly stepSizes?: StepSizes | undefined;
}

export interface Session {
  readonly ports: VerifyPorts;
  readonly cwd: AbsolutePath;
  readonly io: Io;
  readonly readSettings: ReadSettings;
  readonly stepSizes?: ReadStepSizes;
  readonly mayStamp?: boolean | undefined;
}

export interface RunContext {
  readonly pool: SlotPool;
  readonly ports: SchedulePorts;
  readonly root: AbsolutePath;
  readonly checkout: AbsolutePath;
  readonly owner: Omit<LeaseOwner, 'label'>;
  readonly testBudgetMilliseconds: number;
  readonly stepSizes?: ReadStepSizes;
}

export interface StepResult {
  step: Step;
  run: StepRun;
}

export interface OutputProblem {
  output: string;
  reason: 'missing' | 'stale' | 'directory';
}
