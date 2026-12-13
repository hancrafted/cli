import type { Target } from '../plan/plan.types.ts';

export type PlanTarget = Omit<Target, 'bundle'>;
