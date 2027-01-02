import type { SlotPriority, SlotRequest } from '@hancrafted/kernel';

import type { PlanName, Step } from '../plan/plan.types.ts';
import { PLANS } from '../plan/plans.pure.ts';
import type { CpuBasis, StepSizes } from './schedule.types.ts';

const unprofiled = (available: number): StepSizes => ({
  maxToolSlots: 4,
  minTestSlots: Math.min(2, available),
  maxTestSlots: available,
});

export function cpuRequest(
  weight: 'tool' | 'test',
  priority: SlotPriority,
  { cores, stepSizes }: CpuBasis,
): SlotRequest {
  const available = Math.max(cores - 1, 1);
  const { maxToolSlots, minTestSlots, maxTestSlots } = stepSizes ?? unprofiled(available);
  if (weight === 'tool') return { kind: 'cpu', minimum: 1, maximum: Math.min(maxToolSlots, available), priority };
  const maximum = Math.max(Math.min(maxTestSlots, available), minTestSlots);
  return { kind: 'cpu', minimum: minTestSlots, maximum, priority };
}

export function cpuRequestFor(step: Step, plan: PlanName, basis: CpuBasis): SlotRequest {
  return cpuRequest(step.test === undefined ? 'tool' : 'test', PLANS[plan].priority, basis);
}
