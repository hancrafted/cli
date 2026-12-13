import type { SlotPriority, SlotRequest } from '@hancrafted/kernel';
import type { PlanName, Step } from '../plan/plan.types.ts';

const TOOL_CPU_CEILING = 4;
const TEST_CPU_FLOOR = 2;

const PRIORITY_BY_PLAN: Readonly<Record<PlanName, SlotPriority>> = {
  push: 'push',
  commit: 'commit',
  quick: 'other',
  all: 'other',
  static: 'other',
  unit: 'other',
  nightly: 'other',
  build: 'other',
};

export function cpuRequest(weight: 'tool' | 'test', cores: number, priority: SlotPriority): SlotRequest {
  const available = Math.max(cores - 1, 1);
  if (weight === 'tool') return { kind: 'cpu', minimum: 1, maximum: Math.min(TOOL_CPU_CEILING, available), priority };
  return { kind: 'cpu', minimum: Math.min(TEST_CPU_FLOOR, available), maximum: available, priority };
}

export function cpuRequestFor(step: Step, cores: number, plan: PlanName): SlotRequest {
  return cpuRequest(step.test === undefined ? 'tool' : 'test', cores, PRIORITY_BY_PLAN[plan]);
}
