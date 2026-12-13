import type { Plan } from './plan.types.ts';

export interface PlanResult {
  plan: Plan;
  notes: string[];
}

export interface SnapshotSplit {
  beforeSnapshot: Plan;
  onSnapshot: Plan;
}
