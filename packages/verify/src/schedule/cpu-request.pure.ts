import type { SlotPriority, SlotRequest } from '@hancrafted/kernel';

import type { PlanName, Step } from '../plan/plan.types.ts';
import { PLANS } from '../plan/plans.pure.ts';
import type { CpuBasis, StepSizes } from './schedule.types.ts';

const unprofiled = (available: number): StepSizes => ({
  toolMaximum: 4,
  testMinimum: Math.min(2, available),
  testMaximum: available,
});

export function cpuRequest(
  weight: 'tool' | 'test',
  priority: SlotPriority,
  { cores, stepSizes }: CpuBasis,
): SlotRequest {
  const available = Math.max(cores - 1, 1);
  const { toolMaximum, testMinimum, testMaximum } = stepSizes ?? unprofiled(available);
  if (weight === 'tool') return { kind: 'cpu', minimum: 1, maximum: Math.min(toolMaximum, available), priority };
  const maximum = Math.max(Math.min(testMaximum, available), testMinimum);
  return { kind: 'cpu', minimum: testMinimum, maximum, priority };
}

export function cpuRequestFor(step: Step, plan: PlanName, basis: CpuBasis): SlotRequest {
  return cpuRequest(step.test === undefined ? 'tool' : 'test', PLANS[plan].priority, basis);
}
