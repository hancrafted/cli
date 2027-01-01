import type { SlotPriority, SlotRequest } from '@hancrafted/kernel';

import type { PlanName, Step } from '../plan/plan.types.ts';
import { PLANS } from '../plan/plans.pure.ts';
import type { CpuBasis, StepSizes } from './schedule.types.ts';

const UNPROFILED: StepSizes = { toolMaximum: 4, testMinimum: 2, testMaximum: Number.MAX_SAFE_INTEGER };

export function cpuRequest(
  weight: 'tool' | 'test',
  priority: SlotPriority,
  { cores, stepSizes = UNPROFILED }: CpuBasis,
): SlotRequest {
  const available = Math.max(cores - 1, 1);
  if (weight === 'tool')
    return { kind: 'cpu', minimum: 1, maximum: Math.min(stepSizes.toolMaximum, available), priority };
  const maximum = Math.min(stepSizes.testMaximum, available);
  return { kind: 'cpu', minimum: Math.min(stepSizes.testMinimum, maximum), maximum, priority };
}

export function cpuRequestFor(step: Step, plan: PlanName, basis: CpuBasis): SlotRequest {
  return cpuRequest(step.test === undefined ? 'tool' : 'test', PLANS[plan].priority, basis);
}
