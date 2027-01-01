import type { SlotPriority } from '@hancrafted/kernel';

import type { Changes, Plan, PlanAudience, Step, VerifyConfig } from './plan.types.ts';

export type HookKind = 'commit' | 'push';

export interface PlanResult {
  plan: Plan;
  notes: string[];
}

export interface ClassifiedPlan extends PlanResult {
  docsOnly: boolean;
}

export interface Planned extends PlanResult {
  config: VerifyConfig;
}

export interface PlanBuilt {
  phases: Step[][];
  notes?: string[];
}

export interface PlanSpec {
  audience: PlanAudience;
  preflight: boolean;
  priority: SlotPriority;
  hook: HookKind | null;
  stamps: boolean;
  changes: Changes['kind'];
  phases: (config: VerifyConfig, changes: Changes) => PlanBuilt;
}

export interface SnapshotSplit {
  beforeSnapshot: Plan;
  onSnapshot: Plan;
}
