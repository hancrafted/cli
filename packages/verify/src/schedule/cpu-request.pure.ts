import type { SlotPriority, SlotRequest } from '@hancrafted/kernel';
import type { PlanName, Step } from '../plan/plan.types.ts';
import { PLANS } from '../plan/plans.pure.ts';

const TOOL_CPU_CEILING = 4;
const TEST_CPU_FLOOR = 2;

export function cpuRequest(weight: 'tool' | 'test', cores: number, priority: SlotPriority): SlotRequest {
  const available = Math.max(cores - 1, 1);
  if (weight === 'tool') return { kind: 'cpu', minimum: 1, maximum: Math.min(TOOL_CPU_CEILING, available), priority };
  return { kind: 'cpu', minimum: Math.min(TEST_CPU_FLOOR, available), maximum: available, priority };
}

export function cpuRequestFor(step: Step, cores: number, plan: PlanName): SlotRequest {
  return cpuRequest(step.test === undefined ? 'tool' : 'test', cores, PLANS[plan].priority);
}
